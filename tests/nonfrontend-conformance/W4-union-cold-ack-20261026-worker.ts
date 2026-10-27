import assert from "node:assert/strict";
import fs from "node:fs";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { createAgentProjectSessionStorage, createSubagentProjectSessionStorage, readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { replaceLastWebSessionTurn, finalizeLastWebSessionTurnReplacement } from "../../src/web/server/replaceLastTurn.js";
import { nodeProjectSessionReplacementPort } from "../../src/session/replacement/NodeProjectSessionReplacementPort.js";
import { createAgentSessionWithStorageAsync } from "../../src/agent/session/createAgentSession.js";
import { resumeAgentSession } from "../../src/session/resume/resumeAgentSession.js";
import { SubagentSessionHost } from "../../src/agent/sub/SubagentSessionHost.js";
import { SubagentContinuationManager } from "../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";
import { createSidecarSubagentProvider } from "../../src/agent/sub/SubagentProvider.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { NullContextRuntime } from "../../src/context/NullContextRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { AgentTurnInbox } from "../../src/agent/session/AgentTurnInbox.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import type { AgentTurnResultTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

const [mode, root, fault] = process.argv.slice(2);
const evidencePath = join(root, "evidence.json");
const options = { projectRoot: root, pilotHome: root, sessionId: "parent" };
const lost = new Error("W4_AFTER_PHYSICAL_WRITE_ACK_LOST");
const config = { provider: "fixture", model: "local", cwd: root, isSubagent: true,
  permissionMode: "bypassPermissions" as const, permissionContext: createDefaultPermissionContext({ cwd: root,
    mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }) };
async function emit(value: unknown) { console.log(JSON.stringify(value)); }

if (mode === "replacement-write") {
  const sessionId = "web:w4-cold";
  const storage = createAgentProjectSessionStorage({ ...options, sessionId });
  await storage.transcript.recordAcceptedInput(sessionId, "old", [{ role: "user", content: [{ type: "text", text: "old" }] }]);
  await storage.transcript.recordDurableMessage(sessionId, "old", { role: "assistant", content: [{ type: "text", text: "old answer" }] });
  const path = storage.transcriptPath;
  await storage.dispose();
  let prepares = 0, finalizes = 0, backupRemoves = 0;
  const port = {
    ...nodeProjectSessionReplacementPort,
    async prepare(input: Parameters<typeof nodeProjectSessionReplacementPort.prepare>[0]) {
      prepares++;
      await nodeProjectSessionReplacementPort.prepare(input);
      if (fault === "journal-ack") throw lost;
    },
    async finalize(input: Parameters<typeof nodeProjectSessionReplacementPort.finalize>[0]) {
      finalizes++;
      await nodeProjectSessionReplacementPort.finalize(input);
      if (fault === "finalize-ack") throw lost;
    },
  };
  let transactionId: string;
  try {
    const prepared = await replaceLastWebSessionTurn({ sessionKey: sessionId, expectedTurnId: "old", replacementTurnId: "new" },
      { projectRoot: root, pilotHome: root, sessionReplacementPort: port });
    transactionId = prepared.transactionId;
  } catch (error) {
    assert.equal(fault, "journal-ack"); assert.equal(error, lost);
    const names = await readdir(join(path, ".."));
    transactionId = names.find(name => name.endsWith(".replace.json"))!.match(/([0-9a-f-]{36})\.replace\.json$/)![1];
  }
  if (fault !== "journal-ack") {
    const accepted = createAgentProjectSessionStorage({ ...options, sessionId });
    await accepted.transcript.recordAcceptedInput(sessionId, "new", [{ role: "user", content: [{ type: "text", text: "corrected" }] }]);
    await accepted.dispose();
    // Fail after the native backup deletion, leaving the original journal for cold recovery.
    const originalRm = fs.promises.rm;
    if (fault === "finalize-partial") {
      fs.promises.rm = (async (
        target: Parameters<typeof originalRm>[0],
        opts: Parameters<typeof originalRm>[1],
      ) => {
        const result = await originalRm(target, opts);
        if (String(target).endsWith(".replace.bak")) { backupRemoves++; throw lost; }
        return result;
      }) as typeof originalRm;
      syncBuiltinESMExports();
    }
    try {
      await assert.rejects(finalizeLastWebSessionTurnReplacement({ sessionKey: sessionId, transactionId, action: "commit" },
        { projectRoot: root, pilotHome: root, sessionReplacementPort: port }), error => error === lost);
    } finally { fs.promises.rm = originalRm; syncBuiltinESMExports(); }
  }
  const bytes = await readFile(path, "utf8");
  const artifacts = (await readdir(join(path, ".."))).filter(name => name.includes(".replace."));
  const evidence = { fault, sessionId, transactionId, path, bytes, artifacts, prepares, finalizes, backupRemoves };
  assert.equal(prepares, 1);
  assert.equal(finalizes, fault === "journal-ack" ? 0 : 1);
  assert.equal(artifacts.length, fault === "journal-ack" ? 2 : fault === "finalize-partial" ? 1 : 0);
  await writeFile(evidencePath, JSON.stringify(evidence)); await emit(evidence);
} else if (mode === "replacement-cold") {
  const e = JSON.parse(await readFile(evidencePath, "utf8"));
  const outcome = nodeProjectSessionReplacementPort.recover({ pilotHome: root });
  assert.deepEqual(outcome.failures, []);
  assert.equal(outcome.rolledBack, e.fault === "journal-ack" ? 1 : 0);
  assert.equal(outcome.committed, e.fault === "finalize-partial" ? 1 : 0);
  if (e.fault === "finalize-partial") assert.deepEqual(outcome.outcomes, [{ projectRoot: root, sessionId: e.sessionId,
    transactionId: e.transactionId, action: "commit", status: "confirmed" }]);
  const entries = (await readAgentProjectSessionPersistence({ ...options, sessionId: e.sessionId })).entries;
  assert.equal(entries.filter(entry => entry.type === "accepted_input").length, 1);
  assert.equal(entries.find(entry => entry.type === "accepted_input")!.turnId, e.fault === "journal-ack" ? "old" : "new");
  if (e.fault !== "journal-ack") assert.equal(await readFile(e.path, "utf8"), e.bytes);
  assert.equal((await readdir(join(e.path, ".."))).filter(name => name.includes(".replace.")).length, 0);
  assert.equal(nodeProjectSessionReplacementPort.recover({ pilotHome: root }).cleaned, 0);
  await emit({ outcome, secondRecoveryEffects: 0, prepares: e.prepares, finalizes: e.finalizes });
} else if (mode === "child-write") {
  let modelCalls = 0, effects = 0, parentCommits = 0, ackFailures = 0;
  const effectPath = join(root, "child-effect.txt");
  const registry = new ToolRegistry();
  const dependencies = {
    router: { async *stream() { assert.fail("execute only"); },
      async decide({ request }: any) { return { provider: request.provider, model: request.model, scenarioType: "default",
        isSubagent: true, orchestrating: false, resolvedFrom: "fallback", mutations: {} }; },
      async *execute() {
        modelCalls++; effects++;
        await writeFile(effectPath, "one child execution effect", { flag: "wx" });
        yield { type: "text_delta", text: "child done" }; yield { type: "message_end", finishReason: "stop" };
      } }, context: new NullContextRuntime(), subagentComposition: { createContext: () => new NullContextRuntime() },
    tools: { registry, scheduler: { async executeAll() { assert.fail("no tool execution claimed"); } } },
  };
  const storage = createAgentProjectSessionStorage(options);
  const original = storage.transcript.recordSessionEvent.bind(storage.transcript);
  let failed!: () => void;
  const observed = new Promise<void>(resolve => { failed = resolve; });
  storage.transcript.recordSessionEvent = async (...args) => {
    const result = await original(...args);
    if (args[2].type === "agent_turn_enqueued" && args[2].submitOptions.metadata?.subagentResultReference) {
      parentCommits++; ackFailures++; failed(); throw lost;
    }
    return result;
  };
  const { handle: parent } = await createAgentSessionWithStorageAsync({ sessionId: "parent", config, dependencies: dependencies as never,
    storage, transcript: storage.transcript, __agentLoopFactory: () => ({ snapshotFileState: () => ({}),
      async *run() { assert.fail("parent must remain unclaimed"); } }) });
  const host = new SubagentSessionHost();
  const unbind = host.bindParent({ parent, config, dependencies: dependencies as never, projectStorage: options,
    agentLoopFactory: createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: {} })) });
  const providers = new SubagentProviderRegistry(); providers.register("local", createSidecarSubagentProvider());
  const manager = new SubagentContinuationManager({ providers, host, agents: { get: id => id === "parent" ? parent : undefined } });
  const admission = await manager.start({ provider: "local", label: "lost parent ACK", childSessionId: "w4-child", parent,
    definition: SUBAGENT_DEFINITIONS.explore, parentConfig: config, parentDependencies: dependencies as never,
    input: { type: "text", text: "write once" } });
  await observed; await manager.dispose();
  assert.deepEqual(parent.pendingTurns(), []);
  const parentEntries = (await storage.events.read()).entries;
  assert.equal(parentEntries.filter(entry => entry.type === "agent_turn_enqueued").length, 1);
  assert.equal(parentEntries.filter(entry => entry.type === "turn_started").length, 0);
  const childOptions = { ...options, sessionId: admission.childSessionId, parentSessionId: "parent", sidechainId: admission.childSessionId };
  const child = createSubagentProjectSessionStorage(childOptions);
  const childPath = child.transcriptPath; await child.dispose();
  const childBytes = await readFile(childPath, "utf8");
  const terminals = (await readSubagentProjectSessionPersistence(childOptions)).entries.filter(entry => entry.type === "turn_result");
  assert.equal(terminals.length, 1); assert.equal(terminals[0].result.type, "success");
  await parent.dispose(); unbind(); await providers.dispose(); registry.dispose();
  const evidence = { modelCalls, effects, parentCommits, ackFailures, childPath, childBytes, childOptions, effectPath, admission };
  assert.deepEqual({ modelCalls, effects, parentCommits, ackFailures }, { modelCalls: 1, effects: 1, parentCommits: 1, ackFailures: 1 });
  await writeFile(evidencePath, JSON.stringify(evidence)); await emit(evidence);
} else if (mode === "child-cold") {
  const e = JSON.parse(await readFile(evidencePath, "utf8"));
  const coldRegistry = new ToolRegistry();
  let parentRuns = 0;
  const loop = { snapshotFileState: () => ({}), async *run(input: any) {
    parentRuns++;
    const result = { type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId, stopReason: "completed", usage: {},
      permissionDenials: [], turns: 1, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
    yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
    return { result, messages: input.turn.messages };
  } };
  const resume = { sessionId: "parent", projectStorage: options, config,
    dependencies: { router: {} as never, tools: { registry: coldRegistry } }, __agentLoopFactory: () => loop as never };
  if (process.env.W4_SUPPORTED_RECOVERY === "1") {
    (resume as any).recoverQueuedInput = async ({ entries, unresolved }: any) => {
      assert.deepEqual(unresolved, [{ kind: "queued_input", id: entries.find((entry: any) => entry.type === "agent_turn_enqueued")?.itemId, state: "incomplete" }]);
      const queued = entries.find((entry: any) => entry.type === "agent_turn_enqueued");
      assert.ok(queued);
      const reference = queued.submitOptions.metadata?.subagentResultReference;
      assert.ok(reference);
      const childEntries = (await readSubagentProjectSessionPersistence(e.childOptions)).entries;
      const terminal = childEntries.find((entry): entry is AgentTurnResultTranscriptEntry =>
        entry.type === "turn_result" && entry.turnId === reference.turnId);
      assert.ok(terminal);
      assert.equal(terminal.entryId, reference.entryId);
      assert.equal(terminal.sequence, reference.sequence);
      assert.equal(terminal.result.sessionId, reference.childSessionId);
      return { itemId: queued.itemId, turnId: queued.turnId };
    };
  }
  const parentBefore = (await readAgentProjectSessionPersistence(options)).entries;
  const storage = createAgentProjectSessionStorage(options);
  const inbox = new AgentTurnInbox({ sessionId: "parent", recorder: new AgentSessionEventRecorder(storage.transcript), restoredEntries: parentBefore });
  const pending = inbox.snapshot(); assert.equal(pending.length, 1);
  const item = pending[0];
  const reference = item.submitOptions.metadata!.subagentResultReference as any;
  const child = (await readSubagentProjectSessionPersistence(e.childOptions)).entries;
  const terminal = child.find(entry => entry.type === "turn_result")!;
  assert.deepEqual(reference, { childSessionId: e.admission.childSessionId, turnId: e.admission.turnId,
    entryId: terminal.entryId, sequence: terminal.sequence });
  await storage.dispose();
  if (process.env.W4_SUPPORTED_RECOVERY === "1") {
    const first = await resumeAgentSession(resume);
    await first.handle.whenIdle();
    assert.equal(parentRuns, 1);
    await first.handle.dispose();
    const second = await resumeAgentSession(resume);
    assert.deepEqual(second.handle.pendingTurns(), []);
    await second.handle.whenIdle();
    await second.handle.dispose();
    assert.equal(parentRuns, 1);
    const parentEntries = (await readAgentProjectSessionPersistence(options)).entries;
    assert.equal(parentEntries.filter(entry => entry.type === "agent_turn_enqueued").length, 1);
    assert.equal(parentEntries.filter(entry => entry.type === "turn_started").length, 1);
    assert.equal(parentEntries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(await readFile(e.childPath, "utf8"), e.childBytes);
    assert.equal(await readFile(e.effectPath, "utf8"), "one child execution effect");
    await emit({ parentRuns, originalModelCalls: e.modelCalls, originalEffects: e.effects, originalParentCommits: e.parentCommits,
      reference, childTranscriptUnchanged: true, coldChildExecutions: 0, coldResumeRefusals: 0,
      consumptionVerified: true, secondColdPending: 0, supportedInterface: "recoverQueuedInput" });
    process.exit(0);
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    await assert.rejects(resumeAgentSession(resume), (error: any) => {
      assert.equal(error.code, "session_execution_unresolved");
      assert.deepEqual(error.unresolved, [{ kind: "queued_input", id: item.itemId, state: "incomplete" }]);
      return true;
    });
  }
  assert.equal(parentRuns, 0);
  coldRegistry.dispose();
  const parentEntries = (await readAgentProjectSessionPersistence(options)).entries;
  assert.deepEqual(parentEntries, parentBefore);
  assert.equal(parentEntries.filter(entry => entry.type === "agent_turn_enqueued").length, 1);
  for (const type of ["turn_started", "turn_result"]) assert.equal(parentEntries.filter(entry => entry.type === type).length, 0);
  assert.equal(await readFile(e.childPath, "utf8"), e.childBytes);
  assert.equal(await readFile(e.effectPath, "utf8"), "one child execution effect");
  await emit({ parentRuns, originalModelCalls: e.modelCalls, originalEffects: e.effects, originalParentCommits: e.parentCommits,
    reference, childTranscriptUnchanged: true, coldChildExecutions: 0, blocked: "W1 validateAgentProjectSessionRecovery rejects queued_input before Handle creation",
    coldResumeRefusals: 2, consumptionVerified: false });
} else { throw new Error(`Unknown mode ${mode}`); }
