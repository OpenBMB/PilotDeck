import assert from "node:assert/strict";
import test from "node:test";
import {
  createSessionMemoryModelBinding,
  createSessionMemoryModelCall,
} from "../../../src/agent/session/SessionMemoryModelBinding.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import type { ModelInvocationAccounting } from "../../../src/model/protocol/accounting.js";
import { EdgeClawMemoryProvider } from "../../../src/context/memory/EdgeClawMemoryProvider.js";
import { AgentSessionRuntimeBundle } from "../../../src/agent/session/AgentSessionRuntimeBundle.js";
import { createSubagentRuntimeComposition } from "../../../src/agent/sub/SubagentRuntimeComposition.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { SUBAGENT_DEFINITIONS } from "../../../src/agent/sub/builtinSubagentTypes.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { CanonicalModelEvent } from "../../../src/model/index.js";
import { createAgentSessionWithStorage } from "../../../src/agent/session/createAgentSession.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { NullContextRuntime } from "../../../src/context/NullContextRuntime.js";

function context() {
  return {
    sessionId: "session-memory",
    turnId: "turn-memory",
    runId: "run-memory",
    operationId: "operation-memory",
    invocationId: "invocation-memory",
  };
}

function accounting(invocationId: string): ModelInvocationAccounting {
  return {
    invocationId,
    attempts: [{
      attemptId: `${invocationId}:attempt`,
      provider: "provider",
      model: "model",
      status: "completed",
      usageSource: "provider",
      costSource: "provider_reported",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      costUsd: 0,
    }],
    coverage: "single_attempt_estimate",
    knownCostUsd: 0,
    completeness: { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 },
  };
}

test("memory binding uses prepare, drains stream, settles and consumes accounting", async () => {
  const calls: string[] = [];
  let returnCalled = false;
  let emitted = false;
  const port: ModelInvokerPort = {
    async prepare(input) {
      calls.push(`prepare:${input.context.invocationId}`);
      return { request: input.request, provider: input.request.provider, model: input.request.model };
    },
    stream(): AsyncIterableIterator<CanonicalModelEvent> {
      return {
        next: async () => {
          calls.push("next");
          if (emitted) return { done: true as const, value: undefined };
          emitted = true;
          return { done: false as const, value: { type: "text_delta" as const, text: "answer" } };
        },
        return: async () => {
          returnCalled = true;
          calls.push("return");
          return { done: true as const, value: undefined };
        },
        [Symbol.asyncIterator]() { return this; },
      };
    },
    async settleInvocation({ context: execution }) {
      calls.push(`settle:${execution.invocationId}`);
      return accounting(execution.invocationId!);
    },
  };
  let consumed: ModelInvocationAccounting | undefined;
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: port, consumeAccounting: async value => { consumed = value; calls.push("consume"); } });
  const result = await createSessionMemoryModelCall(binding)({
    provider: "provider",
    model: "model",
    systemPrompt: "system",
    userPrompt: "question",
    execution: context(),
  });
  assert.equal(result, "answer");
  assert.equal(returnCalled, false);
  assert.match(calls[0]!, /^prepare:run-memory:memory:/);
  assert.equal(calls[1], "next");
  assert.match(calls.at(-2)!, /^settle:run-memory:memory:/);
  assert.equal(calls.at(-1), "consume");
  assert.equal(consumed?.invocationId, calls.find(call => call.startsWith("settle:"))?.slice("settle:".length));
});

test("memory binding rejects before prepare when settlement or consumer is missing", async () => {
  let prepares = 0;
  const port = {
    async prepare(input: Parameters<NonNullable<ModelInvokerPort["prepare"]>>[0]) {
      prepares += 1;
      return { request: input.request, provider: input.request.provider, model: input.request.model };
    },
    stream: () => (async function* () { yield { type: "text_delta" as const, text: "never" }; })(),
  } as ModelInvokerPort;
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: port });
  await assert.rejects(createSessionMemoryModelCall(binding)(callInput()), { code: "MEMORY_ACCOUNTING_CONSUMER_REQUIRED" });
  assert.equal(prepares, 0);
});

function callInput(): Parameters<ReturnType<typeof createSessionMemoryModelCall>>[0] {
  return { provider: "provider", model: "model", systemPrompt: "system", userPrompt: "question", execution: context() };
}

function plainPort(): ModelInvokerPort {
  return {
    async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
    async *stream() { yield { type: "text_delta", text: "answer" }; },
    async settleInvocation({ context }) { return accounting(context.invocationId!); },
    consumeAccounting() {},
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(yes => { resolve = yes; });
  return { promise, resolve };
}

test("memory call requires all original identity fields and capabilities before prepare", async () => {
  let prepares = 0;
  const port = plainPort();
  const prepare = port.prepare;
  port.prepare = async input => { prepares++; return prepare(input); };
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: port, consumeAccounting: port.consumeAccounting });
  for (const key of ["sessionId", "turnId", "runId", "operationId"] as const) {
    await assert.rejects(createSessionMemoryModelCall(binding)({ ...callInput(), execution: { ...context(), [key]: " " } }),
      { code: "MEMORY_EXECUTION_CONTEXT_REQUIRED" });
  }
  for (const missing of ["settle", "consumer"] as const) {
    const unavailable = createSessionMemoryModelBinding();
    unavailable.bind({ modelPort: { ...port, ...(missing === "settle" ? { settleInvocation: undefined } : {}) },
      consumeAccounting: missing === "consumer" ? undefined : port.consumeAccounting });
    await assert.rejects(createSessionMemoryModelCall(unavailable)(callInput()), { code: "MEMORY_ACCOUNTING_CONSUMER_REQUIRED" });
    await unavailable.dispose();
  }
  assert.equal(prepares, 0);
  await binding.dispose();
});

test("memory cell is single assignment, preserves its plain port and rejects after idempotent disposal", async () => {
  const binding = createSessionMemoryModelBinding();
  assert.throws(() => binding.resolveModelPort(), { code: "MEMORY_MODEL_NOT_BOUND" });
  const port = plainPort();
  binding.bind({ modelPort: port, consumeAccounting: port.consumeAccounting });
  assert.equal(binding.resolveModelPort(), port);
  assert.throws(() => binding.bind({ modelPort: port }), /already bound/);
  const closing = binding.dispose();
  assert.equal(binding.dispose(), closing);
  await closing;
  assert.throws(() => binding.resolveModelPort(), { code: "MEMORY_MODEL_DISPOSED" });
  assert.throws(() => binding.bind({ modelPort: port }), { code: "MEMORY_MODEL_DISPOSED" });
  await assert.rejects(createSessionMemoryModelCall(binding)(callInput()), { code: "MEMORY_MODEL_DISPOSED" });
});

for (const phase of ["stream", "drain", "settle", "consumer", "all", "falsy"] as const) {
  test(`memory call preserves original ${phase} errors and drains before settlement/consumer`, async () => {
    const streamError = phase === "falsy" ? undefined : new Error("stream private error");
    const drainError = new Error("drain private error");
    const settleError = new Error("settle private error");
    const consumerError = new Error("consumer private error");
    const calls: string[] = [];
    let streamed = false;
    const port: ModelInvokerPort = {
      ...plainPort(),
      stream(): AsyncIterableIterator<CanonicalModelEvent> { return {
        async next() {
          calls.push("next");
          if (phase === "stream" || phase === "all" || phase === "falsy") throw streamError;
          if (phase === "drain") return { done: false as const, value: { type: "error" as const, error: streamError! } as never };
          if (!streamed) { streamed = true; return { done: false as const, value: { type: "text_delta" as const, text: "ok" } }; }
          return { done: true as const, value: undefined };
        },
        async return() {
          calls.push("return");
          if (phase === "all" || phase === "drain") throw drainError;
          return { done: true as const, value: undefined };
        },
        [Symbol.asyncIterator]() { return this; },
      }; },
      async settleInvocation({ context }) {
        calls.push("settle");
        if (phase === "settle" || phase === "all") throw settleError;
        return accounting(context.invocationId!);
      },
    };
    const binding = createSessionMemoryModelBinding();
    binding.bind({ modelPort: port, consumeAccounting() {
      calls.push("consumer");
      if (phase === "consumer") throw consumerError;
    } });
    const error = await createSessionMemoryModelCall(binding)(callInput()).then(() => assert.fail("must reject"), error => error);
    if (phase === "all") assert.deepEqual(error.errors, [streamError, drainError, settleError]);
    else if (phase === "drain") assert.deepEqual(error.errors, [streamError, drainError]);
    else assert.equal(error, phase === "settle" ? settleError : phase === "consumer" ? consumerError : streamError);
    assert.ok(calls.indexOf("settle") > calls.lastIndexOf("next"));
    if (calls.includes("return")) assert.ok(calls.indexOf("settle") > calls.indexOf("return"));
    assert.equal(calls.includes("consumer"), phase !== "settle" && phase !== "all");
    await binding.dispose();
  });
}

const config: AgentRuntimeConfig = { provider: "provider", model: "model", cwd: process.cwd(),
  permissionMode: "default", permissionContext: { mode: "default", cwd: process.cwd(),
    additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } },
};

test("main/child compositions own distinct memory cells and bind each to their selected plain port", async () => {
  const main = new AgentSessionRuntimeBundle({ sessionId: "main", config,
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, ports: { model: plainPort() } },
  }).compose();
  let childCell: unknown;
  const compositions = ["child-1", "child-2"].map(subagentId => createSubagentRuntimeComposition({
    definition: SUBAGENT_DEFINITIONS["general-purpose"]!, subagentId, parentSessionId: "main", parentConfig: config,
    parentDependencies: { ...main.dependencies, subagentComposition: { createContext(_definition, options) {
      childCell = options?.memoryModelBinding;
      return new NullContextRuntime();
    } } },
  }));
  const children = compositions.map((child, i) => new AgentSessionRuntimeBundle({
    sessionId: `child-${i}`, config: child.config, dependencies: child.dependencies,
  }).compose());
  try {
    assert.equal(childCell, children[1]!.memoryModelBinding);
    const cells = [main, ...children].map(resources => resources.memoryModelBinding);
    assert.equal(new Set(cells).size, 3);
    for (const resources of [main, ...children]) {
      assert.equal(resources.memoryModelBinding.resolveModelPort(), resources.internalSessionPorts.model);
      assert.notEqual(resources.memoryModelBinding.resolveModelPort(), resources.dependencies.ports!.model);
      assert.notEqual(resources.memoryModelBinding, resources.compactionModelBinding);
    }
    await children[0]!.dispose();
    assert.throws(() => cells[1]!.resolveModelPort(), { code: "MEMORY_MODEL_DISPOSED" });
    assert.equal(main.memoryModelBinding.resolveModelPort(), main.internalSessionPorts.model);
    assert.equal(children[1]!.memoryModelBinding.resolveModelPort(), children[1]!.internalSessionPorts.model);
  } finally {
    await Promise.all(children.map(child => child.dispose()));
    await Promise.all(compositions.map(child => child.dispose()));
    await main.dispose();
  }
});

test("legacy selected model session constructs while native memory fails closed", async () => {
  let sends = 0;
  const resources = new AgentSessionRuntimeBundle({ sessionId: "legacy", config,
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, ports: { model: {
      ...plainPort(), settleInvocation: undefined, consumeAccounting: undefined,
      async prepare() { sends++; throw new Error("must not send"); },
    } } },
  }).compose();
  try {
    await assert.rejects(createSessionMemoryModelCall(resources.memoryModelBinding)(callInput()), { code: "MEMORY_ACCOUNTING_CONSUMER_REQUIRED" });
    assert.equal(sends, 0);
  } finally { await resources.dispose(); }
});

test("native memory uses the selected Router owner, one durable settlement and the real local consumer", async () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation(context(), { emit() {}, deliver(record) { records.push(record); } });
  const writer = new InMemoryTranscriptWriter();
  let sends = 0;
  const resources = new AgentSessionRuntimeBundle({ sessionId: context().sessionId, config, transcript: writer,
    dependencies: { tools: { registry: new ToolRegistry() }, router: {
      // Memory has an explicit provider/model; Router policy must not pick another one.
      async decide() { throw new Error("must use explicit model"); },
      async *stream() { throw new Error("must use prepared execute"); },
      async *execute(decision) {
        sends++;
        assert.equal(decision.provider, "provider");
        assert.equal(decision.model, "model");
        yield { type: "text_delta", text: "native memory" };
        yield { type: "usage", usage: { inputTokens: 1, outputTokens: 2, nativeCost: 0.25 } };
        yield { type: "message_end", finishReason: "stop" };
      },
    } as import("../../../src/agent/runtime/AgentRuntimeDependencies.js").AgentRouterRuntime },
  }).compose();
  try {
    assert.equal(await observation.run(() => createSessionMemoryModelCall(resources.memoryModelBinding)(callInput())), "native memory");
    assert.equal(sends, 1);
    const facts = writer.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(facts.length, 1);
    const fact = facts[0]!;
    assert.equal(fact.sessionId, context().sessionId);
    assert.equal(fact.turnId, context().turnId);
    assert.equal(fact.runId, context().runId);
    assert.equal(fact.operationId, context().operationId);
    assert.equal(fact.accounting.invocationId, fact.invocationId);
    assert.equal(records.length, 1);
    assert.equal(records[0]!.name, "model.auxiliary.completed");
    assert.deepEqual(records[0]!.data.accounting, fact.accounting);
    assert.deepEqual(await writer.queryInvocationAccounting({ sessionId: fact.sessionId, turnId: fact.turnId,
      runId: fact.runId, operationId: fact.operationId, invocationId: fact.invocationId }), { state: "settled", accounting: fact.accounting });
    assert.equal(writer.entries.some(entry => entry.type === "model_stream_event" || entry.type === "model_request"), false);
  } finally { await resources.dispose(); }
});

test("memory preparation rejects cancelled or expired execution before any send", async () => {
  let sends = 0;
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: { ...plainPort(), async prepare() { sends++; throw new Error("must not send"); } }, consumeAccounting() {} });
  const original = new Error("original cancellation");
  const controller = new AbortController();
  controller.abort(original);
  await assert.rejects(createSessionMemoryModelCall(binding)({ ...callInput(), signal: controller.signal }), error => error === original);
  await assert.rejects(createSessionMemoryModelCall(binding)({ ...callInput(), execution: { ...context(), operationDeadline: "2000-01-01T00:00:00Z" } }));
  assert.equal(sends, 0);
  await binding.dispose();
});

test("memory preparation failure preserves the original error and never starts stream or settlement", async () => {
  const original = new Error("original prepare failure");
  const binding = createSessionMemoryModelBinding();
  binding.bind({ modelPort: { ...plainPort(), async prepare() { throw original; },
    stream() { assert.fail("stream must not start"); }, async settleInvocation() { assert.fail("must not settle unprepared call"); } },
    consumeAccounting() { assert.fail("must not consume unprepared call"); } });
  await assert.rejects(createSessionMemoryModelCall(binding)(callInput()), error => error === original);
  await binding.dispose();
});

test("memory call refuses absent or mismatched accounting without invoking consumer", async () => {
  for (const settlement of [undefined, accounting("other-invocation")]) {
    const binding = createSessionMemoryModelBinding();
    let consumes = 0;
    binding.bind({ modelPort: { ...plainPort(), async settleInvocation() { return settlement; } }, consumeAccounting() { consumes++; } });
    await assert.rejects(createSessionMemoryModelCall(binding)(callInput()), { code: "MEMORY_ACCOUNTING_CONSUMER_REQUIRED" });
    assert.equal(consumes, 0);
    await binding.dispose();
  }
});

test("child factory and session publication rollback retire only their acquired memory cells", async () => {
  const parentCell = createSessionMemoryModelBinding();
  const port = plainPort();
  parentCell.bind({ modelPort: port, consumeAccounting: port.consumeAccounting });
  let childCell: ReturnType<typeof createSessionMemoryModelBinding> | undefined;
  const original = new Error("original context factory error");
  assert.throws(() => createSubagentRuntimeComposition({
    definition: SUBAGENT_DEFINITIONS["general-purpose"]!, subagentId: "failed", parentSessionId: "main", parentConfig: config,
    parentDependencies: { router: {} as never, tools: { registry: new ToolRegistry(), scheduler: {} as never },
      memoryModelBinding: parentCell, subagentComposition: { createContext(_definition, options) {
        childCell = options?.memoryModelBinding;
        throw original;
      } } },
  }), error => error === original);
  assert.throws(() => childCell!.resolveModelPort(), { code: "MEMORY_MODEL_DISPOSED" });
  assert.equal(parentCell.resolveModelPort(), port);
  const failedCell = createSessionMemoryModelBinding();
  let rollback: Promise<void> | undefined;
  const bundle = new AgentSessionRuntimeBundle({ sessionId: "failed-bind", config,
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, memoryModelBinding: failedCell,
      ports: { model: plainPort() } },
  });
  // A supplied already-bound cell rejects this session's second bind; rollback
  // still retires the acquired cell, without touching the independent parent.
  failedCell.bind({ modelPort: port, consumeAccounting: port.consumeAccounting });
  assert.throws(() => bundle.compose(pending => { rollback = pending; }), /already bound/);
  await rollback;
  assert.throws(() => failedCell.resolveModelPort(), { code: "MEMORY_MODEL_DISPOSED" });
  assert.equal(parentCell.resolveModelPort(), port);
  await parentCell.dispose();
});

test("Handle disposal waits for admitted memory drain, settlement and consumer before writer/Context release", async () => {
  const entered = deferred(), drain = deferred(), consume = deferred();
  const calls: string[] = [];
  let cancelled = false;
  const port = plainPort();
  let returning = false;
  port.stream = ({ context }): AsyncIterableIterator<CanonicalModelEvent> => ({
    async next() {
      if (returning) { calls.push("drained"); return { done: true as const, value: undefined }; }
      entered.resolve();
      await new Promise<void>(resolve => context.abortSignal!.addEventListener("abort", () => { cancelled = true; resolve(); }, { once: true }));
      context.abortSignal!.throwIfAborted();
      return { done: true as const, value: undefined };
    },
    async return() { calls.push("drain"); await drain.promise; returning = true;
      return { done: false as const, value: { type: "text_delta" as const, text: "cleanup event" } }; },
    [Symbol.asyncIterator]() { return this; },
  });
  port.settleInvocation = async ({ context }) => { calls.push("settle"); return accounting(context.invocationId!); };
  port.consumeAccounting = async () => { calls.push("consumer"); await consume.promise; calls.push("consumed"); };
  const binding = createSessionMemoryModelBinding();
  const transcript = Object.assign(new InMemoryTranscriptWriter(), { close: async () => { calls.push("writer"); } });
  const { handle } = createAgentSessionWithStorage({ sessionId: "draining", config, transcript,
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, ports: { model: port },
      memoryModelBinding: binding, context: { dispose() { calls.push("context"); } } as never, ownedContext: true },
    __agentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run() { throw new Error("not invoked"); } }),
  });
  const call = createSessionMemoryModelCall(binding)(callInput()).then(() => undefined, error => error);
  await entered.promise;
  let settled = false;
  const closing = handle.dispose().then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(cancelled, true);
    assert.deepEqual(calls, ["drain"]);
    assert.equal(settled, false);
    drain.resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ["drain", "drained", "settle", "consumer"]);
    assert.equal(settled, false);
    consume.resolve();
    const callError = await call;
    const closeError = await closing;
    assert.ok(closeError instanceof AggregateError);
    const contains = (error: unknown): boolean => error === callError || (error instanceof AggregateError && error.errors.some(contains));
    assert.ok(contains(closeError));
    assert.deepEqual(calls, ["drain", "drained", "settle", "consumer", "consumed", "writer", "context"]);
    assert.throws(() => binding.resolveModelPort(), { code: "MEMORY_MODEL_DISPOSED" });
  } finally { drain.resolve(); consume.resolve(); await call; await closing; }
});

test("required native memory adapter reports unavailable without entering the service", async () => {
  let serviceCalls = 0;
  const provider = new EdgeClawMemoryProvider({
    service: {
      retrieveContext: async () => {
        serviceCalls += 1;
        return { systemContext: "should not be reached" };
      },
      captureTurn: () => ({ captured: true, normalizedMessages: [], sessionKey: "session-memory" }),
    },
  });
  const result = await provider.retrieve({
    query: "recall durable context",
    sessionId: "session-memory",
    projectRoot: "/tmp/project",
    recentMessages: [],
    modelCallRequired: true,
  });
  assert.equal(serviceCalls, 0);
  assert.equal(result.systemContext, undefined);
  assert.equal(result.diagnostics[0]?.code, "memory_model_unavailable");
});

