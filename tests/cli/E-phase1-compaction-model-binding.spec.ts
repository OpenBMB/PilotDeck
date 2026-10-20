import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { SessionContextRuntimeBundle } from "../../src/cli/SessionContextRuntimeBundle.js";
import { createSessionCompactionModelBinding, type SessionCompactionModelBinding } from "../../src/agent/session/SessionCompactionModelBinding.js";
import { createSessionMemoryModelBinding, type SessionMemoryModelBinding } from "../../src/agent/session/SessionMemoryModelBinding.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../src/agent/modules/protocol.js";
import { createNodeInstructionStoragePort, EdgeClawMemoryProvider, TokenAccountingRuntime, type CompactionPort } from "../../src/context/index.js";
import { NullLifecycleRuntime } from "../../src/lifecycle/index.js";
import { invocationAccounting } from "../../src/model/protocol/accounting.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { AgentSessionRuntimeBundle } from "../../src/agent/session/AgentSessionRuntimeBundle.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { createAuxiliaryAccountingConsumer } from "../../src/agent/modules/llm/auxiliaryInvocationAccounting.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlRuntimeTraceSink } from "../../src/agent/runtime/observation/TraceStore.js";
import type { AgentRouterRuntime, AgentRuntimeDependencies } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import { createSubagentRuntimeComposition } from "../../src/agent/sub/SubagentRuntimeComposition.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";
import type { DefaultContextRuntime } from "../../src/context/index.js";

const execution: ModelExecutionContext = { sessionId: "s", turnId: "t", runId: "r", operationId: "op" };
const messages = [
  { role: "user" as const, content: [{ type: "text" as const, text: "history ".repeat(200) }] },
  { role: "assistant" as const, content: [{ type: "text" as const, text: "prior answer" }] },
  { role: "user" as const, content: [{ type: "text" as const, text: "second prior question" }] },
  { role: "assistant" as const, content: [{ type: "text" as const, text: "second prior answer" }] },
  { role: "user" as const, content: [{ type: "text" as const, text: "third prior question" }] },
  { role: "assistant" as const, content: [{ type: "text" as const, text: "third prior answer" }] },
  { role: "user" as const, content: [{ type: "text" as const, text: "current question" }] },
];
function compose(binding?: SessionCompactionModelBinding, compaction?: CompactionPort) {
  return new SessionContextRuntimeBundle({
    sessionKey: "s", projectRoot: "/workspace", pilotHome: "/pilot-home", toolResultsDir: "/workspace/results",
    extension: { listCommands: () => [], listSkills: () => [], listMcpInstructions: () => [], listPromptContributions: () => [] },
    instructionStorage: createNodeInstructionStoragePort(),
    toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
    model: { async *stream() { assert.fail("legacy router bypass"); } },
    compactionModelBinding: binding, compaction,
    tokenAccounting: new TokenAccountingRuntime({ modelConfig: { providers: {} } }),
    lifecycle: new NullLifecycleRuntime(), modelProvider: "p", modelName: "m", maxContextTokens: 8192, now: () => new Date(),
  }).compose();
}
function port(consumer?: ModelInvokerPort["consumeAccounting"], prepare?: (context: ModelExecutionContext) => void): ModelInvokerPort {
  return {
    consumeAccounting: consumer,
    async prepare({ request, context }) { prepare?.(context); return { request, provider: "p", model: "m" }; },
    async *stream() { yield { type: "text_delta", text: "summary" }; yield { type: "message_end", finishReason: "stop" }; },
    async settleInvocation({ context }) { return invocationAccounting(context.invocationId!, []); },
  };
}
function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

function composeMemory(binding: SessionMemoryModelBinding, memoryResolver: EdgeClawMemoryProvider) {
  return new SessionContextRuntimeBundle({
    sessionKey: "memory-session", projectRoot: "/workspace", pilotHome: "/pilot-home", toolResultsDir: "/workspace/results",
    extension: { listCommands: () => [], listSkills: () => [], listMcpInstructions: () => [], listPromptContributions: () => [] },
    instructionStorage: createNodeInstructionStoragePort(),
    toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
    memoryResolver, memoryModelBinding: binding,
    tokenAccounting: new TokenAccountingRuntime({ modelConfig: { providers: {} } }),
    lifecycle: new NullLifecycleRuntime(), modelProvider: "p", modelName: "m", maxContextTokens: 8192, now: () => new Date(),
  }).compose();
}

function memoryModelPort(calls: string[]): ModelInvokerPort {
  return {
    async prepare({ context }) { calls.push(`prepare:${context.invocationId}`); return { request: { provider: "p", model: "m", messages: [] }, provider: "p", model: "m" }; },
    async *stream({ context }) { calls.push(`stream:${context.invocationId}`); yield { type: "text_delta", text: "memory answer" }; },
    async settleInvocation({ context }) { calls.push(`settle:${context.invocationId}`); return invocationAccounting(context.invocationId!, []); },
    consumeAccounting(_accounting, context) { calls.push(`consume:${context.invocationId}`); },
  };
}

test("CLI memory retrieval reaches settlement/accounting through the selected session model", async () => {
  const calls: string[] = [];
  let serviceCalls = 0;
  const memory = new EdgeClawMemoryProvider({
    service: {
      async retrieveContext(_query, options) {
        serviceCalls += 1;
        if (!options?.modelCall || !options.modelExecution) throw new Error("memory model execution was not selected");
        const answer = await options.modelCall({
          provider: "p", model: "m", systemPrompt: "memory system", userPrompt: "memory query",
          execution: options.modelExecution,
        });
        return { systemContext: answer };
      },
      captureTurn: () => ({ captured: true, normalizedMessages: [], sessionKey: "memory-session" }),
    },
  });
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: memoryModelPort(calls), consumeAccounting: (accounting, context) => {
    calls.push(`accounting:${accounting.invocationId}:${context.operationId}`);
  } });
  const context = composeMemory(binding, memory).context;
  const prepared = await new RuntimeObservation({
    sessionId: "memory-session", turnId: "memory-turn", runId: "memory-run", operationId: "memory-op",
  }, new JsonlRuntimeTraceSink({ root: process.cwd() }, { workspaceId: "w", sessionId: "memory-session", turnId: "memory-turn" }))
    .run(() => context.prepareForModel({
      sessionId: "memory-session", turnId: "memory-turn", cwd: "/workspace", provider: "p", model: "m",
      permissionMode: "default", additionalWorkingDirectories: [], messages: [{ role: "user", content: [{ type: "text", text: "recall" }] }], tools: [],
    }));
  assert.equal(serviceCalls, 1);
  assert.deepEqual(calls.map(call => call.split(":", 1)[0]), ["prepare", "stream", "settle", "accounting"]);
  assert.ok(prepared.materialization?.runtimeContexts.some(entry => entry.text.includes("memory answer")));
});

test("CLI memory retrieval with missing execution identity sends zero model calls", async () => {
  let serviceCalls = 0;
  const memory = new EdgeClawMemoryProvider({
    service: {
      async retrieveContext() { serviceCalls += 1; return { systemContext: "must not run" }; },
      captureTurn: () => ({ captured: true, normalizedMessages: [], sessionKey: "memory-session" }),
    },
  });
  const calls: string[] = [];
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: memoryModelPort(calls), consumeAccounting: () => undefined });
  const prepared = await composeMemory(binding, memory).context.prepareForModel({
    sessionId: "memory-session", turnId: "memory-turn", cwd: "/workspace", provider: "p", model: "m",
    permissionMode: "default", additionalWorkingDirectories: [], messages: [{ role: "user", content: [{ type: "text", text: "recall" }] }], tools: [],
  });
  assert.equal(serviceCalls, 0);
  assert.equal(calls.length, 0);
  assert.equal(prepared.diagnostics.find(diagnostic => diagnostic.code === "memory_model_unavailable")?.code, "memory_model_unavailable");
});

test("CLI native summary uses the late selected model, retains execution and awaits its consumer", async () => {
  const binding = createSessionCompactionModelBinding();
  const bundle = compose(binding);
  const entered = gate(), release = gate();
  const calls: ModelExecutionContext[] = [];
  const selected = port(async (accounting, child) => {
    assert.equal(accounting.invocationId, child.invocationId);
    entered.open(); await release.promise;
  }, child => { calls.push(child); });
  binding.bind({ modelPort: selected, consumeAccounting: selected.consumeAccounting });
  let completed = false;
  const running = bundle.context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, execution)
    .then(result => { completed = true; return result; });
  try {
    await Promise.race([entered.promise, running.then(() => { assert.fail("summary finished before consumer entry"); })]);
    assert.equal(completed, false);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].turnId, "t");
    assert.equal(calls[0].runId, "r");
    assert.equal(calls[0].operationId, "op");
    assert.ok(calls[0].invocationId);
  } finally { release.open(); }
  assert.ok((await running).summaryMessage);
});

test("CLI missing consumer permits construction and deterministic skip but summary sends nothing", async () => {
  let prepares = 0;
  const binding = createSessionCompactionModelBinding();
  const bundle = compose(binding);
  binding.bind({ modelPort: port(undefined, () => { prepares++; }) });
  assert.equal((await bundle.context.tryAutoCompact({ messages: [] })).type, "skipped");
  const result = await bundle.context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, execution);
  assert.match(result.error!, /accounting consumer is unavailable/);
  assert.equal(result.summaryMessage, undefined);
  assert.equal(prepares, 0);
});

test("CLI failed accounting delivery cannot publish a successful summary", async () => {
  const failure = new Error("consumer rejected original accounting");
  const binding = createSessionCompactionModelBinding();
  const selected = port(() => { throw failure; });
  binding.bind({ modelPort: selected, consumeAccounting: selected.consumeAccounting });
  const result = await compose(binding).context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, execution);
  assert.equal(result.error, failure.message);
  assert.equal(result.summaryMessage, undefined);
});

test("CLI opaque shared compaction cannot bypass session model binding", async () => {
  let invoked = false;
  const result = compose(undefined, {
    async autoCompact() { invoked = true; assert.fail("shared model closure"); },
    buildPostCompactMessages: () => [], truncateHeadPreservingCheckpoint: value => value,
  });
  await assert.rejects(result.context.tryAutoCompact({ messages }), { code: "COMPACTION_SESSION_BINDING_UNAVAILABLE" });
  assert.equal(invoked, false);
});

test("CLI stage composition retains deterministic capabilities and replaces a shared summary closure", async () => {
  const binding = createSessionCompactionModelBinding();
  let summaries = 0;
  const selected = port(() => { summaries++; });
  binding.bind({ modelPort: selected, consumeAccounting: selected.consumeAccounting });
  const { TokenBudgetManager, AutoCompactionPolicy } = await import("../../src/context/index.js");
  const budget = new TokenBudgetManager();
  const bundle = compose(binding, {
    budget, policy: new AutoCompactionPolicy({ tokenBudget: budget }),
    async autoCompact() { assert.fail("old project orchestrator closes over shared model"); },
    summary: { async run() { assert.fail("shared summary bypass"); } },
    buildPostCompactMessages: result => result.summaryMessage ? [result.summaryMessage, ...result.messagesToKeep] : result.messagesToKeep,
    truncateHeadPreservingCheckpoint: value => value,
  });
  assert.equal((await bundle.context.tryAutoCompact({ messages: [] })).type, "skipped");
  await bundle.context.tryAutoCompact({ messages, trigger: "manual", manualForce: true, execution });
  assert.ok(summaries > 0);
});

test("actual session selection delivers auxiliary accounting to the original trace without main-step entries", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-selected-binding-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" });
  const observation = new RuntimeObservation({ sessionId: "s", turnId: "t", runId: "r", operationId: "op" }, sink);
  const selected = port(createAuxiliaryAccountingConsumer(() => RuntimeObservation.current()));
  const binding = createSessionCompactionModelBinding();
  const bundle = compose(binding);
  const transcript = new InMemoryTranscriptWriter();
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "s", transcript,
    config: { provider: "p", model: "m", cwd: root, permissionMode: "default",
      permissionContext: { mode: "default", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {} as never, tools: { registry: { list: () => [] } as never },
      ports: { model: selected }, context: bundle.context, ownedContext: true, compactionModelBinding: binding },
  }).compose();
  try {
    const result = await observation.run(() => bundle.context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, execution));
    assert.ok(result.summaryMessage);
    assert.equal(transcript.entries.some(entry => entry.type === "model_request"), false);
    const stored = (await readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const completion = stored.find(line => line.record?.name === "model.auxiliary.completed").record;
    assert.equal(completion.data.delivery, "process_local");
    assert.equal(completion.data.durability, "unconfirmed");
    assert.equal(completion.correlation.operationId, "op");
    assert.equal(completion.data.accounting.invocationId, completion.correlation.modelInvocationId);
    assert.notEqual(resources.dependencies.ports!.model, binding.resolveModelPort());
  } finally { await resources.dispose(); }
});

test("default Router session summary reaches the real auxiliary consumer and trace", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-default-router-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" });
  const observation = new RuntimeObservation(execution, sink);
  const binding = createSessionCompactionModelBinding();
  const bundle = compose(binding);
  const transcript = new InMemoryTranscriptWriter();
  let routed = 0, sent = 0;
  const router: AgentRouterRuntime = {
    async *stream() { assert.fail("legacy Router stream bypass"); },
    async decide() {
      routed++;
      return { provider: "p", model: "m", scenarioType: "explicit", isSubagent: false,
        orchestrating: false, resolvedFrom: "explicit", mutations: {} };
    },
    async *execute(_decision, _request, context) {
      sent++;
      assert.equal(context.sessionId, "s");
      assert.equal(context.turnId, "t");
      assert.equal(context.runId, "r");
      context.onAttemptAccounting?.({ attemptId: `${context.logicalCallId}:attempt`, provider: "p", model: "m",
        status: "completed", usage: { inputTokens: 12, outputTokens: 3 }, usageSource: "provider",
        costUsd: 0.01, costSource: "provider_reported" });
      context.onAccountingCoverage?.("attempts");
      yield { type: "text_delta", text: "default Router summary" };
      yield { type: "message_end", finishReason: "stop" };
    },
  };
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "s", transcript,
    config: { provider: "p", model: "m", cwd: root, permissionMode: "default",
      permissionContext: { mode: "default", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router, tools: { registry: { list: () => [] } as never },
      context: bundle.context, ownedContext: true, compactionModelBinding: binding },
  }).compose();
  try {
    const result = await observation.run(() => bundle.context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, execution));
    assert.ok(result.summaryMessage, result.error);
    assert.equal(routed, 1);
    assert.equal(sent, 1);
    assert.equal(transcript.entries.some(entry => entry.type === "model_request" || entry.type === "model_stream_event"), false);
    const rows = (await readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const completions = rows.filter(row => row.record?.name === "model.auxiliary.completed");
    assert.equal(completions.length, 1);
    const completion = completions[0].record;
    assert.equal(completion.correlation.operationId, "op");
    assert.equal(completion.data.accounting.invocationId, completion.correlation.modelInvocationId);
    assert.equal(completion.data.delivery, "process_local");
    assert.equal(completion.data.durability, "unconfirmed");
    assert.equal(completion.data.accounting.coverage, "attempts");
    assert.equal(completion.data.accounting.attempts.length, 1);
  } finally { await resources.dispose(); }
});

test("native Gateway reload creates a fresh bound CLI cell and disposal rejects the old one", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-binding-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent:\n  model: p/m\nmodel:\n  providers:\n    p:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        m:\n          capabilities:\n            supportsToolUse: true\n`);
  const cells: SessionCompactionModelBinding[] = [];
  const local = createLocalGateway({
    projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testAgentLoopFactory: ({ dependencies }) => {
      assert.ok(dependencies.compactionModelBinding);
      cells.push(dependencies.compactionModelBinding);
      return {
        snapshotFileState: () => ({}),
        async *run(input) {
          const result = {
            type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
            finalMessage: { role: "assistant" as const, content: [{ type: "text" as const, text: "ok" }] },
            stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
            startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
          };
          yield { type: "turn_completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
          return { result, messages: input.turn.messages };
        },
      };
    },
  });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  async function submit(runId: string) {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "s", projectKey: root, channelKey: "test", runId, message: "hello" })) events.push(event);
    assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
    assert.ok(events.some(event => event.type === "turn_completed"));
  }
  await submit("first");
  await local.gateway.reloadExtensions!({ projectKey: root });
  await submit("second");
  assert.equal(cells.length, 2);
  assert.notEqual(cells[0], cells[1]);
  assert.throws(() => cells[0].resolveModelPort(), { code: "COMPACTION_MODEL_DISPOSED" });
  assert.throws(() => cells[1].bind({ modelPort: port() }), /already bound/);
});

test("native CLI child receives its own cell and Context through the approved factory parameter", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-child-binding-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent:\n  model: p/m\nmodel:\n  providers:\n    p:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        m:\n          capabilities:\n            supportsToolUse: true\n`);
  let parent!: { config: AgentRuntimeConfig; dependencies: AgentRuntimeDependencies };
  const local = createLocalGateway({
    projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testAgentLoopFactory: input => {
      parent = input;
      return {
        snapshotFileState: () => ({}),
        async *run(input) {
          const result = {
            type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
            finalMessage: { role: "assistant" as const, content: [{ type: "text" as const, text: "ok" }] },
            stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
            startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
          };
          yield { type: "turn_completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
          return { result, messages: input.turn.messages };
        },
      };
    },
  });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  for await (const event of local.gateway.submitTurn({ sessionKey: "s", projectKey: root, channelKey: "test", runId: "parent", message: "hello" })) {
    assert.notEqual(event.type, "error", JSON.stringify(event));
  }
  assert.ok(parent);
  const children = ["child-one", "child-two"].map(subagentId => createSubagentRuntimeComposition({
    subagentId, parentSessionId: "s", parentConfig: parent.config, parentDependencies: parent.dependencies,
    definition: SUBAGENT_DEFINITIONS["general-purpose"],
  }));
  try {
    const cells = children.map(child => child.dependencies.compactionModelBinding);
    assert.ok(cells[0]); assert.ok(cells[1]);
    assert.notEqual(cells[0], cells[1]);
    assert.notEqual(cells[0], parent.dependencies.compactionModelBinding);
    for (const child of children) assert.notEqual(child.dependencies.context, parent.dependencies.context);
    const child = children[0];
    const transcript = new InMemoryTranscriptWriter();
    const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "child-one", turnId: "child-turn" });
    const observation = new RuntimeObservation({ sessionId: "child-one", turnId: "child-turn", runId: "child-run", operationId: "child-op" }, sink);
    let sent = 0;
    const router: AgentRouterRuntime = {
      async *stream() { assert.fail("legacy child Router bypass"); },
      async decide() { return { provider: "p", model: "m", scenarioType: "explicit", isSubagent: true,
        orchestrating: false, resolvedFrom: "explicit", mutations: {} }; },
      async *execute(_decision, _request, context) {
        sent++;
        assert.equal(context.sessionId, "child-one"); assert.equal(context.turnId, "child-turn");
        assert.equal(context.runId, "child-run");
        context.onAttemptAccounting?.({ attemptId: `${context.logicalCallId}:attempt`, provider: "p", model: "m",
          status: "completed", usage: { inputTokens: 12, outputTokens: 3 }, usageSource: "provider",
          costUsd: 0.01, costSource: "provider_reported" });
        context.onAccountingCoverage?.("attempts");
        yield { type: "text_delta", text: "child summary" };
        yield { type: "message_end", finishReason: "stop" };
      },
    };
    const resources = new AgentSessionRuntimeBundle({ sessionId: "child-one", config: child.config,
      transcript, dependencies: { ...child.dependencies, router } }).compose();
    try {
      const context = child.dependencies.context as DefaultContextRuntime;
      const result = await observation.run(() => context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, {
        sessionId: "child-one", turnId: "child-turn", runId: "child-run", operationId: "child-op",
      }));
      assert.ok(result.summaryMessage, result.error);
      assert.equal(sent, 1);
      assert.equal(transcript.entries.some(entry => entry.type === "model_request" || entry.type === "model_stream_event"), false);
      const rows = (await readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
      const completions = rows.filter(row => row.record?.name === "model.auxiliary.completed");
      assert.equal(completions.length, 1);
      assert.equal(completions[0].record.correlation.sessionId, "child-one");
      assert.equal(completions[0].record.correlation.operationId, "child-op");
      assert.equal(completions[0].record.data.accounting.invocationId, completions[0].record.correlation.modelInvocationId);
    } finally { await resources.dispose(); }
    assert.throws(() => cells[0]!.resolveModelPort(), { code: "COMPACTION_MODEL_DISPOSED" });
    assert.throws(() => cells[1]!.resolveModelPort(), { code: "COMPACTION_MODEL_NOT_BOUND" });
    assert.doesNotThrow(() => parent.dependencies.compactionModelBinding!.resolveModelPort());
  } finally {
    await Promise.all(children.map(child => child.dispose()));
  }
});
