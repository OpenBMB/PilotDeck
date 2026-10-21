import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { join } from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { commitTranscript, CommitResultUnknownError } from "../../src/agent/runtime/context/CommitReceipt.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createGatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import type { GatewayUserDialogRequestEvent } from "../../src/gateway/protocol/types.js";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";
import type { RemoteTarget } from "../../src/adapters/a2a/A2AClientAdapter.js";
import type { A2AFiniteOutcome } from "../../src/agent/sub/SubagentProvider.js";
import type { A2AObservationSource } from "../../src/session/events/A2AObservation.js";

const [root, mode, endpoint] = process.argv.slice(2);
if (!root || !mode) throw new Error("Missing root/mode");
const options = { projectRoot: root, pilotHome: root, sessionId: "session" };
const report = (value: Record<string, unknown>) => process.send?.({ ...value, pid: process.pid });
const save = (name: string, value: unknown) => fs.writeFile(join(root, name), JSON.stringify(value, null, 2));
const hold = () => new Promise<void>(() => { process.on("message", () => {}); });

async function commitCase() {
  const storage = createAgentProjectSessionStorage(options);
  const drafts = [{ type: "session_metadata" as const, metadata: { title: "business" } },
    { type: "session_metadata" as const, metadata: { tag: "complete" } }];
  const input = { business: "once", sessionId: "session" };
  const descriptor = { sessionId: "session", turnId: "turn", expectedEntries: drafts };
  await storage.restore();
  try {
    if (mode === "commit-write") {
      const failure = new Error("ack lost after complete commit");
      let receiptId = "";
      await assert.rejects(commitTranscript(storage.transcript, "business-operation", input, async () => {
        await fs.appendFile(join(root, "effects.txt"), "business-effect\n");
        for (const event of drafts) await storage.transcript.recordSessionEvent("session", "turn", event);
        throw failure;
      }, descriptor), error => {
        assert.ok(error instanceof CommitResultUnknownError);
        assert.equal(error.cause, failure); receiptId = error.receipt.receiptId; return true;
      });
      await save("commit.json", { receiptId, path: storage.transcriptPath });
      report({ state: "complete-ack-lost", receiptId });
    } else {
      const prior = JSON.parse(await fs.readFile(join(root, "commit.json"), "utf8"));
      const bytes = await fs.readFile(storage.transcriptPath, "utf8");
      let effects = 0;
      const receipt = await commitTranscript(storage.transcript, "business-operation", input, async () => { effects++; }, descriptor);
      assert.equal(receipt.receiptId, prior.receiptId); assert.equal(receipt.entries.length, 2);
      assert.equal(effects, 0); assert.equal(await fs.readFile(storage.transcriptPath, "utf8"), bytes);
      assert.equal(await fs.readFile(join(root, "effects.txt"), "utf8"), "business-effect\n");
      report({ state: "confirmed", receiptId: receipt.receiptId, entries: receipt.entries.length, replayedEffects: effects });
    }
  } finally { await storage.dispose(); }
}

async function crashCase() {
  const storage = createAgentProjectSessionStorage(options);
  if (mode === "crash-write") {
    await storage.restore();
    await storage.transcript.recordSessionMetadata("session", "before", { title: "confirmed-before-interruption" });
    const append = fs.appendFile;
    fs.appendFile = (async (path: Parameters<typeof fs.appendFile>[0], data: Parameters<typeof fs.appendFile>[1], flags: Parameters<typeof fs.appendFile>[2]) => {
      if (path !== storage.transcriptPath) return append(path, data, flags);
      const text = String(data);
      await append(path, text.slice(0, Math.floor(text.length / 2)), flags);
      await save("crash.json", { path: storage.transcriptPath });
      report({ state: "partial-append-durable", path: storage.transcriptPath });
      await hold();
    }) as typeof fs.appendFile;
    syncBuiltinESMExports();
    await storage.transcript.recordSessionMetadata("session", "interrupted", { title: "never-completed" });
    throw new Error("Interrupted append unexpectedly completed");
  }
  const { path } = JSON.parse(await fs.readFile(join(root, "crash.json"), "utf8"));
  const before = await fs.readFile(path, "utf8");
  const lock = await fs.readFile(`${path}.writer.lock`, "utf8");
  const history = await storage.persistence.load();
  assert.equal(history.entries.length, 1);
  assert.equal(history.entries[0].turnId, "before");
  assert.ok(history.diagnostics.some(item => item.severity === "error" && item.code === "transcript_line_invalid"));
  await assert.rejects(readAgentProjectSessionPersistence(options), /error diagnostics/);
  await assert.rejects(storage.restore(), /ownership unavailable/);
  await storage.dispose();
  assert.equal(await fs.readFile(path, "utf8"), before);
  assert.equal(await fs.readFile(`${path}.writer.lock`, "utf8"), lock);
  report({ state: "partial-rejected", entries: history.entries.length, diagnostics: history.diagnostics.map(item => item.code), lockRetained: true });
}

function dialogRequest(): GatewayUserDialogRequestEvent {
  return { type: "user_dialog_request", requestId: "request", dialogKind: "input", toolCallId: "tool",
    toolName: "request_user_input", prompt: "Answer", wait: { id: "wait", owner: "gateway-user-dialog-channel",
      scope: { sessionId: "session", projectKey: root }, operationId: "tool", generation: "original-generation",
      reason: "user-input", inputKind: "input", recovery: "next-turn-context", confirmation: "process-local" } };
}
async function waitCase() {
  let modelCalls = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    __testAgentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run() { modelCalls++; throw new Error("No model during recovery"); } }) });
  const request = dialogRequest();
  if (mode === "wait-write") {
    const storage = local.registry.createPersistentSessionStorage(root, "session");
    createGatewayUserDialogJournal(storage)!.record(request);
    const bus = new GatewayUserDialogBus(); let resumed = 0;
    const pending = new Promise<void>((resolve, reject) => bus.register("session", {
      requestId: request.requestId, dialogKind: "input", toolCallId: "tool", toolName: "request_user_input",
      event: request, accepts: () => true, resolve() { resumed++; resolve(); }, reject,
    }));
    void pending;
    report({ state: "waiting", request, resumed, modelCalls });
    await hold();
    return;
  }
  try {
    const recovered = await local.registry.listRecoveredUserDialogsForSdk(root, "session");
    assert.equal(recovered.length, 1); assert.deepEqual(recovered[0].request, request);
    assert.equal(recovered[0].reason, "gateway_restarted"); assert.equal(recovered[0].recovery, "next_turn_context");
    const answer = { sessionKey: "session", projectKey: root, requestId: "request", wait: request.wait,
      result: { behavior: "answered" as const, value: "answer" } };
    await assert.rejects(local.registry.recoverUserDialogReceiptForSdk(root, { ...answer, wait: { ...request.wait!, generation: "foreign" } }),
      { code: "USER_DIALOG_IDENTITY_MISMATCH" });
    const receipt = await local.registry.recoverUserDialogReceiptForSdk(root, answer);
    assert.ok(receipt); assert.equal(receipt.recovered, true);
    assert.deepEqual(receipt.confirmation, { id: receipt.confirmation!.id, waitId: "wait", operationId: "tool",
      generation: "original-generation", level: "durable-context", accepted: true, handoff: "unavailable", consumption: "unavailable" });
    const storage = local.registry.createPersistentSessionStorage(root, "session");
    const bytes = await fs.readFile(storage.transcriptPath, "utf8");
    assert.deepEqual(await local.registry.recoverUserDialogReceiptForSdk(root, answer), receipt);
    assert.equal(await fs.readFile(storage.transcriptPath, "utf8"), bytes);
    const entries = (await storage.persistence.load()).entries;
    assert.deepEqual(entries.map(entry => entry.type), ["durable_message", "turn_result"]);
    assert.ok(entries.every(entry => entry.runtimeCommit?.receiptId === receipt.confirmation!.id));
    assert.equal(entries[1].type === "turn_result" && entries[1].result.type, "aborted");
    await storage.dispose(); assert.equal(modelCalls, 0);
    report({ state: "durable-context-only", receipt, modelCalls, entries: entries.length });
  } finally { await local.dispose(); }
}

function sourceOf(value: A2AFiniteOutcome): A2AObservationSource {
  assert.equal(value.observationPersistence.kind, "confirmed");
  if (value.observationPersistence.kind !== "confirmed") throw new Error("Unconfirmed source");
  return value.observationPersistence.source;
}
async function a2aCase() {
  assert.ok(endpoint);
  const storages = new Map<string, ReturnType<typeof createAgentProjectSessionStorage>>();
  const subagents = new GatewaySubagentRuntimeBundle();
  const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(), telemetry,
    sessionCatalog: { list: async () => [] }, continuations: subagents.continuations, buildBrowserUseArgs: args => args, builtinPlugins: [],
    a2aHostSelection: () => ({ bindingId: "peer", endpoint, cardUrl: endpoint.replace("/rpc", "/card"),
      protocolBinding: "JSONRPC", protocolVersion: "1.0", credentials: { kind: "anonymous" }, operations: ["send", "query", "cancel", "followup"] }),
    nativeSessionStorage: { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { const value = createAgentProjectSessionStorage(input); storages.set(input.sessionId, value); return value; } },
  });
  const handle = await registry.createSession({ sessionKey: "session", projectKey: root, channelKey: "test" });
  assert.ok(handle.a2a);
  const consumer = { kind: "one-shot-subagent" as const, sessionId: "session", turnId: "parent", subagentId: "child",
    subagentSessionId: "child-session", definitionId: "explore" };
  const operation = (operationId: string) => ({ call: { projectKey: root, sessionId: "session", turnId: "turn", operationId },
    consumer, operationDeadline: new Date(Date.now() + 10000).toISOString() });
  try {
    if (mode === "a2a-write") {
      const targets: RemoteTarget[] = [];
      for (const name of ["one", "two"]) {
        const sent = await handle.a2a.execute({ ...operation(`send-${name}`), action: "send", request: {
          message: { messageId: name, role: "ROLE_USER", parts: [{ text: "request" }] },
          configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } });
        assert.equal(sent.action, "send");
        if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") throw new Error("Expected task");
        targets.push({ originSend: sent.remote.call, binding: sent.remote.observation.binding, remote: sent.remote.observation.current.remote });
      }
      assert.equal(targets[0].remote.contextId, targets[1].remote.contextId);
      assert.notEqual(targets[0].remote.taskId, targets[1].remote.taskId);
      const saved = [];
      for (const [index, target] of [targets[1], targets[0], targets[1], targets[0]].entries()) {
        const result = await handle.a2a.execute({ ...operation(`query-${index}`), action: "query", target });
        assert.equal(result.action, "query");
        if (result.action !== "query") throw new Error("Expected query");
        assert.deepEqual(result.remote.observation.target, target);
        assert.equal(result.finite.kind, "terminal");
        if (result.finite.kind === "terminal") assert.equal(result.finite.consumption.kind, index < 2 ? "consumed" : "already_consumed");
        assert.equal(result.finite.usage.kind, "unavailable");
        saved.push({ source: sourceOf(result.finite), view: result.finite.contentView, target });
      }
      await save("a2a.json", saved);
      report({ state: "two-terminals-consumed", targets });
    } else {
      const saved = JSON.parse(await fs.readFile(join(root, "a2a.json"), "utf8"));
      const storage = storages.get("session")!;
      const before = await fs.readFile(storage.transcriptPath, "utf8");
      const original = saved[0];
      const defaultRead = await handle.a2a.recover({ consumer, source: original.source, localRelease: { kind: "released" } });
      assert.equal(defaultRead.kind, "unknown");
      for (const altered of [{ ...original.target.binding, projectKey: `${root}/foreign` },
        { ...original.target.binding, sessionId: "foreign" }]) {
        assert.throws(() => handle.a2a!.recover({ consumer, binding: altered, source: original.source, localRelease: { kind: "released" } }), /fixed host scope/);
      }
      const forged = structuredClone(original.source); forged.observation.entryId = "forged";
      const invalid = await handle.a2a.recover({ consumer, binding: original.target.binding, source: forged, localRelease: { kind: "released" } });
      assert.equal(invalid.kind, "unknown");
      for (const item of [saved[3], saved[0], saved[2], saved[1]]) {
        const restored = await handle.a2a.recover({ consumer, binding: item.target.binding, source: item.source, localRelease: { kind: "released" } });
        assert.deepEqual(restored.contentView, item.view);
        assert.equal(restored.kind, "terminal");
        if (restored.kind === "terminal") assert.equal(restored.consumption.kind, "already_consumed");
        assert.equal(restored.usage.kind, "unavailable");
      }
      assert.equal(await fs.readFile(storage.transcriptPath, "utf8"), before);
      const entries = (await storage.persistence.load()).entries;
      const terminals = entries.filter(entry => entry.type === "a2a_terminal_consumed");
      assert.equal(terminals.length, 2);
      assert.deepEqual(terminals.map(entry => entry.consumption.target.remote.taskId).sort(), ["task-one", "task-two"]);
      assert.equal(entries.filter(entry => entry.type === "subagent_completed").length, 0);
      const live = await handle.a2a.execute({ ...operation("old-target-query"), action: "query", target: original.target });
      assert.equal(live.finite.kind, "unknown");
      report({ state: "two-terminals-cold", terminalCount: terminals.length, sources: saved.map((item: { source: unknown }) => item.source) });
    }
  } finally {
    await handle.dispose(); await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes();
    await registry.disposeProjectRuntimes(); await subagents.dispose(); await telemetry.flush();
  }
}

try {
  if (mode.startsWith("commit-")) await commitCase();
  else if (mode.startsWith("crash-")) await crashCase();
  else if (mode.startsWith("wait-")) await waitCase();
  else if (mode.startsWith("a2a-")) await a2aCase();
  else throw new Error(`Unknown mode ${mode}`);
  report({ state: "closed" }); process.disconnect?.();
} catch (error) {
  report({ state: "failed", error: error instanceof Error ? error.stack : String(error) });
  process.exitCode = 1; process.disconnect?.();
}
