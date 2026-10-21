import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentSessionWithStorageAsync } from "../../../src/agent/session/createAgentSession.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { AgentTurnInbox } from "../../../src/agent/session/AgentTurnInbox.js";
import type { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import { SubagentContinuationManager } from "../../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentSessionHost } from "../../../src/agent/sub/SubagentSessionHost.js";
import { SubagentProviderRegistry } from "../../../src/agent/sub/SubagentProviderRegistry.js";
import { createSidecarSubagentProvider } from "../../../src/agent/sub/SubagentProvider.js";
import { SUBAGENT_DEFINITIONS } from "../../../src/agent/sub/builtinSubagentTypes.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { NullContextRuntime } from "../../../src/context/NullContextRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { createAgentProjectSessionStorage, createSubagentProjectSessionStorage,
  readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";

function deferred<Value = void>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>(done => { resolve = done; });
  return { promise, resolve };
}

test("continuation terminal reference survives native child and parent JSONL cold reads without reexecution", { timeout: 45_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-continuation-reference-"));
  const firstModel = deferred();
  const releaseModel = deferred();
  const releaseParent = deferred();
  const parentHeld = deferred();
  const noticeSaved = deferred();
  let modelCalls = 0;
  let parentRuns = 0;
  let child: AgentHandle | undefined;
  async function waitGate(gate: Promise<void>, phase: string): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([gate, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(JSON.stringify({ phase, modelCalls, parentRuns,
          childState: child?.state, snapshot: child?.state === "active" ? child.session.snapshot() : undefined,
          parentPending: parent.pendingTurns() }))), 10_000);
      })]);
    } finally { clearTimeout(timer); }
  }
  const config: AgentRuntimeConfig = { provider: "fixture", model: "local", cwd: root,
    permissionMode: "bypassPermissions", permissionContext: createDefaultPermissionContext({ cwd: root,
      mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }) };
  const dependencies: AgentRuntimeDependencies = {
    router: {
      async *stream() { assert.fail("must use execute"); },
      async decide({ request }) { return { provider: request.provider, model: request.model,
        scenarioType: "default", isSubagent: true, orchestrating: false, resolvedFrom: "fallback", mutations: {} }; },
      async *execute() {
        modelCalls++;
        if (modelCalls === 1) { firstModel.resolve(); await releaseModel.promise; }
        yield { type: "text_delta", text: `child reply ${modelCalls}` };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    context: new NullContextRuntime(),
    subagentComposition: { createContext: () => new NullContextRuntime() },
    tools: { registry: new ToolRegistry(), scheduler: { async executeAll() { assert.fail("no tools"); } } },
  };
  const parentStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "parent" });
  const parentLoop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
    parentRuns++;
    parentHeld.resolve();
    await releaseParent.promise;
    const result = { type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
      stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
      startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
    yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
    return { result, messages: input.turn.messages };
  } };
  const { handle: parent } = await createAgentSessionWithStorageAsync({ sessionId: "parent", config,
    dependencies, storage: parentStorage, transcript: parentStorage.transcript, __agentLoopFactory: () => parentLoop });
  const parentRun = (async () => {
    for await (const _event of parent.submit({ type: "text", text: "parent remains active" }, { turnId: "parent-original-turn" })) {}
  })();
  await parentHeld.promise;
  const originalFollowup = parent.followup.bind(parent);
  parent.followup = async (input, options) => {
    const accepted = await originalFollowup(input, options);
    if (options?.metadata?.subagentResultReference) noticeSaved.resolve();
    return accepted;
  };
  const host = new SubagentSessionHost();
  host.setChildConfigurator(input => { child = input.handle; });
  const unbind = host.bindParent({ parent, config, dependencies, projectStorage: { projectRoot: root, pilotHome: root },
    agentLoopFactory: createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: {} })) });
  const providers = new SubagentProviderRegistry();
  providers.register("local", createSidecarSubagentProvider());
  const manager = new SubagentContinuationManager({ providers, host,
    agents: { get: id => id === parent.sessionId ? parent : undefined } });
  t.after(async () => {
    releaseModel.resolve();
    releaseParent.resolve();
    await parentRun;
    await manager.dispose();
    await parent.dispose();
    unbind();
    await providers.dispose();
    dependencies.tools.registry.dispose();
    await rm(root, { recursive: true, force: true });
  });
  const started = await manager.start({ provider: "local", label: "original child", parent,
    definition: SUBAGENT_DEFINITIONS.explore, parentConfig: config, parentDependencies: dependencies,
    input: { type: "text", text: "initial" } });
  await waitGate(firstModel.promise, "first-model");
  const continued = await manager.followup({ childSessionId: started.childSessionId, parent,
    input: { type: "text", text: "follow up" } });
  assert.notEqual(continued.turnId, started.turnId);
  releaseModel.resolve();
  await waitGate(noticeSaved.promise, "notice-saved");
  assert.equal(child?.state, "disposed");
  assert.equal(modelCalls, 2);
  assert.equal(parentRuns, 1);
  const childOptions = { projectRoot: root, pilotHome: root, parentSessionId: parent.sessionId, sessionId: started.childSessionId };
  const childPath = createSubagentProjectSessionStorage(childOptions);
  const childBytes = await readFile(childPath.transcriptPath, "utf8");
  await childPath.dispose();
  const childHistory = await host.inspect({ parent, childSessionId: started.childSessionId });
  const terminals = childHistory.entries.filter(entry => entry.type === "turn_result");
  assert.equal(terminals.length, 2);
  const terminal = terminals.find(entry => entry.turnId === continued.turnId)!;
  assert.equal(terminal.result.type, "success");
  assert.equal(terminal.result.sessionId, continued.childSessionId);
  assert.equal(terminal.result.turnId, continued.turnId);
  const reference = { childSessionId: continued.childSessionId, turnId: continued.turnId,
    entryId: terminal.entryId, sequence: terminal.sequence };
  assert.ok(reference.entryId);
  const parentOptions = { projectRoot: root, pilotHome: root, sessionId: parent.sessionId };
  const parentHistory = await readAgentProjectSessionPersistence(parentOptions);
  assert.ok(parentHistory.entries.every(entry => entry.sessionId === parent.sessionId));
  assert.equal(parentHistory.entries.filter(entry => entry.type === "turn_result").length, 0);
  const notices = parentHistory.entries.filter(entry => entry.type === "agent_turn_enqueued");
  assert.equal(notices.length, 1);
  const enqueued = notices[0]!;
  assert.equal(enqueued.type, "agent_turn_enqueued");
  if (enqueued.type !== "agent_turn_enqueued") assert.fail("missing parent admission");
  assert.deepEqual(enqueued.submitOptions.metadata, { subagentResultReference: reference });
  assert.equal(enqueued.input.type, "text");
  if (enqueued.input.type === "text") assert.match(enqueued.input.text, /settled: completed/);
  const parentBytes = await readFile(parentStorage.transcriptPath, "utf8");
  const coldInbox = new AgentTurnInbox({ sessionId: parent.sessionId,
    recorder: new AgentSessionEventRecorder(parentStorage.transcript), restoredEntries: parentHistory.entries });
  assert.deepEqual(coldInbox.peek(), { itemId: enqueued.itemId, turnId: enqueued.turnId,
    input: enqueued.input, submitOptions: enqueued.submitOptions });
  for (let read = 0; read < 2; read++) {
    assert.deepEqual((await readSubagentProjectSessionPersistence(childOptions)).entries, childHistory.entries);
    assert.deepEqual((await readAgentProjectSessionPersistence(parentOptions)).entries, parentHistory.entries);
    assert.deepEqual((await host.inspect({ parent, childSessionId: started.childSessionId })).entries, childHistory.entries);
  }
  assert.equal(await readFile(childPath.transcriptPath, "utf8"), childBytes);
  assert.equal(await readFile(parentStorage.transcriptPath, "utf8"), parentBytes);
  assert.equal(modelCalls, 2);
  assert.equal(parentRuns, 1);
});
