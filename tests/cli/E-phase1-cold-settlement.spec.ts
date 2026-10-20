import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { createInitialAgentSessionState } from "../../src/agent/session/AgentSessionState.js";
import { createSessionCompactionModelBinding } from "../../src/agent/session/SessionCompactionModelBinding.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { SessionContextRuntimeBundle } from "../../src/cli/SessionContextRuntimeBundle.js";
import { createNodeInstructionStoragePort, TokenAccountingRuntime } from "../../src/context/index.js";
import { NullLifecycleRuntime } from "../../src/lifecycle/index.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlRuntimeTraceSink } from "../../src/agent/runtime/observation/TraceStore.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { ModelInvocationIdentity } from "../../src/model/protocol/accounting.js";
import type { ModelInvokerPort } from "../../src/agent/modules/protocol.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

test("fixture provider native session main and CLI summary settle once in JSONL and cold session only queries", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-cold-session-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "session.jsonl");
  const config: AgentRuntimeConfig = {
    provider: "fixture", model: "local-model", cwd: root, permissionMode: "default",
    permissionContext: { mode: "default", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
      bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } },
  };
  let routes = 0, sends = 0;
  const router: AgentRouterRuntime = {
    async *stream() { assert.fail("legacy router bypass"); },
    async decide() {
      routes++;
      return { provider: "fixture", model: "local-model", scenarioType: "explicit", isSubagent: false,
        orchestrating: false, resolvedFrom: "explicit", mutations: {} };
    },
    async *execute(_decision, _request, execution) {
      sends++;
      execution.onAttemptAccounting?.({ attemptId: `${execution.logicalCallId}:fixture-attempt`, provider: "fixture", model: "local-model",
        status: "completed", usage: { inputTokens: 12, outputTokens: 3 }, usageSource: "provider", costSource: "unknown" });
      execution.onAccountingCoverage?.("attempts");
      yield { type: "text_delta", text: "fixture local answer" };
      yield { type: "usage", usage: { inputTokens: 12, outputTokens: 3 } };
      yield { type: "message_end", finishReason: "stop" };
    },
  };
  function create(writer: JsonlTranscriptWriter) {
    const binding = createSessionCompactionModelBinding();
    const context = new SessionContextRuntimeBundle({
      sessionKey: "session", projectRoot: root, pilotHome: root, toolResultsDir: root,
      extension: { listCommands: () => [], listSkills: () => [], listMcpInstructions: () => [], listPromptContributions: () => [] },
      instructionStorage: createNodeInstructionStoragePort(),
      toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
      compactionModelBinding: binding, tokenAccounting: new TokenAccountingRuntime({ modelConfig: { providers: {} } }),
      lifecycle: new NullLifecycleRuntime(), modelProvider: "fixture", modelName: "local-model", maxContextTokens: 8192, now: () => new Date(),
    }).compose().context;
    const state = createInitialAgentSessionState("session");
    state.messages = Array.from({ length: 9 }, (_, index) => ({ role: index % 2 ? "assistant" as const : "user" as const,
      content: [{ type: "text" as const, text: index === 0 ? "fixture history ".repeat(200) : `fixture history ${index}` }] }));
    let mainPort!: ModelInvokerPort;
    const session = createAgentSessionWithStorage({
      sessionId: "session", transcript: writer, config, initialState: state,
      dependencies: { router, tools: { registry: { list: () => [] } as never }, context, ownedContext: true, compactionModelBinding: binding },
      agentLoopFactory(input) {
        mainPort = input.sidecarModules.model.execution;
        const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
          ports: { model: mainPort, toolExecution: input.sidecarModules.capability.execution },
          context: input.contextRuntime,
        }));
        return { run: loop.run.bind(loop), snapshotFileState: () => ({}) };
      },
    });
    return { ...session, binding, mainPort };
  }
  const writer = new JsonlTranscriptWriter({ path });
  const live = create(writer);
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "fixture-workspace", sessionId: "session", turnId: "summary-turn" });
  const summaryObservation = new RuntimeObservation({ sessionId: "session", turnId: "summary-turn", runId: "summary-run" }, sink);
  let identities: ModelInvocationIdentity[] = [];
  try {
    const events = [];
    for await (const event of live.handle.submit({ type: "text", text: "fixture main question" }, {
      turnId: "main-turn", execution: { runId: "main-run", operationId: "main-parent" },
    })) events.push(event);
    assert.ok(events.some(event => event.type === "turn_completed" && event.result.type === "success"));
    const compact = await live.handle.compact({ turnId: "summary-turn", execution: { runId: "summary-run" }, observation: summaryObservation });
    assert.equal(compact.type, "compacted", JSON.stringify(compact));
    const rows = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line) as AgentTranscriptEntry);
    const facts = rows.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(facts.length, 2);
    assert.equal(facts.filter(entry => entry.turnId === "main-turn").length, 1);
    assert.equal(facts.filter(entry => entry.turnId === "summary-turn").length, 1);
    identities = facts.map(entry => ({ sessionId: entry.sessionId, turnId: entry.turnId,
      runId: entry.runId, operationId: entry.operationId, invocationId: entry.invocationId }));
    const started = rows.find(entry => entry.type === "compaction_started" && entry.turnId === "summary-turn");
    assert.ok(started?.type === "compaction_started");
    assert.equal(identities.find(identity => identity.turnId === "summary-turn")!.operationId, started.operationId);
    for (const fact of facts) {
      assert.equal(fact.accounting.attempts.length, 1);
      assert.equal(fact.accounting.attempts[0].costUsd, undefined);
      assert.equal(fact.accounting.attempts[0].costSource, "unknown");
      assert.equal(fact.accounting.completeness?.unknownCostCount, 1);
      assert.deepEqual(await live.mainPort.queryInvocationAccounting!(identities.find(identity => identity.invocationId === fact.invocationId)!),
        { state: "settled", accounting: fact.accounting });
    }
    assert.equal(rows.filter(entry => entry.type === "model_request" && entry.turnId === "main-turn").length, 1);
    assert.equal(rows.some(entry => (entry.type === "model_request" || entry.type === "model_stream_event") && entry.turnId === "summary-turn"), false);
    assert.equal(routes, 2);
    assert.equal(sends, 2);
  } finally { await live.handle.dispose(); await writer.close(); await summaryObservation.flush(); }

  const before = await readFile(path, "utf8");
  const coldWriter = new JsonlTranscriptWriter({ path });
  const cold = create(coldWriter);
  try {
    assert.notEqual(cold.mainPort, live.mainPort);
    assert.notEqual(cold.binding, live.binding);
    for (const identity of identities) {
      const result = await cold.mainPort.queryInvocationAccounting!(identity);
      assert.equal(result.state, "settled");
      if (result.state === "settled") assert.equal(result.accounting.invocationId, identity.invocationId);
      assert.deepEqual(await cold.binding.resolveModelPort().queryInvocationAccounting!(identity), result);
      assert.deepEqual(await cold.mainPort.queryInvocationAccounting!({ ...identity, operationId: "missing-operation" }), { state: "unknown" });
    }
    assert.equal(routes, 2);
    assert.equal(sends, 2);
    assert.equal(await readFile(path, "utf8"), before);
  } finally { await cold.handle.dispose(); await coldWriter.close(); }
});
