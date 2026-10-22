import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import test from "node:test";
import { complete, streamModel } from "../../src/model/streaming/streamModel.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";
import type { ModelProtocol } from "../../src/model/protocol/canonical.js";
import { TokenAccountingRuntime } from "../../src/context/budget/TokenAccountingRuntime.js";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { InvocationLogRecord } from "../../src/storage/invocationStorage.js";
import { ContextStore } from "../../src/agent/runtime/context/ContextStore.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createNativeRouterUsageObserver } from "../../src/router/usage/RouterUsageObserver.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { createModelRuntime } from "../../src/model/index.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { RouterProviderHealthInput } from "../../src/router/index.js";
import { writeFile } from "node:fs/promises";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createNativeRouterSessionCustomRouterPort, type RouterSessionStateProvider } from "../../src/router/index.js";
import { SessionContextRuntimeBundle } from "../../src/cli/SessionContextRuntimeBundle.js";
import { createSessionCompactionModelBinding } from "../../src/agent/session/SessionCompactionModelBinding.js";
import { AgentSessionRuntimeBundle } from "../../src/agent/session/AgentSessionRuntimeBundle.js";
import { createNodeInstructionStoragePort } from "../../src/context/index.js";
import { NullLifecycleRuntime } from "../../src/lifecycle/index.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { bindNativeSessionTitleProvider, createNativeSessionTitleProvider } from "../../src/session/title/SessionTitleGenerator.js";

test("actual native title and compaction summary retain original durable accounting through cold reopen", async t => {
  const root = await mkdtemp(join(tmpdir(), "C-summary-title-"));
  let posts = 0;
  const server = await local((req, res) => {
    let body = ""; req.setEncoding("utf8"); req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      posts++;
      const input = JSON.parse(body);
      const text = posts === 1 ? '{"title":"Native accounting"}' : "Native durable summary";
      const usage = { prompt_tokens: 5, completion_tokens: 2 };
      if (input.stream) {
        res.setHeader("content-type", "text/event-stream");
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }], usage })}\n\ndata: [DONE]\n\n`);
      } else { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: text }, finish_reason: "stop" }], usage })); }
    });
  });
  t.after(async () => { await server.close(); await rm(root, { recursive: true, force: true }); });
  const config = configuration("openai", server.url);
  const model = createModelRuntime(config);
  const router = createRouterRuntime({ enabled: false, stats: { enabled: true, filePath: join(root, "stats.json") } }, { modelRuntime: model });
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
  await storage.restore();
  const binding = createSessionCompactionModelBinding();
  const context = new SessionContextRuntimeBundle({ sessionKey: "s", projectRoot: root, pilotHome: root, toolResultsDir: join(root, "results"),
    extension: { listCommands: () => [], listSkills: () => [], listMcpInstructions: () => [], listPromptContributions: () => [] },
    instructionStorage: createNodeInstructionStoragePort(),
    toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
    model, compactionModelBinding: binding, tokenAccounting: new TokenAccountingRuntime({ modelConfig: config }),
    lifecycle: new NullLifecycleRuntime(), modelProvider: "p", modelName: "m", maxContextTokens: 8192, now: () => new Date(),
  }).compose().context;
  const resources = new AgentSessionRuntimeBundle({ sessionId: "s", storage,
    config: { provider: "p", model: "m", cwd: root, projectRoot: root, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    dependencies: { router, tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) },
      context, ownedContext: true, compactionModelBinding: binding },
  }).compose();
  const execution = { sessionId: "s", turnId: "t", runId: "r", operationId: "original-operation" };
  let expected: Awaited<ReturnType<typeof storage.persistence.load>>["entries"] = [];
  try {
    const title = bindNativeSessionTitleProvider(createNativeSessionTitleProvider({ agentModel: { id: "p/m", provider: "p", model: "m" }, modelRuntime: model }), resources.internalSessionPorts.model);
    assert.equal(await title.generate({ text: "Verify native title accounting", sessionId: "s", turnId: "t", signal: new AbortController().signal, execution }), "Native accounting");
    const messages = Array.from({ length: 7 }, (_, index) => ({ role: index % 2 ? "assistant" as const : "user" as const,
      content: [{ type: "text" as const, text: `history-${index} `.repeat(100) }] }));
    const delivered: string[] = [];
    const observation = new RuntimeObservation(execution, { emit() {}, deliver(record) { delivered.push(record.name); } });
    const summary = await observation.run(() => context.compactionEngine!.run({ messages, trigger: "manual", keepTailRatio: 0 }, execution));
    assert.ok(summary.summaryMessage, summary.error);
    assert.ok(JSON.stringify(summary.summaryMessage).includes("Native durable summary"));
    expected = (await storage.persistence.load()).entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(posts, 2); assert.equal(expected.length, 2);
    assert.equal(new Set(expected.map(entry => entry.type === "model_invocation_settled" ? entry.invocationId : "")).size, 2);
    for (const entry of expected) {
      assert.ok(entry.type === "model_invocation_settled");
      assert.equal(entry.operationId, execution.operationId); assert.equal(entry.accounting.attempts.length, 1);
      assert.equal(entry.accounting.attempts[0]!.status, "completed");
    }
    assert.equal(router.stats.snapshot().totalRequests, 2);
    assert.deepEqual(delivered, ["model.auxiliary.completed"]);
  } finally { await resources.dispose(); await router.shutdown(); }
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
  try {
    await cold.restore();
    for (const entry of expected) if (entry.type === "model_invocation_settled") {
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!({ ...execution, invocationId: entry.invocationId }), { state: "settled", accounting: entry.accounting });
    }
    assert.equal(posts, 2);
  } finally { await cold.dispose(); }
});

for (const mode of ["rollback", "router-cleanup-failure", "world-cleanup-failure", "sandbox-selection"] as const) {
  test(`actual native world model composition ${mode} retains cleanup ownership`, async () => {
    const root = await mkdtemp(join(tmpdir(), "C-native-world-"));
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent:
  model: p/m
  sandboxMode: workspace-write
extension:
  builtinPluginsEnabled:
    funasr: false
model:
  providers:
    p:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models: { m: {} }
`);
    const releases: number[] = [], selected: string[] = [];
    let created = 0, modelReleased = 0;
    const failure = new Error(`original-${mode}`);
    const custom = createNativeRouterSessionCustomRouterPort();
    const local = createLocalGateway({ projectRoot: root, pilotHome: root,
      modelInvocationProviderFactory: () => [{ providerId: "p",
        async *stream() { yield { type: "message_end", finishReason: "stop" }; },
        async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
        getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
        getProviderProtocol: () => "openai", getProviderBaseUrl: () => "http://127.0.0.1:1",
        dispose() { modelReleased++; },
      }],
      routerSessionCustomRouterFactory: () => mode === "router-cleanup-failure" ? { ...custom,
        dispose() { custom.dispose(); throw failure; } } : custom,
      executionWorldBundleFactory: ({ sandboxMode }) => {
        const id = ++created;
        selected.push(sandboxMode);
        const native = createNodeExecutionWorldBundle({ projectRoot: root, sandboxMode,
          backgroundTaskStateDir: join(root, `tasks-${id}`) });
        return { ...native, async dispose() {
          await native.dispose(); releases.push(id);
          if (mode === "world-cleanup-failure") throw failure;
        } };
      },
    });
    const state = (local.registry as unknown as { sharedSessionState: RouterSessionStateProvider }).sharedSessionState;
    try {
      if (mode === "rollback") {
        local.registry.updateSubsystems({ extraTools: [{ name: "read_file" } as never] });
        assert.throws(() => local.registry.resolve(root), /already registered/);
        for (let attempt = 0; !releases.includes(2) && attempt < 100; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 5));
        }
        assert.equal(releases.filter(id => id === 2).length, 1);
      } else if (mode === "router-cleanup-failure" || mode === "world-cleanup-failure") {
        state.set({ sessionId: "cleanup-state", isSubagent: false, stickyProvider: "p", stickyModel: "m",
          orchestrating: false, updatedAt: 0 });
        await assert.rejects(local.registry.disposeProjectRuntimes(), error => error === failure);
        assert.equal(state.get("cleanup-state", false), undefined);
        assert.deepEqual(releases, [1]);
        assert.equal(modelReleased, 1);
      } else assert.deepEqual(selected, ["workspace-write"]);
    } finally {
      try {
        if (mode === "router-cleanup-failure" || mode === "world-cleanup-failure") {
          await assert.rejects(async () => { await local.dispose(); }, error => error === failure);
        } else await local.dispose();
      } finally { await rm(root, { recursive: true, force: true }); }
    }
    assert.equal(releases.filter(id => id === 1).length, 1);
  });
}

test("actual Gateway Router health skips only an intermediate fallback and releases each project generation", async () => {
  const root = await mkdtemp(join(tmpdir(), "C-router-health-"));
  const calls: string[] = [], failures: RouterProviderHealthInput[] = [], successes: RouterProviderHealthInput[] = [];
  const checks: RouterProviderHealthInput[] = [], disposed: number[] = [];
  let generation = 0;
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent:
  model: p/m
extension:
  builtinPluginsEnabled:
    funasr: false
model:
  providers:
    p:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        m: {}
        middle: {}
        final: {}
router:
  enabled: true
  tokenSaver:
    enabled: false
  fallback:
    default: [p/middle, p/final]
    maxFallbacks: 2
  transientRetry:
    enabled: false
  zeroUsageRetry:
    enabled: false
`);
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    modelInvocationProviderFactory: () => [{ providerId: "p", async *stream(input) {
      calls.push(input.model);
      if (input.model === "m") {
        yield { type: "error", error: { provider: "p", protocol: "openai", code: "auth_error", status: 401,
          message: "explicit rejection", retryable: false } };
      } else { yield { type: "text_delta", text: "health-final" }; yield { type: "message_end", finishReason: "stop" }; }
    }, async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => "http://127.0.0.1:1" }],
    routerProviderHealthFactory: () => { const current = ++generation; return {
      shouldSkip(input) { checks.push(input); return true; },
      recordFailure(input) { failures.push(input); }, recordSuccess(input) { successes.push(input); },
      dispose() { disposed.push(current); },
    }; },
  });
  try {
    const original = structuredClone(request);
    for (let index = 0; index < 2; index++) {
      const runtime = local.registry.resolve(root);
      const events = [];
      for await (const event of runtime.router.execute({ provider: "p", model: "m", scenarioType: "default",
        isSubagent: false, orchestrating: false, resolvedFrom: "scenario", mutations: {} }, request,
      { sessionId: `health-${index}`, turnId: `turn-${index}`, projectPath: root })) events.push(event);
      assert.ok(events.some(event => event.type === "text_delta" && event.text === "health-final"));
      if (index === 0) local.registry.invalidate(root);
    }
    assert.deepEqual(calls, ["m", "final", "m", "final"]);
    assert.deepEqual(checks.map(input => input.sessionId), ["health-0", "health-0", "health-1", "health-1"]);
    assert.deepEqual(failures.map(input => input.sessionId), ["health-0", "health-1"]);
    assert.deepEqual(successes.map(input => input.sessionId), ["health-0", "health-1"]);
    assert.ok([...checks, ...failures, ...successes].every(input => input.providerId === "p" && input.providerGeneration));
    assert.deepEqual(request, original);
  } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
  assert.deepEqual(disposed.sort(), [1, 2]);
});

async function local(handler: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(handler);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return { url: `http://127.0.0.1:${address.port}/v1`, async close() {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  } };
}

const responses = {
  openai: { choices: [{ message: { role: "assistant", content: "local-answer" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2 } },
  anthropic: { type: "message", role: "assistant", content: [{ type: "text", text: "local-answer" }], stop_reason: "end_turn", usage: { input_tokens: 5, output_tokens: 2 } },
  "openai-responses": { object: "response", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "local-answer" }] }], usage: { input_tokens: 5, output_tokens: 2 } },
  google: { candidates: [{ content: { role: "model", parts: [{ text: "local-answer" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2, totalTokenCount: 7 } },
};
function configuration(protocol: ModelProtocol, url: string) {
  return parseModelConfig({ providers: { p: { protocol, url, apiKey: "local-fixture",
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { m: {} } } } });
}
const request = { provider: "p", model: "m", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "original-input" }] }] };

for (const protocol of ["openai", "anthropic", "openai-responses", "google"] as const) {
  test(`actual ${protocol} adapter and SDK use one local HTTP POST with original input`, async () => {
    const received: { method?: string; path?: string; body: unknown }[] = [];
    const server = await local((req, res) => {
      let text = "";
      req.setEncoding("utf8"); req.on("data", chunk => { text += chunk; });
      req.on("end", () => {
        received.push({ method: req.method, path: req.url, body: JSON.parse(text) });
        res.setHeader("content-type", "application/json"); res.end(JSON.stringify(responses[protocol]));
      });
    });
    try {
      const original = structuredClone(request);
      let accounting: readonly ModelAttemptAccounting[] = [];
      const result = await complete(request, configuration(protocol, server.url), {
        onTransportAccounting: rows => { accounting = rows; },
      });
      assert.equal(received.length, 1); assert.equal(received[0]!.method, "POST");
      assert.ok(JSON.stringify(received[0]!.body).includes("original-input"));
      assert.equal(JSON.stringify(received[0]!.body).includes("local-fixture"), false);
      assert.deepEqual(request, original);
      assert.equal(accounting.length, 1); assert.equal(accounting[0]!.status, "completed");
      assert.equal(accounting[0]!.usage?.inputTokens, 5);
      assert.equal(accounting[0]!.costUsd, undefined); assert.equal(accounting[0]!.costSource, "unknown");
      assert.ok(JSON.stringify(result).includes("local-answer"));
    } finally { await server.close(); }
  });
}

function streamChunks(protocol: ModelProtocol): unknown[] {
  if (protocol === "anthropic") return [
    { type: "message_start", message: { role: "assistant", usage: { input_tokens: 5, output_tokens: 0 } } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "local-stream" } },
    { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { input_tokens: 5, output_tokens: 2 } },
    { type: "message_stop" },
  ];
  if (protocol === "openai-responses") return [
    { type: "response.created", response: { id: "local-response" } },
    { type: "response.output_text.delta", delta: "local-stream" },
    { type: "response.completed", response: { id: "local-response", usage: { input_tokens: 5, output_tokens: 2 } } },
  ];
  if (protocol === "google") return [{ candidates: [{ content: { role: "model", parts: [{ text: "local-stream" }] }, finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2, totalTokenCount: 7 } }];
  return [{ choices: [{ delta: { content: "local-stream" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2 } }];
}

for (const protocol of ["openai", "anthropic", "openai-responses", "google"] as const) {
  test(`actual ${protocol} streaming normal and cancellation release original HTTP body with one attempt each`, async () => {
    let posts = 0, closed = 0;
    const server = await local((req, res) => {
      req.resume(); req.on("end", () => {
        posts++; res.on("close", () => { closed++; }); res.setHeader("content-type", "text/event-stream");
        res.write(streamChunks(protocol).map(row => `data: ${JSON.stringify(row)}\n\n`).join(""));
        if (posts === 1) res.end(protocol === "openai" ? "data: [DONE]\n\n" : "");
      });
    });
    try {
      const config = configuration(protocol, server.url);
      for (const cancel of [false, true]) {
        const controller = new AbortController();
        let facts: readonly ModelAttemptAccounting[] = [], callbacks = 0;
        const events = [];
        for await (const event of streamModel(request, config, { signal: controller.signal,
          onTransportAccounting: rows => { facts = rows; callbacks++; } })) {
          events.push(event);
          if (cancel && event.type === "text_delta") { controller.abort(new Error("local-consumer-cancel")); break; }
        }
        assert.equal(callbacks, 1); assert.equal(facts.length, 1);
        assert.equal(facts[0]!.status, cancel ? "cancelled" : "completed");
        assert.equal(facts[0]!.costSource, "unknown");
        assert.ok(events.some(event => event.type === "text_delta" && event.text === "local-stream"));
        if (!cancel) assert.ok(events.some(event => event.type === "message_end"));
      }
      assert.equal(posts, 2);
      for (let attempt = 0; closed < 2 && attempt < 30; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.equal(closed, 2);
    } finally { await server.close(); }
  });
}

test("native stream POST accepted then disconnected remains one unknown-cost attempt without retry", async () => {
  let posts = 0;
  const server = await local((req, res) => {
    req.resume(); req.on("end", () => { posts++; res.destroy(); });
  });
  try {
    const config = configuration("openai", server.url);
    config.providers.p!.retry = { requestMaxRetries: 2, streamMaxRetries: 2, baseDelayMs: 0, jitter: 0 };
    let facts: readonly ModelAttemptAccounting[] = [], callbacks = 0;
    await assert.rejects(async () => {
      for await (const _ of streamModel(request, config, { onTransportAccounting(rows) { facts = rows; callbacks++; } })) {}
    });
    assert.equal(posts, 1); assert.equal(callbacks, 1); assert.equal(facts.length, 1);
    assert.equal(facts[0]!.status, "failed"); assert.equal(facts[0]!.usageSource, "unknown");
    assert.equal(facts[0]!.costUsd, undefined); assert.equal(facts[0]!.costSource, "unknown");
  } finally { await server.close(); }
});

test("native preabort has zero HTTP dispatch; local budget queries leave input unchanged and never POST", async () => {
  let posts = 0;
  const server = await local((req, res) => { posts++; req.resume(); res.end("{}"); });
  try {
    const config = configuration("anthropic", server.url), controller = new AbortController();
    controller.abort(new Error("already-cancelled"));
    await assert.rejects(complete(request, config, { signal: controller.signal }), /already-cancelled/);
    const runtime = new TokenAccountingRuntime({ modelConfig: config });
    const original = structuredClone(request);
    const snapshots = await Promise.all([1, 2].map(() => runtime.evaluateRequestBudget(request, {
      maxContextTokens: 8192, reservedOutputTokens: 256, useProviderCount: false,
    })));
    assert.deepEqual(snapshots[0], snapshots[1]); assert.deepEqual(request, original);
    assert.equal(snapshots[0]!.source, "local"); assert.equal(snapshots[0]!.exact, false);
    assert.equal(posts, 0);
  } finally { await server.close(); }
});

test("accepted audit staging cancelled before send has one aborted terminal and zero billed attempts", async () => {
  const controller = new AbortController(), staged: InvocationLogRecord[] = [], terminal: InvocationLogRecord[] = [];
  let sends = 0;
  const facts: ModelAttemptAccounting[][] = [];
  await assert.rejects(async () => {
    for await (const _ of streamModel(request, configuration("openai", "http://127.0.0.1:1/v1"), {
      signal: controller.signal,
      fetch: async () => { sends++; throw new Error("must not send"); },
      onTransportAccounting: rows => facts.push([...rows]),
      invocation: { context: { workspaceId: "w", sessionId: "s", turnId: "t", runId: "r", logicalCallId: "call", caller: "agent" },
        sink: { stage(row) { staged.push(row); controller.abort(new Error("cancel-after-stage")); }, async append(row) { terminal.push(row); } } },
    })) {}
  }, /cancel-after-stage/);
  assert.equal(sends, 0); assert.deepEqual(facts, [[]]); assert.equal(staged.length, 1);
  assert.equal(terminal.length, 1); assert.equal(terminal[0]!.outcome, "aborted");
  assert.equal(terminal[0]!.requestLogId, staged[0]!.requestLogId);
});

test("accounting wrapper preserves delegate prepared input and supports a reused immutable prepared snapshot", async () => {
  const shared = Object.freeze({ request: structuredClone(request), provider: "p", model: "m" });
  const port = withInvocationAccounting({ prepare: async () => shared,
    async *stream() { yield { type: "message_end", finishReason: "stop" }; } });
  for (const invocationId of ["one", "two"]) {
    const context = { sessionId: "s", turnId: "t", runId: "r", operationId: "op", invocationId };
    const prepared = await port.prepare({ request, context });
    for await (const _ of port.stream({ prepared, context })) {}
    assert.equal((await port.settleInvocation!({ prepared, context }))!.invocationId, invocationId);
  }
  assert.equal(Object.getOwnPropertySymbols(shared).length, 0);
});

test("original provider-count strategy uses local HTTP and reports exact cache then explicit failure fallback", async () => {
  let posts = 0, fail = false;
  const bodies: unknown[] = [];
  const server = await local((req, res) => {
    let body = ""; req.setEncoding("utf8"); req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      posts++; bodies.push(JSON.parse(body)); assert.match(req.url!, /messages\/count_tokens$/);
      res.setHeader("content-type", "application/json"); res.statusCode = fail ? 503 : 200;
      res.end(JSON.stringify(fail ? { error: "local-counter-down" } : { input_tokens: 17 }));
    });
  });
  try {
    const runtime = new TokenAccountingRuntime({ modelConfig: configuration("anthropic", server.url) });
    const original = structuredClone(request);
    const exact = await runtime.countRequestInput(request);
    assert.equal(exact.tokens, 17); assert.equal(exact.source, "provider"); assert.equal(exact.exact, true);
    assert.deepEqual(await runtime.countRequestInput(request), exact); assert.equal(posts, 1);
    fail = true;
    const changed = { ...request, systemPrompt: "new-counter-key" };
    const fallback = await runtime.countRequestInput(changed);
    assert.equal(posts, 2); assert.equal(fallback.source, "local"); assert.equal(fallback.exact, false);
    assert.match(fallback.estimatorError!, /503/); assert.deepEqual(request, original);
    assert.ok(JSON.stringify(bodies).includes("original-input"));
  } finally { await server.close(); }
});

test("two original Context and model stats producers use one sink and authorized public query without duplicate facts", async () => {
  const scope = { projectId: "/acceptance-project", sessionId: "session", actorId: "reader" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ ...scope, turnId: "turn", operationId: "context-op" }, store);
  const context = new ContextStore(request.messages, observation);
  const stats = new TokenStatsCollector({ enabled: false });
  const observer = createNativeRouterUsageObserver({ stats, entityObservationSink: store, entityObservationScope: scope });
  const query = createEntityQuery({ authorize: async input => {
    if (input.projectId !== scope.projectId || input.sessionId !== scope.sessionId) throw new Error("foreign scope");
    return scope;
  }, resolve: async bound => [store.source(bound)] });
  try {
    observer.observeRequest({ sessionId: scope.sessionId, projectPath: scope.projectId, invocationId: "call", attemptId: "attempt",
      provider: "p", model: "m", scenarioType: "explicit", resolvedFrom: "explicit", status: "failed",
      usage: {}, usageSource: "unknown", costSource: "unknown", startedAt: new Date().toISOString(), endedAt: new Date().toISOString() });
    const snapshot = context.snapshot(), before = stats.snapshot().totalRequests;
    const models = await query({ ...scope, entityType: "model.attempt" });
    const contexts = await query({ ...scope, entityType: "context" });
    assert.equal(models.records.length, 1); assert.equal(contexts.records.length, 1);
    assert.notEqual(models.records[0]!.producerId, contexts.records[0]!.producerId);
    assert.equal(models.durability, "memory"); assert.notEqual(models.completeness, "complete");
    assert.deepEqual(await query({ ...scope, entityType: "model.attempt" }), models);
    assert.equal(stats.snapshot().totalRequests, before); assert.equal(context.snapshot(), snapshot);
    await assert.rejects(query({ ...scope, sessionId: "foreign", entityType: "context" }), /foreign scope/);
    const foreignScope = { ...scope, actorId: "foreign" };
    const foreignQuery = createEntityQuery({ authorize: async () => foreignScope,
      resolve: async bound => [store.source(bound)] });
    await assert.rejects(foreignQuery({ ...scope, entityType: "model.attempt" }), /foreign scope/);
  } finally { await observer.dispose(); await observation.flush(); }
});

for (const phase of ["before-save", "after-save"] as const) {
  test(`native model effect then settlement ${phase} failure keeps original unknown or persisted fact without redispatch`, async () => {
    const root = await mkdtemp(join(tmpdir(), "C-model-settlement-failure-"));
    let posts = 0;
    const server = await local((req, res) => {
      req.resume(); req.on("end", () => { posts++; res.setHeader("content-type", "text/event-stream");
        res.end('data: {"choices":[{"delta":{"content":"effect"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'); });
    });
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    await storage.restore();
    const failure = new Error(`settlement-${phase}`);
    const subscription = phase === "after-save"
      ? storage.events.subscribe(() => { throw failure; }, { failureMode: "propagate" }) : undefined;
    const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, {
      modelRuntime: createModelRuntime(configuration("openai", server.url)),
    });
    const port = createRouterModelInvokerPort(router, { projectPath: root, settlementPort: {
      async record(identity, accounting) {
        if (phase === "before-save") throw failure;
        await recorder.recordModelInvocationSettlement(identity, accounting);
      },
      query: identity => recorder.queryModelInvocationSettlement(identity),
    } });
    const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "invocation" };
    try {
      const prepared = await port.prepare({ request, context });
      await assert.rejects(async () => { for await (const _ of port.stream({ prepared, context })) {} }, error => error === failure);
      assert.equal(posts, 1);
      const accounting = (await port.settleInvocation!({ prepared, context }))!;
      assert.equal(accounting.attempts.length, 1);
      const query = await port.queryInvocationAccounting!(context);
      assert.equal(query.state, phase === "before-save" ? "unknown" : "settled");
      const before = await readFile(storage.transcriptPath, "utf8").catch(error => {
        if (error.code === "ENOENT") return ""; throw error;
      });
      assert.equal(before.split("\n").filter(line => line && JSON.parse(line).type === "model_invocation_settled").length,
        phase === "before-save" ? 0 : 1);
      assert.deepEqual(await port.queryInvocationAccounting!(context), query);
      assert.equal(posts, 1);
      subscription?.dispose();
      await storage.dispose();
      const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
      try {
        await cold.restore();
        assert.deepEqual(await cold.transcript.queryInvocationAccounting!(context), query);
        assert.equal(await readFile(cold.transcriptPath, "utf8").catch(error => {
          if (error.code === "ENOENT") return ""; throw error;
        }), before);
        assert.equal(posts, 1);
      } finally { await cold.dispose(); }
    } finally { subscription?.dispose(); await router.shutdown(); await storage.dispose(); await server.close(); await rm(root, { recursive: true, force: true }); }
  });
}
