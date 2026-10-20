import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { SessionSubagentTranscriptBundle } from "../../src/cli/SessionSubagentTranscriptBundle.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import { SubAgentSession } from "../../src/agent/sub/SubAgentSession.js";
import { snapshotSubagentDescriptor } from "../../src/agent/sub/SubagentDescriptor.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { commitTranscript } from "../../src/agent/runtime/context/CommitReceipt.js";

test("production sidechain wrapper preserves exact JSONL commit owner, child scope, order and cold confirmation", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-sidechain-commit-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "parent" });
  const createChild = storage.createSidechainStorage.bind(storage);
  let child!: ReturnType<typeof createChild>;
  let disposals = 0;
  storage.createSidechainStorage = input => {
    child = createChild(input);
    const dispose = child.dispose.bind(child);
    child.dispose = async () => { disposals++; await dispose(); };
    return child;
  };
  const hooks = new SessionSubagentTranscriptBundle({ storage, now: () => new Date() }).compose();
  const sidechain = hooks.subagentTranscriptResolver!("child-agent", "child-session")!;
  t.after(async () => { await sidechain.dispose?.(); await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  assert.equal(sidechain.commitWriter, child.transcript);
  assert.equal(typeof sidechain.queryCommitEntries, "function");
  const router: AgentRouterRuntime = {
    async decide({ request }) { return { provider: request.provider, model: request.model, scenarioType: "default",
      isSubagent: true, orchestrating: false, resolvedFrom: "fallback", mutations: {} }; },
    async *execute() {
      yield { type: "text_delta", text: "Scope: inputs\nResult: ok\nKey files: none\nFiles changed: none\nIssues: none" };
      yield { type: "message_end", finishReason: "stop" };
    },
    async *stream() { assert.fail("legacy stream bypass"); },
  };
  const descriptor = snapshotSubagentDescriptor({ mode: "one-shot", provider: "pilotdeck-sidecar", definitionId: "explore" });
  const session = new SubAgentSession({
    definition: SUBAGENT_DEFINITIONS.explore, directive: "Inspect inputs.",
    parentSessionId: "parent", parentTurnId: "parent-turn", subagentSessionId: "child-session", subagentId: "child-agent",
    parentConfig: { provider: "p", model: "m", cwd: root, runMode: "agent", permissionMode: "bypassPermissions",
      permissionContext: { mode: "bypassPermissions", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } },
    parentDependencies: { router, tools: { registry: new ToolRegistry(), scheduler: {} as never } }, sidechainTranscript: sidechain,
  });
  await session.runSidecar(descriptor);
  assert.equal(disposals, 0, "provider borrows storage until the caller releases it");
  assert.equal(existsSync(`${child.transcriptPath}.writer.lock`), true);
  assert.equal(hooks.subagentTranscriptResolver!("child-agent", "child-session"), sidechain);
  const live = await readTranscript(child.transcriptPath);
  assert.deepEqual(live.diagnostics, []);
  const types = live.entries.map(entry => entry.type);
  assert.equal(types[0], "turn_started");
  assert.equal(types[1], "subagent_descriptor");
  assert.equal(types[2], "accepted_input");
  assert.equal(types.at(-1), "turn_result");
  assert.ok(types.indexOf("assistant_message") > types.indexOf("accepted_input"));
  assert.ok(types.indexOf("assistant_message") < types.indexOf("turn_result"));
  assert.equal(live.entries.every(entry => entry.sessionId === "child-session" && entry.turnId === "child-agent-t0"), true);
  assert.deepEqual(live.entries.map(entry => entry.sequence), live.entries.map((_entry, index) => index + 1));
  for (const [index, entry] of live.entries.entries()) assert.equal(entry.parentEntryId, live.entries[index - 1]?.entryId ?? null);
  const terminal = live.entries.at(-1)!;
  assert.ok(terminal.runtimeCommit);
  assert.equal(terminal.runtimeCommit.operationId, "child-agent-t0:result");
  assert.equal(terminal.runtimeCommit.owner, "transcript");
  const confirmed = await sidechain.queryCommitEntries!(terminal.runtimeCommit.operationId);
  assert.deepEqual(confirmed, [terminal]);
  assert.equal((await storage.persistence.load()).entries.length, 0, "child facts must stay out of parent transcript");
  await sidechain.dispose?.();
  await sidechain.dispose?.();
  assert.equal(disposals, 1);
  assert.equal(existsSync(`${child.transcriptPath}.writer.lock`), false);
  const cold = storage.createSidechainStorage({ sessionId: "child-session", subagentId: "child-agent" });
  try {
    const restored = await cold.restore();
    assert.deepEqual(restored.entries, live.entries);
    assert.deepEqual(await cold.transcript.queryCommitEntries!(terminal.runtimeCommit.operationId), [terminal]);
    const raw = new JsonlTranscriptWriter({ path: child.transcriptPath });
    assert.deepEqual(await raw.queryCommitEntries(terminal.runtimeCommit.operationId), [terminal]);
  } finally { await cold.dispose(); }
});

test("legacy sidechain bound methods without an exact commit owner remain unconfirmed", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-sidechain-legacy-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "parent" });
  const hooks = new SessionSubagentTranscriptBundle({ storage, now: () => new Date() }).compose();
  const sidechain = hooks.subagentTranscriptResolver!("child-agent", "child-session")!;
  t.after(async () => { await sidechain.dispose?.(); await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const legacy = { recordSessionEvent: sidechain.recordSessionEvent!, recordAcceptedInput: sidechain.recordAcceptedInput,
    recordDurableMessage: sidechain.recordDurableMessage, recordTurnResult: sidechain.recordTurnResult! };
  await assert.rejects(commitTranscript(legacy, "legacy-start", {}, async () => {
    await legacy.recordSessionEvent("child-session", "child-turn", { type: "turn_started" });
  }, { sessionId: "child-session", turnId: "child-turn", expectedEntries: [{ type: "turn_started" }] }),
  { code: "AGENT_LOOP_RESULT_UNKNOWN" });
});
