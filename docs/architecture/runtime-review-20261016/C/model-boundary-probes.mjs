import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseModelConfig } from '../../../../src/model/config/parseModelConfig.ts';
import { createModelRuntime } from '../../../../src/model/ModelRuntime.ts';
import { ModelInvocationProviderRegistry, createNativeModelInvocationProvider } from '../../../../src/model/providers/ModelInvocationProviderRegistry.ts';
import { createRegistryRouterModelInvocationPort } from '../../../../src/router/provider/RouterModelInvocationPort.ts';
import { createRouterRuntime } from '../../../../src/router/RouterRuntime.ts';
import { createRouterModelInvokerPort } from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import { createHostModelInvokerPort } from '../../../../src/agent/modules/llm/hostModelInvokerPort.ts';
import { createDefaultPermissionContext } from '../../../../src/permission/index.ts';
import { HostSteerCommit } from '../../../../src/agent/modules/steer/HostSteerCommit.ts';
import { HostToolCheckpoint } from '../../../../src/agent/modules/checkpoint/hostToolCheckpoint.ts';
import { createSidecarModuleComposition } from '../../../../src/agent/modules/transport/sidecarHostModulePorts.ts';
import { createSidecarDefaultModuleDispatcher } from '../../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts';
import { createAgentLoopSidecarRuntimeFactory } from '../../../../src/agent/modules/transport/agentLoopSidecarClient.ts';
import { createStdioAgentLoopSidecarConnectionFactory } from '../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import { createTcpAgentLoopSidecarConnectionFactory } from '../../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts';
import { createAgentSession } from '../../../../src/agent/session/createAgentSession.ts';
import { InMemoryTranscriptWriter } from '../../../../src/session/transcript/InMemoryTranscriptWriter.ts';
import { ContextStore } from '../../../../src/agent/runtime/context/ContextStore.ts';
import { RuntimeObservation } from '../../../../src/agent/runtime/observation/RuntimeObservation.ts';
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from '../../../../src/agent/runtime/observation/TraceStore.ts';
import { JsonlInvocationLogSink, invocationLogPath } from '../../../../src/storage/invocationStorage.ts';
import { createWebFetchTool } from '../../../../src/tool/builtin/webFetch.ts';
import { AgentLoop } from '../../../../src/agent/loop/AgentLoop.ts';
import { createHostModelServices } from '../../../../src/agent/modules/llm/hostModelServices.ts';
import { createSidecarAgentTurnCapabilities } from '../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import { createNativeSessionTitleProvider } from '../../../../src/session/title/SessionTitleGenerator.ts';
import { createPromptSuggestionGenerator } from '../../../../src/session/prompt/PromptSuggestionGenerator.ts';
import { createActiveRuntimeModelPorts } from '../../../../src/composition/activeRuntimeModelPorts.ts';
import { createRuntimeHostCapabilityProvider } from '../../../../src/composition/publicHostRuntimeAdapter.ts';
import { PassThrough } from 'node:stream';
import { AgentLoopSidecarServer } from '../../../../src/agent/modules/transport/agentLoopSidecarServer.ts';
import { AutoCompactionPolicy } from '../../../../src/context/compaction/AutoCompactionPolicy.ts';
import { CompactionEngine } from '../../../../src/context/compaction/CompactionEngine.ts';
import { DefaultContextRuntime } from '../../../../src/context/DefaultContextRuntime.ts';
import { TokenBudgetManager } from '../../../../src/context/budget/TokenBudgetManager.ts';
import { PromptContributionRegistry } from '../../../../src/context/prompt/PromptContributionRegistry.ts';
import { InstructionDiscovery } from '../../../../src/context/instructions/InstructionDiscovery.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const request = { provider: 'p', model: 'm', messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }] };
const context = () => ({ runId: 'r', turnId: 't', sessionId: 's', invocationId: 'i' });
const ref = model => ({ id: `p/${model}`, provider: 'p', model });
const routerConfig = () => ({ enabled: true, scenarios: { default: ref('m') }, fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 }, zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false } });
const modelConfig = () => parseModelConfig({ providers: { p: { protocol: 'openai', url: 'https://example.invalid/v1', apiKey: 'stub', retry: { requestMaxRetries: 0, streamMaxRetries: 1, baseDelayMs: 0, maxDelayMs: 0 }, models: { m: {}, judge: {} } } } });
const runtimeConfig = () => ({ agentLoop: { preset: 'legacy' }, provider: 'p', model: 'm', cwd: root, permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) });
const emit = (probe, result) => console.log(JSON.stringify({ probe, ...result }));

async function preparedGeneration() {
  const registry = new ModelInvocationProviderRegistry();
  const used = [];
  const config = modelConfig();
  const provider = tag => ({ providerId: 'p', async *stream() { used.push(tag); yield { type: 'text_delta', text: tag }; yield { type: 'message_end', finishReason: 'stop' }; }, async complete() { throw Error('unused'); }, getCapabilities: () => config.providers.p.models.m.capabilities, getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined });
  registry.register(provider('old'));
  const router = createRouterRuntime(routerConfig(), { modelInvoker: createRegistryRouterModelInvocationPort(registry) });
  try {
    const port = createRouterModelInvokerPort(router), ctx = context();
    const prepared = await port.prepare({ request, context: ctx });
    const { retired } = registry.replace(provider('new'));
    await retired;
    for await (const event of port.stream({ prepared, context: ctx })) {}
    assert.deepEqual(used, ['new']);
    emit('prepared-generation', { used });
  } finally { await router.shutdown(); await registry.dispose(); }
}

async function preparedGenerationReal() {
  const storageRoot = await mkdtemp(join(tmpdir(), 'c-prepared-generation-real-'));
  const registry = new ModelInvocationProviderRegistry();
  let ssh, sshExit, router;
  const captures = [], sends = [], disposals = [];
  const fetchCounts = { old: 0, new: 0 };
  const appendWrites = [];
  try {
    const tcpPort = await unusedPort();
    let stderr = '';
    ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
      '-N', '-L', `127.0.0.1:${tcpPort}:127.0.0.1:8000`, 'jinan40'], { stdio: ['ignore', 'ignore', 'pipe'] });
    sshExit = new Promise(resolve => {
      ssh.once('error', error => resolve({ error: error.message }));
      ssh.once('close', (code, signal) => resolve({ code, signal }));
    });
    ssh.stderr.on('data', data => { stderr += String(data); });
    const base = `http://127.0.0.1:${tcpPort}/v1`;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try { const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) }); if (response.ok) { ready = true; break; } } catch {}
      if (ssh.exitCode !== null) throw Error(stderr);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, stderr);
    const native = (tag, cap) => {
      const config = parseModelConfig({ providers: { audit: { protocol: 'openai', url: base, apiKey: 'not-used', timeoutMs: 45000,
        retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
        extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
        models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true, maxOutputTokens: cap } } } } } });
      const provider = createNativeModelInvocationProvider(config.providers.audit, { fetch: async (url, init) => {
        fetchCounts[tag]++;
        const response = await fetch(url, init);
        const observation = { tag, url: String(url), requestBody: init.body, httpStatus: response.status };
        sends.push(observation);
        captures.push(response.clone().text().then(body => { observation.responseBody = body; }));
        return response;
      } });
      return { ...provider, dispose() { disposals.push(tag); } };
    };
    const oldRegistration = registry.register(native('old', 64));
    router = createRouterRuntime({ enabled: true,
      scenarios: { default: { id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B' } },
      fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1 },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false },
    }, { modelInvoker: createRegistryRouterModelInvocationPort(registry) });
    const port = createRouterModelInvokerPort(router);
    const sink = new JsonlInvocationLogSink({ root: storageRoot });
    const ctx = { runId: 'run', turnId: 'turn', sessionId: 'c-prepared-real', workspaceId: 'c-prepared-real',
      invocationId: 'c-prepared-real:model:1', modelOverride: { provider: 'audit', model: 'Qwen3.5-27B' },
      invocationLogSink: { stage: record => sink.stage(record), append(record) {
        const write = sink.append(record); appendWrites.push(write); return write;
      } } };
    const canonical = { provider: 'audit', model: 'Qwen3.5-27B', stream: true, maxOutputTokens: 64,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with exactly C_PREPARED_GENERATION_OK.' }] }] };
    const prepared = await port.prepare({ request: canonical, context: ctx });
    assert.equal(prepared.request.maxOutputTokens, 64);
    const snapshot = JSON.stringify(prepared);
    const replacement = registry.replace(native('new', 16));
    await replacement.retired;
    assert.deepEqual(disposals, ['old']);
    assert.deepEqual(fetchCounts, { old: 0, new: 0 });
    const beforeStream = { oldGeneration: oldRegistration.generation, newGeneration: replacement.registration.generation,
      disposals: [...disposals], fetchCounts: { ...fetchCounts }, preparedMaxOutputTokens: prepared.request.maxOutputTokens };
    const events = [];
    for await (const event of port.stream({ prepared, context: ctx })) events.push(event);
    const accounting = await port.settleInvocation({ prepared, context: ctx });
    await Promise.all(captures); await Promise.all(appendWrites);
    assert.equal(JSON.stringify(prepared), snapshot);
    assert.deepEqual(fetchCounts, { old: 0, new: 1 });
    assert.equal(sends.length, 1); assert.equal(sends[0].httpStatus, 200);
    const sent = JSON.parse(sends[0].requestBody);
    assert.equal(sent.max_tokens, 16);
    const receiptPath = invocationLogPath({ root: storageRoot }, ctx.workspaceId, ctx.sessionId);
    const receipts = (await readFile(receiptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(receipts.length, 1);
    assert.equal(receipts[0].requestBody, sends[0].requestBody);
    assert.equal(receipts[0].responseBody, sends[0].responseBody);
    assert.equal(receipts[0].responseComplete, true);
    const usage = events.filter(event => event.type === 'usage').map(event => event.usage);
    assert.equal(usage.length, 1);
    assert.deepEqual(accounting.attempts[0].usage, usage[0]);
    await router.shutdown(); router = undefined;
    await registry.dispose();
    assert.deepEqual(disposals, ['old', 'new']);
    emit('prepared-generation-real', { beforeStream, afterStream: { fetchCounts, disposals, preparedUnchanged: true,
      sentMaxTokens: sent.max_tokens, usage, accounting, receipt: { requestLogId: receipts[0].requestLogId,
        logicalCallId: receipts[0].logicalCallId, outcome: receipts[0].outcome, responseComplete: receipts[0].responseComplete,
        matchesActualRequestAndResponse: true } },
      scope: 'production registry/Router/native provider; explicit replacement before first stream; one real Qwen request, no project reload, Gateway, stdio or restart acceptance' });
  } finally {
    await Promise.allSettled(captures); await Promise.allSettled(appendWrites);
    await router?.shutdown(); await registry.dispose();
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill('SIGTERM'); const timer = setTimeout(() => ssh.kill('SIGKILL'), 2000);
      try { await sshExit; } finally { clearTimeout(timer); }
    }
    await rm(storageRoot, { recursive: true, force: true });
  }
}

async function closeFailure() {
  for (const mode of ['throw', 'ok-false']) {
    let closes = 0;
    const ok = payload => ({ kind: 'response', messageId: 'response', inReplyTo: 'r', ok: true, payload });
    const port = createHostModelInvokerPort(async call => {
      if (call.payload.operation === 'prepare') return ok({ prepared: { request: call.payload.request, provider: 'p', model: 'm' } });
      if (call.payload.operation === 'close_stream') {
        closes++;
        if (mode === 'throw') throw Error('close disconnected');
        return { kind: 'response', messageId: 'response', inReplyTo: 'r', ok: false, error: { message: 'close failed' } };
      }
      return ok({ events: [{ type: 'text_delta', text: 'x' }], done: false });
    }, { methods: ['prepare', 'stream_next', 'close_stream'] });
    const ctx = context(), prepared = await port.prepare({ request, context: ctx });
    const iterator = port.stream({ prepared, context: ctx })[Symbol.asyncIterator]();
    await iterator.next();
    await iterator.return();
    emit('close-failure', { mode, closes, outcome: 'resolved' });
    assert.equal(closes, 1);
  }
}

async function materializeCancellation() {
  const calls = [];
  const controller = new AbortController();
  const ok = payload => ({ kind: 'response', messageId: 'response', inReplyTo: 'r', ok: true, payload });
  const port = createHostModelInvokerPort(async call => {
    calls.push({ operation: call.payload.operation, hasAbortSignal: Boolean(call.abortSignal), aborted: call.abortSignal?.aborted ?? false });
    if (call.payload.operation === 'prepare') {
      return ok({ prepared: { request: call.payload.request, provider: 'p', model: 'm' } });
    }
    return ok({ request: call.payload.request });
  }, { methods: ['prepare', 'materialize_prepared_request'], uuid: () => 'materialize' });
  const requestForMaterialization = { ...request, messages: [] };
  const ctx = { ...context(), abortSignal: controller.signal };
  const prepared = await port.prepare({ request: requestForMaterialization, context: ctx });
  controller.abort('turn-cancelled');
  await port.materializePreparedRequest(prepared, requestForMaterialization);
  emit('materialize-cancellation', { calls });
  assert.equal(calls[0]?.hasAbortSignal, true);
  assert.equal(calls[1]?.hasAbortSignal, false);
  assert.equal(calls[1]?.aborted, false);
}

async function budgetCancellation() {
  const calls = [];
  const controller = new AbortController();
  const port = (await import('../../../../src/agent/modules/budget/hostModelBudgetPort.ts')).createHostModelBudgetPort(
    async call => {
      calls.push({ operation: call.payload.operation, hasAbortSignal: Boolean(call.abortSignal), aborted: call.abortSignal?.aborted ?? false });
      return {
        kind: 'response', messageId: 'budget-response', inReplyTo: call.requestId, ok: true,
        payload: { snapshot: { tokens: 1, maxContextTokens: 10, warningRatio: 0.8, blockingRatio: 0.9, ratio: 0.1, state: 'ok' } },
      };
    },
    { runId: 'budget-run', operationId: 'budget-operation' },
    ['evaluate_request_budget'],
    () => 'budget',
  );
  const pending = port.evaluateRequestBudget(request, { maxContextTokens: 10, signal: controller.signal });
  controller.abort('turn-cancelled');
  await pending;
  emit('budget-cancellation', { calls });
  assert.equal(calls[0]?.hasAbortSignal, false);
  assert.equal(calls[0]?.aborted, false);
}

async function materializeDispatcherCancellation() {
  const results = [];
  for (const mode of ['native-pre-abort', 'controlled-owner-during']) {
    const controller = new AbortController();
    let fetches = 0, streams = 0, materializations = 0;
    let entered, release;
    const started = new Promise(resolve => { entered = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    const runtime = createModelRuntime(modelConfig(), { fetch: async () => {
      fetches++;
      throw Error('provider request prohibited');
    } });
    const router = createRouterRuntime(routerConfig(), { modelRuntime: runtime });
    const model = createRouterModelInvokerPort(router);
    const services = createHostModelServices({ router }, root);
    const materializeCalls = [];
    const modules = createSidecarModuleComposition({
      model: { ...model, async *stream(input) { streams++; yield* model.stream(input); } },
      routing: { ...services.routing, async materializeRequest(...args) {
        materializations++;
        materializeCalls.push({ argumentCount: args.length, ownerAbortedAtEntry: controller.signal.aborted,
          extraSignalArgument: args.slice(2).some(arg => arg instanceof AbortSignal || arg?.abortSignal instanceof AbortSignal) });
        if (mode === 'controlled-owner-during') { entered(); await gate; }
        return services.routing.materializeRequest(...args);
      } },
      toolExecution: { list: () => [], executeAll: async () => [] },
    });
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config: runtimeConfig(),
      input: { turn: { sessionId: 'materialize-session', turnId: mode, messages: request.messages },
        execution: { abortSignal: controller.signal } },
      steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
      capabilityResultObserver: { onCapabilityResults: async () => {} }, planTodoHandler: async () => ({}), modules,
    });
    const calls = [];
    const port = createHostModelInvokerPort(async call => {
      calls.push({ operation: call.payload.operation, hasAbortSignal: Boolean(call.abortSignal),
        aborted: call.abortSignal?.aborted ?? false });
      const payload = await dispatcher.handlers.model({ ...call, kind: 'request', method: 'module_call', messageId: mode });
      return { kind: 'response', messageId: `${mode}-response`, inReplyTo: mode, ok: true, payload };
    }, { methods: ['prepare', 'materialize_prepared_request'], uuid: () => mode });
    let pending;
    try {
      const ctx = { ...context(), abortSignal: controller.signal };
      const prepared = await port.prepare({ request, context: ctx });
      if (mode === 'native-pre-abort') controller.abort('before-materialize');
      let settled = false;
      pending = port.materializePreparedRequest(prepared, { ...request, maxOutputTokens: 128 })
        .finally(() => { settled = true; });
      let beforeRelease;
      if (mode === 'controlled-owner-during') {
        await Promise.race([started, pending.then(() => { throw Error('materializer gate not entered'); })]);
        controller.abort('during-materialize');
        await new Promise(resolve => setTimeout(resolve, 30));
        beforeRelease = { ownerAborted: controller.signal.aborted, settled };
        assert.equal(settled, false);
      }
      release();
      const returned = await pending;
      assert.equal(controller.signal.aborted, true);
      assert.equal(returned.provider, 'p'); assert.equal(returned.model, 'm');
      assert.equal(returned.maxOutputTokens, 128);
      assert.equal(fetches, 0); assert.equal(streams, 0); assert.equal(materializations, 1);
      assert.deepEqual(calls.map(call => call.hasAbortSignal), [true, false]);
      assert.equal(materializeCalls[0].argumentCount, 2);
      results.push({ mode, calls, materializeCalls, beforeRelease,
        completedAfterAbort: true, providerFetches: fetches, streams, returnedMaxOutputTokens: returned.maxOutputTokens,
        scope: mode === 'native-pre-abort' ? 'production native routing delegate with passive async wrapper, no provider I/O'
          : 'explicit asynchronous gate fixture around native routing delegate, not default materializer latency' });
    } finally { release(); if (pending) await Promise.allSettled([pending]); await dispatcher.dispose(); await router.shutdown(); }
  }
  emit('materialize-dispatcher-cancellation', { results,
    transport: 'production host port to production source dispatcher; not stdio/TCP or full Loop' });
}

async function terminalReentry() {
  let sends = 0, closes = 0, sequence = 0;
  const dispatcher = createSidecarDefaultModuleDispatcher({ config: runtimeConfig(), input: { turn: { sessionId: 's', turnId: 't', messages: [] } }, steerCommit: new HostSteerCommit(undefined, m => m), checkpoint: new HostToolCheckpoint({}), capabilityResultObserver: { onCapabilityResults: async () => {} }, planTodoHandler: async () => ({}), modules: createSidecarModuleComposition({ model: { async prepare({ request }) { return { request, provider: 'p', model: 'm' }; }, async *stream() { sends++; try { yield { type: 'text_delta', text: 'x' }; } finally { closes++; } } }, toolExecution: { list: () => [], executeAll: async () => [] } }) });
  const call = operation => ({ kind: 'request', messageId: `c${++sequence}`, method: 'module_call', module: 'model', runId: 'r', operationId: 'o', requestId: `q${sequence}`, payload: { operation, preparationId: 'p', request } });
  try {
    await dispatcher.handlers.model(call('prepare'));
    await dispatcher.handlers.model(call('stream_next'));
    const done = await dispatcher.handlers.model(call('stream_next'));
    const replay = await dispatcher.handlers.model(call('stream_next'));
    assert.equal(done.done, true); assert.equal(replay.done, false); assert.equal(sends, 2);
    emit('terminal-reentry', { done, replay, sends, closes });
  } finally { await dispatcher.dispose(); }
}

async function judgeAccounting() {
  let sends = 0, staged = 0, appended = 0;
  const model = createModelRuntime(modelConfig(), { fetch: async (_url, init) => {
    sends++;
    return JSON.parse(init.body).stream
      ? sse('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2,"cost":0.3}}\n\ndata: [DONE]\n\n')
      : Response.json({ choices: [{ message: { role: 'assistant', content: 'medium' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 1, cost: 0.2 } });
  } });
  const router = createRouterRuntime({ ...routerConfig(), tokenSaver: { enabled: true, judge: ref('judge'), defaultTier: 'medium', tiers: { medium: { model: ref('m') } }, judgeTimeoutMs: 1000 } }, { modelRuntime: model });
  try {
    const port = createRouterModelInvokerPort(router, { invocationLogSink: { stage() { staged++; }, async append() { appended++; } }, workspaceId: 'w' });
    const ctx = context(), prepared = await port.prepare({ request, context: ctx });
    for await (const event of port.stream({ prepared, context: ctx })) {}
    const bill = await port.settleInvocation({ prepared, context: ctx });
    assert.equal(sends, 2); assert.equal(staged, 1); assert.equal(bill.knownCostUsd, 0.3);
    emit('judge-accounting', { sends, staged, appended, attempts: bill.attempts.length, knownCostUsd: bill.knownCostUsd });
  } finally { await router.shutdown(); }
}

function sse(body) { return new Response(body, { headers: { 'content-type': 'text/event-stream' } }); }

async function requestProjection() {
  const staged = [], sent = [], completed = [], records = [];
  const observation = new RuntimeObservation(context(), { emit(record) { records.push(record); } });
  const store = observation.run(() => new ContextStore(request.messages));
  const initial = store.snapshot();
  const source = { ...structuredClone(request), messages: store.messages() };
  const model = createModelRuntime(modelConfig(), { fetch: async (_url, init) => {
    sent.push(String(init.body));
    if (sent.length === 1) return Response.json({ error: { message: 'retry' } }, { status: 503 });
    return sse('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  } });
  const router = createRouterRuntime(routerConfig(), { modelRuntime: model });
  try {
    const port = createRouterModelInvokerPort(router, { workspaceId: 'w', invocationLogSink: {
      stage(record) { staged.push(structuredClone(record)); },
      async append(record) { completed.push(structuredClone(record)); },
    } });
    const ctx = { ...context(), runtimeCorrelation: { ...observation.correlation,
      contextId: initial.contextId, contextRevision: initial.revision } };
    const prepared = await port.prepare({ request: source, context: ctx });
    source.messages[0].content[0].text = 'later source mutation';
    await observation.run(async () => { for await (const event of port.stream({ prepared, context: ctx })) {} });
    assert.equal(sent.length, 2);
    assert.deepEqual(sent, staged.map(record => record.requestBody));
    assert.equal(sent[0], sent[1]);
    assert.equal(sent.some(body => body.includes('later source mutation')), false);
    assert.equal(new Set(staged.map(record => record.requestId)).size, 2);
    assert.equal(new Set(staged.map(record => record.requestLogId)).size, 2);
    assert.deepEqual(staged.map(record => record.logicalCallId), ['i', 'i']);
    assert.equal(completed.length, 2);
    assert.deepEqual(store.snapshot(), initial);
    assert.equal(records.filter(record => record.name === 'context.initialized').length, 1);
    const providerRecords = records.filter(record => record.name === 'provider.attempt.started');
    assert.equal(providerRecords.length, 2);
    assert.equal(providerRecords.every(record => record.correlation.contextId === initial.contextId), true);
    assert.equal(new Set(records.map(record => record.producerId)).size, 1);
    emit('request-projection', { sends: sent.length, exactAuditBodies: true, sourceIsolated: true,
      separateRequestIds: 2, logicalCallIds: staged.map(record => record.logicalCallId), completed: completed.length,
      contextUnchanged: true, sharedSinkSources: ['context.initialized', 'provider.attempt.started'] });
  } finally { await router.shutdown(); }
}

async function judgeCancellation() {
  let started, release, signal;
  const entered = new Promise(resolve => { started = resolve; });
  const response = new Promise(resolve => { release = resolve; });
  const model = createModelRuntime(modelConfig(), { fetch: async (_url, init) => {
    signal = init.signal;
    started();
    await response;
    return Response.json({ choices: [{ message: { role: 'assistant', content: 'medium' }, finish_reason: 'stop' }] });
  } });
  const router = createRouterRuntime({ ...routerConfig(), tokenSaver: { enabled: true, judge: ref('judge'),
    defaultTier: 'medium', tiers: { medium: { model: ref('m') } }, judgeTimeoutMs: 1000 } }, { modelRuntime: model });
  try {
    const controller = new AbortController();
    const port = createRouterModelInvokerPort(router);
    const pending = port.prepare({ request, context: { ...context(), abortSignal: controller.signal } });
    await entered;
    controller.abort('turn cancelled');
    const providerSignalAborted = signal?.aborted === true;
    release();
    await pending;
    assert.equal(providerSignalAborted, false);
    emit('judge-cancellation', { turnAborted: true, providerSignalAborted, preparation: 'resolved' });
  } finally { release?.(); await router.shutdown(); }
}

async function expiredDeadline() {
  let sends = 0;
  const model = createModelRuntime(modelConfig(), { fetch: async () => {
    sends++;
    return sse('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  } });
  const router = createRouterRuntime(routerConfig(), { modelRuntime: model });
  try {
    const port = createRouterModelInvokerPort(router), ctx = { ...context(), operationDeadline: '2000-01-01T00:00:00.000Z' };
    const prepared = await port.prepare({ request, context: ctx });
    for await (const event of port.stream({ prepared, context: ctx })) {}
    assert.equal(sends, 1);
    emit('expired-deadline', { operationDeadline: ctx.operationDeadline, sends, stream: 'resolved' });
  } finally { await router.shutdown(); }
}

async function traceRoundtrip() {
  const storageRoot = await mkdtemp(join(tmpdir(), 'C-model-trace-'));
  const scope = { workspaceId: 'C-workspace', sessionId: 'C-trace-session', turnId: 'C-trace-turn' };
  const observation = new RuntimeObservation(scope, new JsonlRuntimeTraceSink({ root: storageRoot }, scope, 'snapshot'));
  let sends = 0, session;
  const model = createModelRuntime(modelConfig(), { fetch: async () => {
    sends++;
    return sse('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2,"cost":0.3}}\n\ndata: [DONE]\n\n');
  } });
  const router = createRouterRuntime(routerConfig(), { modelRuntime: model });
  try {
    const port = createRouterModelInvokerPort(router);
    session = createAgentSession({ sessionId: scope.sessionId, config: runtimeConfig(), transcript: new InMemoryTranscriptWriter(),
      dependencies: { router, ports: { model: port, tools: { list: () => [], executeAll: async () => [] } },
        tools: { registry: { list: () => [] }, scheduler: { executeAll: async () => [] } } } });
    for await (const event of session.submit({ type: 'text', text: 'hello' }, { ...scope, observation,
      invocationLogSink: new JsonlInvocationLogSink({ root: storageRoot }) })) {}
    await session.dispose(); session = undefined;
    await observation.flush();
    const query = await queryRuntimeTrace({ root: storageRoot }, scope);
    const canonical = query.records.find(record => record.name === 'request.canonical');
    const initialized = query.records.find(record => record.name === 'context.initialized');
    assert.ok(canonical); assert.ok(initialized);
    const callId = canonical.correlation.logicalCallId ?? canonical.data.logicalCallId;
    const messageId = initialized.data.snapshot.messages[0].messageId;
    const results = [];
    for (const [filter, value] of [['--turn', scope.turnId], ['--model-call', callId], ['--message', messageId]]) {
      const args = ['query', '--session', scope.sessionId, '--workspace', scope.workspaceId, filter, value, '--format', 'json'];
      const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e',
        'import {runTraceCli} from "./src/cli/traceCli.ts"; await runTraceCli(process.argv.slice(1));', ...args],
      { cwd: root, env: { ...process.env, PILOTDECK_STORAGE_ROOT: storageRoot }, stdio: ['ignore', 'pipe', 'pipe'] });
      const exited = new Promise((resolve, reject) => { child.once('exit', code => resolve(code)); child.once('error', reject); });
      let stdout = '', stderr = '';
      child.stdout.on('data', data => { stdout += String(data); });
      child.stderr.on('data', data => { stderr += String(data); });
      const exitCode = await exited;
      assert.equal(exitCode, 0, stderr);
      const result = JSON.parse(stdout);
      assert.equal(result.completeness, 'complete', JSON.stringify(result.reasons));
      assert.equal(result.reconstructable, true, JSON.stringify(result.reasons));
      assert.equal(result.providerLogs.length, 1);
      results.push({ filter, completeness: result.completeness, reconstructable: result.reconstructable,
        reasons: result.reasons, providerLogs: result.providerLogs.length });
    }
    emit('trace-roundtrip', { sends, queries: results });
  } finally {
    try { await session?.dispose(); await router.shutdown(); }
    finally { await rm(storageRoot, { recursive: true, force: true }); }
  }
}

async function childRetryAccounting(transport) {
  let sends = 0, staged = 0, appended = 0, hookCalls = 0, observed;
  const model = createModelRuntime(modelConfig(), { fetch: async () => {
    sends++;
    return sse(sends === 1
      ? 'data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":1,"cost":0.2}}\n\n'
      : 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2,"cost":0.3}}\n\ndata: [DONE]\n\n');
  } });
  const router = createRouterRuntime(routerConfig(), { modelRuntime: model });
  const port = createRouterModelInvokerPort(router, { invocationLogSink: { stage() { staged++; }, async append() { appended++; } }, workspaceId: 'w' });
  let child, exited, session, childStderr = '';
  try {
    let connect;
    if (transport === 'stdio') {
      connect = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath, args: ['--import', 'tsx', 'src/cli/pilotdeck-agent-loop-sidecar.ts'], cwd: root, env: process.env, killTimeoutMs: 1500 });
    } else {
      const portNumber = await unusedPort();
      child = spawn(process.execPath, ['--import', 'tsx', 'src/cli/pilotdeck-agent-loop-sidecar.ts'], { cwd: root, env: { ...process.env, PILOTDECK_AGENT_LOOP_TCP_PORT: String(portNumber) }, stdio: ['ignore', 'ignore', 'pipe'] });
      exited = new Promise(resolve => { child.once('exit', (code, signal) => resolve({ code, signal })); child.once('error', error => resolve({ error: error.message })); });
      child.stderr.on('data', data => { childStderr = (childStderr + String(data)).slice(-4000); });
      const factory = createTcpAgentLoopSidecarConnectionFactory({ port: portNumber, connectTimeoutMs: 500 });
      connect = async input => {
        const deadline = Date.now() + 8000;
        while (true) {
          try { return await factory(input); }
          catch (error) {
            if (Date.now() >= deadline || child.exitCode !== null) throw new Error(`${error.message}; ${childStderr}`);
            await new Promise(resolve => setTimeout(resolve, 40));
          }
        }
      };
    }
    session = createAgentSession({ sessionId: `C-${transport}-retry`, config: runtimeConfig(), transcript: new InMemoryTranscriptWriter(), dependencies: { router, ports: { model: port, tools: { list: () => [], executeAll: async () => [] } }, tools: { registry: { list: () => [] }, scheduler: { executeAll: async () => [] } }, lifecycle: { async dispatch(input) { if (input.event === 'PostModelInvocation') { hookCalls++; observed = input.payload.accounting; } return { effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] }; } } }, agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect }) });
    const events = [];
    for await (const event of session.submit({ type: 'text', text: 'hello' }, { turnId: `C-${transport}-retry-turn` })) events.push(event);
    const result = events.find(event => event.type === 'turn_completed')?.result;
    if (result?.type !== 'success') emit('child-retry-unexpected', { transport, sends, staged, appended, hookCalls, result });
    assert.equal(result?.type, 'success'); assert.equal(sends, 2); assert.equal(staged, 2); assert.equal(appended, 2); assert.equal(hookCalls, 1); assert.equal(observed?.attempts.length, 1); assert.equal(observed?.knownCostUsd, 0.3);
    emit('child-retry-accounting', { transport, sends, staged, appended, hookCalls, attempts: observed.attempts.length, knownCostUsd: observed.knownCostUsd, responseUsage: result.usage, result: result.type });
  } finally {
    try { await session?.dispose(); }
    finally {
      if (child) {
        child.kill('SIGTERM');
        const timer = setTimeout(() => child.kill('SIGKILL'), 1500);
        try { await exited; } finally { clearTimeout(timer); }
      }
      await router.shutdown();
    }
  }
}

async function auxiliaryAccounting() {
  let sends = 0, staged = 0, appended = 0, toolCalls = 0;
  const bills = [], models = [];
  const model = createModelRuntime(modelConfig(), { fetch: async (_url, init) => {
    sends++;
    const body = JSON.parse(init.body);
    models.push(body.model);
    if (body.model === 'judge') return sse('data: {"choices":[{"delta":{"content":"source summary"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":1,"cost":0.2}}\n\ndata: [DONE]\n\n');
    if (sends === 1) return sse('data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"fetch-1","type":"function","function":{"name":"web_fetch","arguments":"{\\"url\\":\\"https://example.com\\",\\"prompt\\":\\"Summarize\\"}"}}]},"finish_reason":"tool_calls"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2,"cost":0.3}}\n\ndata: [DONE]\n\n');
    return sse('data: {"choices":[{"delta":{"content":"finished"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":30,"completion_tokens":3,"cost":0.4}}\n\ndata: [DONE]\n\n');
  } });
  const router = createRouterRuntime({ ...routerConfig(), enabled: false }, { modelRuntime: model });
  const tool = createWebFetchTool({ provider: 'p', modelId: 'judge', fetchUrl: async () => ({ bytes: 18, code: 200, codeText: 'OK', content: 'PilotDeck source page', contentType: 'text/markdown', fromCache: false }) });
  const tools = { list: () => [tool], async executeAll(calls, ctx) {
    const results = [];
    for (const call of calls) {
      toolCalls++;
      const output = await tool.execute(call.input, ctx);
      results.push({ type: 'success', toolCallId: call.id, toolName: call.name, content: output.content, data: output.data, startedAt: '2026-10-17T00:00:00.000Z', completedAt: '2026-10-17T00:00:00.001Z' });
    }
    return results;
  } };
  const config = { ...runtimeConfig(), permissionMode: 'bypassPermissions', permissionContext: createDefaultPermissionContext({ cwd: root, mode: 'bypassPermissions' }) };
  const port = createRouterModelInvokerPort(router, { workspaceId: 'w', invocationLogSink: { stage() { staged++; }, async append() { appended++; } } });
  let session;
  try {
    session = createAgentSession({ sessionId: 'C-auxiliary', config, transcript: new InMemoryTranscriptWriter(), dependencies: { router, ports: { model: port, tools }, tools: { registry: { list: () => [] }, scheduler: { executeAll: async () => [] } }, lifecycle: { async dispatch(input) { if (input.event === 'PostModelInvocation') bills.push(input.payload.accounting); return { effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] }; } } }, agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect: createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath, args: ['--import', 'tsx', 'src/cli/pilotdeck-agent-loop-sidecar.ts'], cwd: root, env: process.env, killTimeoutMs: 1500 }) }) });
    const events = [];
    for await (const event of session.submit({ type: 'text', text: 'Fetch and summarize' }, { turnId: 'C-auxiliary-turn' })) events.push(event);
    const result = events.find(event => event.type === 'turn_completed')?.result;
    const knownCostUsd = bills.reduce((sum, bill) => sum + bill.knownCostUsd, 0);
    assert.equal(result?.type, 'success'); assert.equal(sends, 3); assert.equal(toolCalls, 1);
    assert.deepEqual(models, ['m', 'judge', 'm']); assert.equal(staged, 2); assert.equal(appended, 2);
    assert.equal(bills.length, 2); assert.ok(Math.abs(knownCostUsd - 0.7) < 1e-9);
    emit('auxiliary-accounting', { transport: 'stdio', sends, models, toolCalls, staged, appended, settlements: bills.length, knownCostUsd, providerReportedCostUsd: 0.9, result: result.type });
  } finally { try { await session?.dispose(); } finally { await router.shutdown(); } }
}

async function retryCalibration() {
  let sends = 0;
  const model = createModelRuntime(modelConfig(), { fetch: async () => sse(++sends === 1
    ? 'data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":1,"cost":0.2}}\n\n'
    : 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2,"cost":0.3}}\n\ndata: [DONE]\n\n') });
  const router = createRouterRuntime(routerConfig(), { modelRuntime: model });
  try {
    const services = createHostModelServices({ router }, root);
    const capabilities = createSidecarAgentTurnCapabilities(runtimeConfig(), { ports: { model: createRouterModelInvokerPort(router), toolExecution: { list: () => [], executeAll: async () => [] }, materializePreparedRequest: services.routing.materializeRequest, budget: { estimateRequestInput: () => 20 } } });
    const loop = new AgentLoop(runtimeConfig(), capabilities);
    const iterator = loop.run({ turn: { sessionId: 'C-calibration', turnId: 'C-calibration-turn', messages: structuredClone(request.messages) } });
    let result;
    while (true) { const step = await iterator.next(); if (step.done) { result = step.value; break; } }
    const baseline = loop.snapshotPluginState()['pilotdeck.model-state']?.value?.tokenCalibration?.[0];
    assert.equal(sends, 2); assert.equal(baseline.actualInputTokens, 30); assert.equal(baseline.estimatedInputTokens, 20);
    emit('retry-calibration', { sends, baseline, finalAttemptInputTokens: 20, resultType: result?.type });
  } finally { await router.shutdown(); }
}

async function retryCalibrationReal() {
  const storageRoot = await mkdtemp(join(tmpdir(), 'c-retry-calibration-real-'));
  let ssh, sshExit, router;
  const sends = [], writes = [], settlements = [], preparations = [];
  try {
    const tcpPort = await unusedPort();
    let stderr = '';
    ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
      '-N', '-L', `127.0.0.1:${tcpPort}:127.0.0.1:8000`, 'jinan40'], { stdio: ['ignore', 'ignore', 'pipe'] });
    sshExit = new Promise(resolve => {
      ssh.once('error', error => resolve({ error: error.message }));
      ssh.once('close', (code, signal) => resolve({ code, signal }));
    });
    ssh.stderr.on('data', data => { stderr += String(data); });
    const base = `http://127.0.0.1:${tcpPort}/v1`;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
      if (ssh.exitCode !== null) throw Error(stderr);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, stderr);
    const config = parseModelConfig({ providers: { audit: { protocol: 'openai', url: base, apiKey: 'not-used', timeoutMs: 45000,
      retry: { requestMaxRetries: 0, streamMaxRetries: 1, initialDelayMs: 0, maxDelayMs: 0 },
      extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
      models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true } } } } } });
    const model = createModelRuntime(config, { fetch: async (url, init) => {
      const response = await fetch(url, init);
      const text = await response.text();
      const frames = text.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim())
        .filter(data => data && data !== '[DONE]').map(JSON.parse);
      const usages = frames.filter(frame => frame.usage != null).map(frame => frame.usage);
      assert.equal(response.status, 200); assert.equal(usages.length, 1);
      const delivered = sends.length === 0 ? frames.filter(frame => frame.usage != null)
        .map(frame => `data: ${JSON.stringify({ ...frame, choices: [] })}\n\n`).join('') : text;
      sends.push({ url: String(url), requestBody: init.body, status: response.status, rawUsage: usages[0],
        upstreamBody: text, deliveredBody: delivered });
      return new Response(delivered, { status: response.status, headers: response.headers });
    } });
    router = createRouterRuntime({ enabled: true,
      scenarios: { default: { id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B' } },
      fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1 },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false },
    }, { modelRuntime: model });
    const { TokenAccountingRuntime } = await import('../../../../src/context/budget/TokenAccountingRuntime.ts');
    const tokenAccounting = new TokenAccountingRuntime({ modelConfig: config, fetch: async () => { throw Error('count network prohibited'); } });
    const port = createRouterModelInvokerPort(router);
    const observedModel = { ...port,
      async prepare(input) { const prepared = await port.prepare(input); preparations.push(structuredClone(prepared.request)); return prepared; },
      async settleInvocation(input) { const bill = await port.settleInvocation(input); settlements.push(structuredClone(bill)); return bill; } };
    const loopConfig = { ...runtimeConfig(), cwd: storageRoot, provider: 'audit', model: 'Qwen3.5-27B', maxOutputTokens: 64 };
    const loop = new AgentLoop(loopConfig, createSidecarAgentTurnCapabilities(loopConfig, {
      ports: { model: observedModel, toolExecution: { list: () => [], executeAll: async () => [] },
        budget: { estimateRequestInput: input => tokenAccounting.estimateRequestInput(input) } },
      context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
        systemPromptParts: [], diagnostics: [], boundaries: [] }) },
      requestPolicy: { prepare: async input => ({ ...input, tools: undefined }), finalize: prepared => prepared },
    }));
    const sink = new JsonlInvocationLogSink({ root: storageRoot });
    const workspaceId = 'c-calibration-real', sessionId = 'c-calibration-real';
    const iterator = loop.run({ turn: { sessionId, turnId: 'turn', messages: [{ role: 'user',
      content: [{ type: 'text', text: 'Reply with exactly C_CALIBRATION_OK.' }] }] },
      execution: { workspaceId }, host: { invocationLogSink: { stage: record => sink.stage(record), append(record) {
        const write = sink.append(record); writes.push(write); return write;
      } } } });
    const events = [];
    let result;
    while (true) { const next = await iterator.next(); if (next.done) { result = next.value; break; } events.push(next.value); }
    await Promise.all(writes);
    const baseline = loop.snapshotPluginState()['pilotdeck.model-state']?.value?.tokenCalibration?.[0];
    const receipts = (await readFile(invocationLogPath({ root: storageRoot }, workspaceId, sessionId), 'utf8'))
      .trim().split('\n').map(JSON.parse);
    assert.equal(sends.length, 2); assert.equal(preparations.length, 1); assert.equal(receipts.length, 2);
    assert.equal(sends[0].requestBody, sends[1].requestBody);
    for (let index = 0; index < 2; index++) {
      assert.equal(receipts[index].requestBody, sends[index].requestBody);
      assert.equal(receipts[index].responseBody, sends[index].deliveredBody);
      assert.equal(receipts[index].attempt, index + 1);
    }
    assert.equal(receipts[0].outcome, 'incomplete'); assert.equal(receipts[1].outcome, 'success');
    const actualInputs = sends.map(send => send.rawUsage.prompt_tokens);
    assert.equal(baseline.actualInputTokens, actualInputs.reduce((sum, tokens) => sum + tokens, 0));
    assert.equal(baseline.estimatedInputTokens, tokenAccounting.estimateRequestInput(preparations[0]));
    assert.ok(baseline.actualInputTokens > actualInputs[1]);
    const local = await tokenAccounting.countRequestInput(preparations[0], { useProviderCount: false });
    const calibrated = await tokenAccounting.evaluateRequestBudget(preparations[0], {
      useProviderCount: false, calibration: baseline, maxContextTokens: 32000, reservedOutputTokens: 64 });
    const finalOnly = await tokenAccounting.evaluateRequestBudget(preparations[0], {
      useProviderCount: false, calibration: { ...baseline, actualInputTokens: actualInputs[1] },
      maxContextTokens: 32000, reservedOutputTokens: 64 });
    assert.equal(calibrated.source, 'calibrated');
    assert.equal(calibrated.calibrationActualInputTokens, baseline.actualInputTokens);
    assert.equal(settlements.length, 1);
    assert.equal(settlements[0].attempts[0].usage.inputTokens, actualInputs[1]);
    emit('retry-calibration-real', { actualInputs, baseline, local, calibrated, finalOnly,
      budgetDeltaAgainstFinalOnly: calibrated.tokens - finalOnly.tokens,
      result: result.result, accounting: settlements[0], eventTypes: events.map(event => event.type),
      receipts: receipts.map(receipt => ({ requestLogId: receipt.requestLogId, logicalCallId: receipt.logicalCallId,
        attempt: receipt.attempt, outcome: receipt.outcome, responseComplete: receipt.responseComplete })),
      requestResponseMatches: true, upstreamTokens: sends.map(send => send.rawUsage),
      scope: 'real Qwen, buffered first response delivers only original usage without text/finish, retry request identical; production Loop and local budget consumer, minimal context and no-tools policy fixtures; no Gateway/stdio/cold persistence or natural fault acceptance' });
  } finally {
    await Promise.allSettled(writes); await router?.shutdown();
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill('SIGTERM'); const timer = setTimeout(() => ssh.kill('SIGKILL'), 2000);
      try { await sshExit; } finally { clearTimeout(timer); }
    }
    await rm(storageRoot, { recursive: true, force: true });
  }
}

async function postTurnModelAccounting() {
  let sends = 0;
  const calls = [];
  const model = {
    async complete(request, options = {}) {
      sends++;
      calls.push({
        purpose: request.metadata?.purpose,
        signal: options.signal instanceof AbortSignal,
        hasInvocation: options.invocation !== undefined,
      });
      return { content: [{ type: 'text', text: request.metadata?.purpose === 'session_title_generation' ? '{"title":"Router audit"}' : 'Run the focused tests' }], usage: { inputTokens: 10, outputTokens: 2, nativeCost: 0.1 } };
    },
  };
  const signal = new AbortController().signal;
  const title = await createNativeSessionTitleProvider({ modelRuntime: model, agentModel: { provider: 'p', model: 'm' } }).generate({
    text: 'Review the model router', sessionId: 's', turnId: 't', signal,
  });
  const suggestion = await createPromptSuggestionGenerator({ modelRuntime: model, agentModel: { provider: 'p', model: 'm' } })({
    userPrompt: 'Review the model router', assistantResponse: 'The review is complete.', sessionId: 's', turnId: 't', signal,
  });
  assert.equal(sends, 2);
  assert.deepEqual(calls, [
    { purpose: 'session_title_generation', signal: true, hasInvocation: false },
    { purpose: 'prompt_suggestion_generation', signal: true, hasInvocation: false },
  ]);
  assert.equal(title, 'Router audit');
  assert.equal(suggestion, 'Run the focused tests');
  emit('post-turn-model-accounting', { sends, calls, title, suggestion, settled: 0, staged: 0, appended: 0 });
}

async function publicHostModelAccounting() {
  let sends = 0;
  const calls = [];
  let staged = 0;
  let appended = 0;
  let settled = 0;
  const config = modelConfig();
  const model = {
    getCapabilities: () => config.providers.p.models.m.capabilities,
    async *stream(request, options = {}) {
      sends++;
      calls.push({
        model: request.model,
        signal: options.signal instanceof AbortSignal,
        hasInvocation: options.invocation !== undefined,
        streamTimeoutMs: options.streamTimeoutMs,
      });
      yield { type: 'text_delta', text: 'public host response' };
      yield { type: 'message_end', finishReason: 'stop' };
    },
  };
  const ports = createActiveRuntimeModelPorts({
    config,
    model,
    catalog: async () => ({
      items: [{ id: 'p/m', name: 'm', model: 'm', provider: 'p', available: true }],
      defaultSelection: { provider: 'p', model: 'm' },
    }),
  });
  const provider = createRuntimeHostCapabilityProvider({
    profile: { id: root },
    model: { catalog: ports.prepare, prepare: ports.prepare, stream: ports.stream },
    tools: {}, skills: {}, context: { forTool: () => ({}) },
  });
  const controller = new AbortController();
  const response = await provider.call('model_stream', {
    requestId: 'public-host-request',
    modelId: 'p/m',
    request: { provider: 'p', model: 'm', messages: request.messages, stream: true },
    budget: { timeoutMs: 1234 },
  }, { principal: { pilotDeckUserId: 'pd', tenantId: 'tenant', actorUserId: 'actor', agentId: 'agent' }, signal: controller.signal });
  assert.equal(response.status, 200);
  for await (const event of response.body) {
    assert.ok(event);
  }
  emit('public-host-model-accounting', {
    path: 'createRuntimeHostCapabilityProvider -> createActiveRuntimeModelPorts -> runtime.model.stream',
    responseStatus: response.status,
    sends,
    calls,
    staged,
    appended,
    settled,
    accountingOwner: 'none mounted at public host model port',
  });
  assert.equal(sends, 1);
  assert.deepEqual(calls, [{ model: 'm', signal: true, hasInvocation: false, streamTimeoutMs: 1234 }]);
  assert.equal(staged, 0);
  assert.equal(appended, 0);
  assert.equal(settled, 0);
}

async function invocationStorageRestartDedup() {
  const storageRoot = await mkdtemp(join(tmpdir(), 'pilotdeck-invocation-restart-'));
  const record = {
    workspaceId: 'workspace', sessionId: 'session', turnId: 'turn', runId: 'run',
    logicalCallId: 'call', caller: 'agent', requestLogId: 'request-log', requestId: 'request',
    attempt: 1, provider: 'test', protocol: 'openai', model: 'test-model', stream: true,
    requestBody: '{}', responseBody: '{}', requestBytes: 2, responseBytes: 2,
    outcome: 'success', responseComplete: true,
    startedAt: new Date(0).toISOString(), completedAt: new Date(0).toISOString(),
  };
  try {
    const firstProcessSink = new JsonlInvocationLogSink({ root: storageRoot });
    firstProcessSink.stage(record);
    await firstProcessSink.append(record);
    const restartedProcessSink = new JsonlInvocationLogSink({ root: storageRoot });
    restartedProcessSink.stage(record);
    await restartedProcessSink.append(record);
    const path = join(storageRoot, 'workspaces', 'workspace', 'sessions', 'session', 'llm', 'invocations.jsonl');
    const lines = (await readFile(path, 'utf8')).trim().split('\n').filter(Boolean);
    const pending = await readdir(join(storageRoot, 'workspaces', 'workspace', 'sessions', 'session', 'llm', '.pending'));
    emit('invocation-storage-restart-dedup', {
      lines: lines.length,
      requestLogIds: lines.map(line => JSON.parse(line).requestLogId),
      pending,
    });
    assert.equal(lines.length, 2);
    assert.deepEqual(lines.map(line => JSON.parse(line).requestLogId), ['request-log', 'request-log']);
  } finally {
    await rm(storageRoot, { recursive: true, force: true });
  }
}

async function sidecarDeliveryChainCleanup() {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = [];
  let buffered = '';
  output.on('data', chunk => {
    buffered += String(chunk);
    for (const line of buffered.split('\n').slice(0, -1)) if (line.trim()) lines.push(JSON.parse(line));
    buffered = buffered.slice(buffered.lastIndexOf('\n') + 1);
  });
  const completed = (sessionId, turnId) => ({ result: {
    type: 'success', sessionId, turnId, stopReason: 'completed', usage: {}, permissionDenials: [],
    turns: 1, startedAt: '2026-10-17T00:00:00.000Z', completedAt: '2026-10-17T00:00:00.001Z',
  }, messages: [] });
  const server = new AgentLoopSidecarServer(() => ({
    loop: { async *run(input) { return completed(input.turn.sessionId, input.turn.turnId); } },
    input: {},
  }));
  const serving = server.serve(input, output);
  input.write(JSON.stringify({ kind: 'request', messageId: 'cleanup-hello', method: 'hello', payload: {} }) + '\n');
  input.write(JSON.stringify({ kind: 'request', messageId: 'cleanup-capabilities', method: 'capabilities', payload: {} }) + '\n');
  await new Promise(resolve => setTimeout(resolve, 5));
  for (let index = 0; index < 3; index++) {
    input.write(JSON.stringify({ kind: 'request', messageId: `cleanup-execute-${index}`, method: 'execute',
      runId: `cleanup-run-${index}`, operationId: `cleanup-operation-${index}`, requestId: `cleanup-request-${index}`, payload: {} }) + '\n');
    const deadline = Date.now() + 1000;
    while (!lines.some(message => message.kind === 'event' && message.final === true && message.operationId === `cleanup-operation-${index}`)) {
      if (Date.now() > deadline) throw new Error(`Timed out waiting for cleanup stream ${index}`);
      await new Promise(resolve => setTimeout(resolve, 1));
    }
  }
  input.end();
  await serving;
  const deliveryChains = server.streamDeliveryChains?.size ?? -1;
  const streamConnections = server.streamConnections?.size ?? -1;
  emit('sidecar-delivery-chain-cleanup', { streams: 3, terminalEvents: lines.filter(message => message.kind === 'event' && message.final === true).length,
    deliveryChains, streamConnections, serveReturned: true, serverDisposeMethod: typeof server.dispose === 'function',
    replayCleanup: 'serve finally detaches connections but delivery chain map retains terminal streams' });
  assert.equal(deliveryChains, 3);
  assert.equal(streamConnections, 0);
  assert.equal(typeof server.dispose, 'undefined');
}

async function autoCompactionCancellation() {
  const controller = new AbortController();
  const tokenBudget = new TokenBudgetManager();
  let evaluations = 0;
  const summary = new CompactionEngine({
    provider: 'p',
    model_: 'm',
    tokenBudget,
    model: {
      async *stream() {
        yield { type: 'text_delta', text: '## Objective\nLate summary\n\n## Files And Artifacts\nNone.' };
        controller.abort('cancel-during-summary');
        yield { type: 'message_end', finishReason: 'stop' };
      },
    },
  });
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: summary,
    maxContextTokens: 100,
  });
  const messages = Array.from({ length: 12 }, (_, index) => ({
    role: 'user',
    content: [{ type: 'text', text: `history-${index} `.repeat(80) }],
  }));
  const result = await runtime.tryAutoCompact({
    messages,
    abortSignal: controller.signal,
    budgetEvaluator: candidate => Promise.resolve(
      tokenBudget.snapshotFromTokens(evaluations++ === 0 ? 95 : 50, 100),
    ),
  });
  const hasLateSummary = result.type === 'compacted'
    && result.messages.some(message => message.content.some(block =>
      block.type === 'text' && block.text.includes('Late summary')));
  emit('auto-compaction-cancellation', {
    aborted: controller.signal.aborted,
    resultType: result.type,
    tier: result.type === 'compacted' ? result.tier : undefined,
    summaryGenerated: result.type === 'compacted' ? result.result?.summaryGenerated : undefined,
    hasLateSummary,
    evaluations,
  });
  assert.equal(controller.signal.aborted, true);
  assert.equal(result.type, 'compacted');
  assert.equal(result.type === 'compacted' && result.result?.summaryGenerated, true);
  assert.equal(hasLateSummary, true);
}

async function contextSourceProjection() {
  const storageRoot = await mkdtemp(join(tmpdir(), 'C-context-source-'));
  const instructionPath = join(storageRoot, 'PILOTDECK.md');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(instructionPath, 'Project instruction marker.', 'utf8');
  const controller = new AbortController();
  const contributions = new PromptContributionRegistry({ name: 'C-source-probe' });
  contributions.registerSection({ name: 'section', order: 10, text: 'section={{model}}' });
  contributions.registerRuntimeContext({ name: 'runtime', order: 10, text: 'runtime={{turn_id}}' });
  contributions.registerVariable('probe', () => 'variable-value');
  const memoryCalls = [];
  const runtime = new DefaultContextRuntime({
    promptContributions: contributions,
    memoryResolver: {
      async retrieve(input) {
        memoryCalls.push({ query: input.query, signal: input.signal.aborted });
        return { systemContext: 'memory marker', diagnostics: [] };
      },
      async captureTurn() {},
    },
    instructionDiscovery: new InstructionDiscovery(storageRoot, storageRoot, storageRoot),
    projectRoot: storageRoot,
    now: () => new Date('2026-10-17T00:00:00.000Z'),
  });
  const input = {
    sessionId: 'source-session', turnId: 'source-turn', cwd: storageRoot,
    provider: 'p', model: 'm', protocol: 'openai', supportsPromptCache: false,
    permissionMode: 'default', runMode: 'agent', additionalWorkingDirectories: [],
    messages: [{ role: 'user', content: [{ type: 'text', text: 'source request' }] }],
    tools: [{ name: 'probe_tool', description: 'probe', inputSchema: { type: 'object' } }],
    abortSignal: controller.signal,
  };
  const prepared = await runtime.prepareForModel(input);
  const markers = JSON.stringify({
    messages: prepared.messages,
    systemPrompt: prepared.systemPrompt,
    tools: prepared.tools,
    materialization: prepared.materialization,
  });
  assert.match(markers, /section=m/);
  assert.match(markers, /runtime=source-turn/);
  assert.match(markers, /memory marker/);
  assert.match(markers, /Project instruction marker/);
  assert.equal(prepared.tools[0].name, 'probe_tool');
  const beforeAbort = JSON.stringify(prepared);
  const duringMemoryController = new AbortController();
  let memoryStarted = false;
  const cancelRuntime = new DefaultContextRuntime({
    promptContributions: contributions,
    memoryResolver: {
      async retrieve(input) {
        memoryStarted = true;
        duringMemoryController.abort('source-probe-cancel');
        return { systemContext: 'late memory marker', diagnostics: [] };
      },
      async captureTurn() {},
    },
    now: () => new Date('2026-10-17T00:00:00.000Z'),
  });
  const canceled = await cancelRuntime.prepareForModel({ ...input, abortSignal: duringMemoryController.signal });
  assert.equal(memoryStarted, true);
  assert.equal(duringMemoryController.signal.aborted, true);
  assert.equal(JSON.stringify(canceled.messages), JSON.stringify(input.messages));
  assert.equal(beforeAbort.includes('source request'), true);
  emit('context-source-projection', {
    contributionGeneration: prepared.materialization?.promptGeneration,
    runtimeContexts: prepared.materialization?.runtimeContexts?.map(context => context.name),
    instructionLayers: prepared.materialization?.instructionLayers?.map(layer => layer.path),
    toolNames: prepared.tools.map(tool => tool.name),
    memoryCalls,
    cancellation: { memoryStarted, signalAborted: duringMemoryController.signal.aborted, returnedOriginalMessages: true },
    canceledMessages: canceled.messages.length,
    contextStoreMutation: 'not-applicable: prepareForModel receives immutable message snapshots',
  });
  await rm(storageRoot, { recursive: true, force: true });
}

async function unusedPort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

const probes = { 'prepared-generation': preparedGeneration, 'close-failure': closeFailure,
  'prepared-generation-real': preparedGenerationReal,
  'retry-calibration-real': retryCalibrationReal,
  'materialize-cancellation': materializeCancellation,
  'materialize-dispatcher-cancellation': materializeDispatcherCancellation,
  'budget-cancellation': budgetCancellation,
  'terminal-reentry': terminalReentry, 'judge-accounting': judgeAccounting,
  'request-projection': requestProjection, 'judge-cancellation': judgeCancellation, 'expired-deadline': expiredDeadline,
  'trace-roundtrip': traceRoundtrip,
  'auxiliary-accounting': auxiliaryAccounting, 'retry-calibration': retryCalibration,
  'post-turn-model-accounting': postTurnModelAccounting,
  'public-host-model-accounting': publicHostModelAccounting,
  'invocation-storage-restart-dedup': invocationStorageRestartDedup,
  'sidecar-delivery-chain-cleanup': sidecarDeliveryChainCleanup,
  'auto-compaction-cancellation': autoCompactionCancellation,
  'context-source-projection': contextSourceProjection,
  stdio: () => childRetryAccounting('stdio'), tcp: () => childRetryAccounting('tcp') };
const selected = process.argv.slice(2);
const defaultProbes = Object.keys(probes).filter(name => !name.endsWith('-real'));
for (const name of selected.length ? selected : defaultProbes) {
  assert.equal(typeof probes[name], 'function', `Unknown probe: ${name}`);
  await probes[name]();
}
