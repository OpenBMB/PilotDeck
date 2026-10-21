import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createGatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";
import type { GatewayUserDialogRequestEvent, GatewayUserDialogResponseInput } from "../../src/gateway/protocol/types.js";
import type { GatewayUserDialogStore } from "../../src/gateway/user-dialog/GatewayUserDialogStore.js";

const sessionKey = "recovered-session";
const request: GatewayUserDialogRequestEvent = { type: "user_dialog_request", requestId: "original-request",
  dialogKind: "input", toolCallId: "original-tool", toolName: "request_user_input", prompt: "Which value?" };
const answer: GatewayUserDialogResponseInput = { sessionKey, requestId: request.requestId,
  result: { behavior: "answered", value: "original answer" } };
const conflict = { ...answer, result: { behavior: "answered" as const, value: "other answer" } };

async function fixture(t: test.TestContext, userDialogStore?: GatewayUserDialogStore) {
  const root = await mkdtemp(join(tmpdir(), "E-dialog-recovery-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 8192, maxOutputTokens: 1024 }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`);
  let tick = Date.parse("2026-10-21T00:00:00Z");
  const locals: ReturnType<typeof createLocalGateway>[] = [];
  function open() {
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, userDialogStore,
      now: () => new Date(tick++) });
    locals.push(local);
    return local;
  }
  t.after(async () => {
    for (const local of locals) await local.dispose();
    await rm(root, { recursive: true, force: true });
  });
  const local = open();
  const storage = local.registry.createPersistentSessionStorage(root, sessionKey);
  const path = storage.transcriptPath!;
  createGatewayUserDialogJournal(storage)!.record(request);
  await storage.dispose();
  async function entries(owner = local) {
    const reader = owner.registry.createPersistentSessionStorage(root, sessionKey);
    try { return (await reader.persistence.load()).entries; }
    finally { await reader.dispose(); }
  }
  return { root, local, open, path, entries };
}

test("Registry confirms the original complete answer after ack loss and cold restart with a moving clock", async t => {
  const failure = new Error("remove acknowledgement lost");
  let failRemove = true;
  const f = await fixture(t, { put() {}, list: () => [], remove() { if (failRemove) throw failure; } });
  await assert.rejects(f.local.registry.recoverUserDialogForSdk(f.root, answer), error => error === failure);
  const original = await f.entries();
  assert.deepEqual(original.map(entry => entry.type), ["durable_message", "turn_result"]);
  assert.notEqual(original[0].createdAt, original[1].type === "turn_result" && original[1].result.startedAt);
  const receiptId = original[0].runtimeCommit!.receiptId;
  const bytes = await readFile(f.path, "utf8");
  await f.local.dispose();
  failRemove = false;
  const cold = f.open();
  assert.equal(await cold.registry.recoverUserDialogForSdk(f.root, answer), true);
  assert.equal(await cold.registry.recoverUserDialogForSdk(f.root, structuredClone(answer)), true);
  await assert.rejects(cold.registry.recoverUserDialogForSdk(f.root, conflict), { code: "USER_DIALOG_RESPONSE_CONFLICT" });
  assert.equal(await cold.registry.recoverUserDialogForSdk(f.root, { ...answer, requestId: "unknown" }), false);
  assert.equal(await readFile(f.path, "utf8"), bytes);
  assert.deepEqual((await f.entries(cold)).map(entry => entry.runtimeCommit?.receiptId), [receiptId, receiptId]);
  assert.deepEqual(await cold.registry.listRecoveredUserDialogsForSdk(f.root, sessionKey), []);
});

test("Registry cold recovery appends only the missing terminal suffix after a saved message", async t => {
  const f = await fixture(t);
  const create = f.local.registry.createPersistentSessionStorage.bind(f.local.registry);
  const failure = new Error("message append acknowledgement lost");
  let failOnce = true;
  f.local.registry.createPersistentSessionStorage = (...args) => {
    const storage = create(...args);
    const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
    storage.transcript.recordSessionEvent = async (...eventArgs) => {
      const result = await record(...eventArgs);
      if (failOnce && eventArgs[2].type === "durable_message") { failOnce = false; throw failure; }
      return result;
    };
    return storage;
  };
  await assert.rejects(f.local.registry.recoverUserDialogForSdk(f.root, answer), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
  const prefix = await f.entries();
  assert.equal(prefix.length, 1);
  await f.local.dispose();
  const cold = f.open();
  assert.equal(await cold.registry.recoverUserDialogForSdk(f.root, answer), true);
  const complete = await f.entries(cold);
  assert.equal(complete.length, 2);
  assert.deepEqual(complete[0], prefix[0]);
  assert.equal(complete[1].runtimeCommit?.receiptId, prefix[0].runtimeCommit?.receiptId);
  assert.equal(complete[1].type === "turn_result" && complete[1].result.startedAt, prefix[0].createdAt);
  const bytes = await readFile(f.path, "utf8");
  assert.equal(await cold.registry.recoverUserDialogForSdk(f.root, answer), true);
  assert.equal(await readFile(f.path, "utf8"), bytes);
});

test("Registry rejects legacy purpose context as unconfirmed even after the journal is gone", async t => {
  const f = await fixture(t);
  const storage = f.local.registry.createPersistentSessionStorage(f.root, sessionKey);
  await storage.restore();
  await storage.transcript.recordDurableMessage(sessionKey, "legacy-turn", { role: "user",
    content: [{ type: "text", text: "legacy answer" }],
    metadata: { synthetic: true, purpose: `gateway_user_dialog_recovery:${request.requestId}` } });
  createGatewayUserDialogJournal(storage)!.clear();
  await storage.dispose();
  const bytes = await readFile(f.path, "utf8");
  await assert.rejects(f.local.registry.recoverUserDialogForSdk(f.root, answer), { code: "USER_DIALOG_RECOVERY_UNCONFIRMED" });
  assert.equal(await readFile(f.path, "utf8"), bytes);
});

test("Registry coalesces the same in-flight answer, rejects a different one, and snapshots caller input", async t => {
  let entered!: () => void;
  const entering = new Promise<void>(resolve => { entered = resolve; });
  let release!: () => void;
  const barrier = new Promise<void>(resolve => { release = resolve; });
  const f = await fixture(t, { put() {}, async list() { entered(); await barrier; return []; }, remove() {} });
  const mutable = structuredClone(answer);
  const first = f.local.registry.recoverUserDialogForSdk(f.root, mutable);
  mutable.result = conflict.result;
  await entering;
  const same = f.local.registry.recoverUserDialogForSdk(f.root, answer);
  await assert.rejects(f.local.registry.recoverUserDialogForSdk(f.root, conflict), { code: "USER_DIALOG_RESPONSE_CONFLICT" });
  release();
  assert.deepEqual(await Promise.all([first, same]), [true, true]);
  const entries = await f.entries();
  assert.equal(entries.length, 2);
  assert.deepEqual((entries[0].runtimeCommit!.input as { result: unknown }).result, answer.result);
});

test("Registry persists recovered cancellation once and rejects a late answered result", async t => {
  const f = await fixture(t);
  const cancelled: GatewayUserDialogResponseInput = { ...answer, result: { behavior: "cancelled", reason: "dismissed" } };
  assert.equal(await f.local.registry.recoverUserDialogForSdk(f.root, cancelled), true);
  const bytes = await readFile(f.path, "utf8");
  await f.local.dispose();
  const cold = f.open();
  assert.equal(await cold.registry.recoverUserDialogForSdk(f.root, cancelled), true);
  await assert.rejects(cold.registry.recoverUserDialogForSdk(f.root, answer), { code: "USER_DIALOG_RESPONSE_CONFLICT" });
  assert.equal(await readFile(f.path, "utf8"), bytes);
  assert.equal((await f.entries(cold)).length, 2);
});

test("Registry rejects a persisted foreign project scope even when the response omits projectKey", async t => {
  const f = await fixture(t);
  const storage = f.local.registry.createPersistentSessionStorage(f.root, sessionKey);
  const foreign = { ...request, wait: { id: request.requestId, owner: "gateway-user-dialog-channel" as const,
    scope: { sessionId: sessionKey, projectKey: "/foreign-project" }, operationId: request.toolCallId,
    generation: "foreign-channel", reason: "user-input" as const, inputKind: "input" as const,
    recovery: "next-turn-context" as const, confirmation: "process-local" as const } };
  createGatewayUserDialogJournal(storage)!.record(foreign);
  await storage.dispose();
  await assert.rejects(f.local.registry.recoverUserDialogReceiptForSdk(f.root, { ...answer, wait: foreign.wait }),
    { code: "USER_DIALOG_IDENTITY_MISMATCH" });
  assert.equal((await f.entries()).length, 0);
});

test("hosted response validates resolved project scope before host submission even without projectKey", async t => {
  let submissions = 0;
  let projectKey = "/foreign-project";
  const f = await fixture(t, {
    put() {}, list: () => [], remove() {},
    listLive: () => [{ createdAt: "2026-10-21T00:00:00Z", request: { ...request, wait: {
      id: request.requestId, owner: "gateway-user-dialog-channel", scope: { sessionId: sessionKey, projectKey },
      operationId: request.toolCallId, generation: "original-channel", reason: "user-input", inputKind: "input",
      recovery: "next-turn-context", confirmation: "process-local",
    } } }],
    claimLive: () => ({ claimed: false, reason: "not_pending" }), releaseLive: () => false,
    submitLiveAnswer() { submissions++; return true; }, takeLiveAnswer: () => undefined,
  });
  await assert.rejects(f.local.registry.submitHostedUserDialogAnswerForSdk(f.root, answer),
    { code: "USER_DIALOG_IDENTITY_MISMATCH" });
  assert.equal(submissions, 0);
  assert.equal((await f.entries()).length, 0);
  projectKey = f.root;
  assert.equal(await f.local.registry.submitHostedUserDialogAnswerForSdk(f.root, answer), true);
  assert.equal(submissions, 1);
});
