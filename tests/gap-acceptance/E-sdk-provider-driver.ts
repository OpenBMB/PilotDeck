import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { once } from "node:events";
import { channel } from "node:diagnostics_channel";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { createPilotDeckClient, experimentalEntities } from "../../packages/sdk/src/index.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { createModelRuntime, type ModelRuntime, type ModelProtocol } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createProjectId, resolveProjectStorageId, resolvePilotHome } from "../../src/pilot/paths.js";
import { JsonlInvocationLogSink, type InvocationLogRecord } from "../../src/storage/invocationStorage.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { queryRuntimeTrace } from "../../src/agent/runtime/observation/TraceStore.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { requireLiveAuthorization, type LiveAuthorization, type ProviderAttempt } from "./C-provider-contract.js";
import type { M1BatchAdmission } from "./C-M1-batch-admission.js";

export type ProviderSource = {
  mode: "fixture" | "live";
  provider: string; model: string; url: string; apiKey: string;
  protocol?: ModelProtocol; timeoutMs?: number;
  fetch: typeof fetch;
  maxRequests: number; maxOutputTokensPerRequest: number;
  authorization?: LiveAuthorization;
  batchAdmission?: M1BatchAdmission;
  // A live host must supply a conservative count for the exact encoded body before sending.
  inputTokenUpperBound?: (body: unknown) => Promise<number>;
  cancelAtFirstContent?: boolean;
  executionProviderFactory?: (sessionsRoot: string) => SessionExecutionProvider;
};

export function redactProviderEvidence<T>(value: T, source: Pick<ProviderSource, "apiKey" | "url">): T {
  return JSON.parse(JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== "string") return item;
    for (const secret of [source.apiKey, source.url]) if (secret) item = (item as string).split(secret).join("[redacted]");
    return item;
  })) as T;
}

let driverTail: Promise<unknown> = Promise.resolve();
export async function withPilotHome<T>(home: string, work: () => Promise<T>): Promise<T> {
  const previous = process.env.PILOT_HOME;
  process.env.PILOT_HOME = home;
  try { return await work(); }
  finally { if (previous === undefined) delete process.env.PILOT_HOME; else process.env.PILOT_HOME = previous; }
}

export function runProviderDriver(source: ProviderSource, scenario: "text" | "tool" | "cancel") {
  const pending = driverTail.catch(() => {}).then(async () => {
    const root = await mkdtemp(join(tmpdir(), `E-provider-${scenario}-`));
    const sharedStats = join(resolvePilotHome(), "router", "stats.jsonl");
    return withPilotHome(join(root, "home"), async () => {
      const previousFetch = globalThis.fetch;
      try { return await runIsolatedProviderDriver(source, scenario, root, sharedStats); }
      finally {
        globalThis.fetch = previousFetch;
        if (source.mode === "live") {
          await rm(join(root, "pilotdeck.yaml"), { force: true });
          await rm(join(root, "home", "pilotdeck.yaml"), { force: true });
        }
      }
    });
  });
  driverTail = pending;
  return pending.catch(error => { source.batchAdmission?.stop(); throw error; });
}

async function runIsolatedProviderDriver(source: ProviderSource, scenario: "text" | "tool" | "cancel", root: string, sharedStats: string) {
  const authorization = requireLiveAuthorization(source.mode, source.authorization);
  if (authorization) {
    assert.ok(source.protocol, "live requires explicit provider protocol");
    assert.ok(source.batchAdmission, "live requires one shared M1 batch admission");
    assert.deepEqual(source.batchAdmission.authorization, authorization);
    assert.equal(source.provider, authorization.provider); assert.equal(source.model, authorization.model);
    assert.ok(source.inputTokenUpperBound, "live requires exact-body input admission; no implicit count request");
    assert.ok(source.maxRequests <= authorization.maxRequests);
    assert.ok(source.maxOutputTokensPerRequest <= authorization.maxOutputTokensPerRequest);
  }
  const home = join(root, "home"); const storage = { root: join(root, "audit") };
  await mkdir(join(home, "projects", createProjectId(root)), { recursive: true });
  await writeFile(join(home, "projects", createProjectId(root), ".cwd"), root);
  const statsPath = join(root, "router", "stats.json");
  const provider = { protocol: source.protocol ?? "openai", url: source.url, apiKey: source.apiKey,
    timeoutMs: source.timeoutMs ?? 45000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    models: { [source.model]: { capabilities: { supportsToolUse: true, supportsStreaming: true } } } };
  const config = { schemaVersion: 1, agent: { model: `${source.provider}/${source.model}`, maxContextTokens: 32768,
    maxOutputTokens: source.maxOutputTokensPerRequest },
    router: { enabled: true, tokenSaver: { enabled: false }, autoOrchestrate: { enabled: false },
      zeroUsageRetry: { enabled: false }, stats: { enabled: true, filePath: statsPath } },
    extension: { builtinPluginsEnabled: { funasr: false } }, model: { providers: { [source.provider]: provider } } };
  await writeFile(join(root, "pilotdeck.yaml"), JSON.stringify(config), { mode: 0o600 });
  await writeFile(join(home, "pilotdeck.yaml"), JSON.stringify(config), { mode: 0o600 });
  const context = new AsyncLocalStorage<{ staged?: InvocationLogRecord }>();
  const diskSink = new JsonlInvocationLogSink(storage);
  const rawSends: InvocationLogRecord[] = []; const terminals: InvocationLogRecord[] = [];
  const facts = new Map<string, ProviderAttempt>();
  let admittedInput = 0; let reservedOutput = 0;
  const cancellation = { firstContent: false, originalSignalAborted: false, readerCancelCalls: 0,
    readerCancelSettled: 0, readerReleaseCalls: 0, socketObserved: false, socketClosed: false };
  let abortFirstContent: (() => void) | undefined;
  const deadline = { timeoutMs: source.timeoutMs ?? 45000, expired: false, signalAborted: false };
  const sockets = new Set<{ once(event: string, listener: () => void): unknown; off(event: string, listener: () => void): unknown }>();
  const onSocketClose = () => { cancellation.socketClosed = true; };
  const headersChannel = channel("undici:client:sendHeaders");
  const onHeaders = (message: unknown) => {
    const item = message as { request?: { origin?: string }; socket?: { once(event: string, listener: () => void): unknown; off(event: string, listener: () => void): unknown } };
    if (String(item.request?.origin) !== new URL(source.url).origin || !item.socket) return;
    cancellation.socketObserved = true;
    if (!sockets.has(item.socket)) { sockets.add(item.socket); item.socket.once("close", onSocketClose); }
  };
  if (source.cancelAtFirstContent) headersChannel.subscribe(onHeaders);
  const monitoredFetch: typeof fetch = async (url, init) => {
      const staged = context.getStore()?.staged; assert.ok(staged, "actual send has no original staged attempt");
      assert.ok(rawSends.length < source.maxRequests, "request cap reached before transport");
      const body = JSON.parse(String(init?.body));
      if (authorization) {
        const upper = await source.inputTokenUpperBound!(body);
        assert.ok(Number.isSafeInteger(upper) && upper >= 0);
        assert.ok(admittedInput + upper <= authorization.maxInputTokens, "input admission exhausted");
        assert.ok(reservedOutput + source.maxOutputTokensPerRequest <= authorization.maxOutputTokens, "output reserve exhausted");
        source.batchAdmission!.admit(scenario, source, upper, source.maxOutputTokensPerRequest);
        admittedInput += upper; reservedOutput += source.maxOutputTokensPerRequest;
      }
      assert.ok((body.max_tokens ?? body.max_completion_tokens ?? body.generationConfig?.maxOutputTokens) <= source.maxOutputTokensPerRequest);
      rawSends.push(structuredClone(staged));
      try {
        const response = await source.fetch(url, init);
        if (source.cancelAtFirstContent && response.body) {
          const body = response.body;
          const getReader = body.getReader.bind(body);
          Object.defineProperty(body, "getReader", { value: () => {
            const reader = getReader();
            const cancel = reader.cancel.bind(reader); const release = reader.releaseLock.bind(reader);
            reader.cancel = async reason => { cancellation.readerCancelCalls++; try { return await cancel(reason); }
              finally { cancellation.readerCancelSettled++; } };
            reader.releaseLock = () => { cancellation.readerReleaseCalls++; release(); };
            return reader;
          } });
        }
        return response;
      }
      catch (error) { source.batchAdmission?.stop(); throw error; }
    };
  if (source.protocol === "google") globalThis.fetch = monitoredFetch;
  const native = createModelRuntime(parseModelConfig(config.model), { retryPolicy: { decide: () => ({ maxRetries: 0, delayMs: 0 }) },
    fetch: monitoredFetch });
  const model: ModelRuntime = { ...native,
    async *stream(request, options) {
      const state = {};
      const controller = new AbortController();
      const timer = setTimeout(() => {
        deadline.expired = true;
        controller.abort(new DOMException("E provider operation deadline exceeded", "TimeoutError"));
      }, deadline.timeoutMs);
      const signal = options?.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal;
      const iterator = context.run(state, () => native.stream(request, { ...options,
        signal,
        onTransportAccounting(attempts) {
          for (const item of attempts) facts.set(item.attemptId, {
            invocationId: options!.invocation!.context.logicalCallId, attemptId: item.attemptId,
            provider: item.provider, model: item.model, status: item.status,
            responseComplete: terminals.find(row => row.requestId === item.attemptId)?.responseComplete ?? false,
            usage: item.usage ?? {}, usageSource: item.usageSource,
          });
          options?.onTransportAccounting?.(attempts);
        } })[Symbol.asyncIterator]());
      try { while (true) {
        const next = await context.run(state, () => iterator.next()); if (next.done) break;
        if (source.cancelAtFirstContent && next.value.type === "text_delta" && next.value.text && !cancellation.firstContent) {
          cancellation.firstContent = true;
          const signal = options?.signal;
          const aborted = signal?.aborted ? Promise.resolve() : new Promise<void>(resolve => {
            signal?.addEventListener("abort", () => resolve(), { once: true });
          });
          abortFirstContent!();
          await aborted;
          cancellation.originalSignalAborted = signal?.aborted === true;
        }
        yield next.value;
      } } finally {
        clearTimeout(timer); deadline.signalAborted ||= signal.aborted;
        await context.run(state, () => iterator.return?.());
      }
    },
  };
  let reads = 0; let workspace = "";
  const sessionsRoot = join(root, "execution");
  await mkdir(sessionsRoot, { recursive: true });
  const executionProvider: SessionExecutionProvider = source.executionProviderFactory?.(sessionsRoot) ?? {
    id: "E-provider-node", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      await mkdir(binding.storage.workspace, { recursive: true });
      const world = createNodeExecutionWorldBundle({ projectRoot: binding.storage.workspace, sandboxMode: "danger-full-access" });
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: binding.storage.workspace, world, stop: () => world.dispose(), dispose: () => world.dispose() };
    }, async dispose() {},
  };
  const execution = { providerId: executionProvider.id, bindings: [] as TrustedSessionBinding[], stopCalls: 0, handleDisposeCalls: 0, providerDisposeCalls: 0 };
  const local = createLocalGateway({ projectRoot: root, pilotHome: home, fallbackProjectRoot: root,
    permissionMode: "bypassPermissions", __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: "acceptance-disabled-title", generate: async () => null }),
    env: { PILOT_HOME: home, PILOTDECK_STORAGE_ROOT: storage.root, PILOTDECK_TELEMETRY_DISABLED: "1" },
    invocationLogSink: {
      stage(record) { diskSink.stage(record); const active = context.getStore(); assert.ok(active); active.staged = structuredClone(record); },
      async append(record) { terminals.push(structuredClone(record)); await diskSink.append(record); },
    },
    sessionExecutionStorageRoot: sessionsRoot,
    sessionExecutionProvider: { ...executionProvider, id: executionProvider.id, contractVersion: executionProvider.contractVersion,
      probe: () => executionProvider.probe(),
      async createSession(binding) {
        execution.bindings.push(structuredClone(binding)); workspace = binding.storage.workspace;
        const handle = await executionProvider.createSession(binding); const nativeWorld = handle.world;
        try { await nativeWorld.fs.writeText(join(workspace, "input.txt"), "fixed natural tool input\n", { workspaceRoot: workspace }); }
        catch (error) { await handle.dispose(); throw error; }
        const world = { ...nativeWorld, fs: { ...nativeWorld.fs,
          async readFileInRange(...args: Parameters<typeof nativeWorld.fs.readFileInRange>) { reads++; return nativeWorld.fs.readFileInRange(...args); } } };
        return { ...handle, world,
          async stop(reason) { execution.stopCalls++; await handle.stop(reason); },
          async dispose() { execution.handleDisposeCalls++; await handle.dispose(); } };
      }, async dispose() { execution.providerDisposeCalls++; await executionProvider.dispose(); },
    },
  });
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  server.on("connection", socket => new GatewayWsConnection({
    onMessage: handler => socket.on("message", data => handler(data.toString())), onClose: handler => socket.on("close", handler),
    sendText: message => socket.send(message), close: (code, reason) => socket.close(code, reason),
  }, { token: "fixture", serverVersion: "S1-source-overlay", gateway: local.gateway }));
  await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address !== "string");
  const url = `ws://127.0.0.1:${address.port}`;
  const client = createPilotDeckClient({ gatewayUrl: url, authToken: "fixture", projectKey: root, cwd: root });
  const entityTransport = new GatewayTransport({ url, token: "fixture" });
  let cold: TokenStatsCollector | undefined;
  try {
    const session = await client.sessions.create();
    const run = client.runs.start({ sessionId: session.id, runId: `E-provider-${scenario}`,
      input: { type: "text", text: scenario === "tool" ? "Read input.txt with read_file once and report it." : "Reply with a short fixed text." },
      options: { tools: ["read_file"], maxTurns: 3, includePartialMessages: true } });
    const events: any[] = []; let aborting: Promise<unknown> | undefined;
    abortFirstContent = () => { aborting ??= client.runs.abort({ sessionId: session.id, runId: run.id, reason: "E-first-content-cancel" }); };
    for await (const event of run.events()) {
      events.push(event);
      if (scenario === "cancel" && !source.cancelAtFirstContent && !aborting && event.type === "assistant.message" && event.text) {
        aborting = client.runs.abort({ sessionId: session.id, runId: run.id, reason: "E-explicit-cancel" });
      }
    }
    await aborting; const result = await run.result();
    assert.equal(result.status, scenario === "cancel" ? "aborted" : "completed");
    if (scenario === "tool") { assert.equal(reads, 1); assert.equal(events.filter(e => e.type === "tool.completed").length, 1); }
    const runtime = local.registry.resolve(root);
    const stats = runtime.router.stats.readEntityJournal!().lines.filter(Boolean).map(line => JSON.parse(line)).filter(row => row.sessionId === session.id);
    const entities = experimentalEntities(entityTransport);
    const sdkPage = await entities.query({ projectId: root, sessionId: session.id, entityType: "model.attempt", sourceId: "model.attempt", limit: 1000 });
    const sdkRows = sdkPage.records.map(row => (row.data as unknown as { accounting?: unknown }).accounting);
    const nativeHistory = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: home, sessionId: session.id });
    const trace = await queryRuntimeTrace(storage, { workspaceId: resolveProjectStorageId(root, home), sessionId: session.id });
    const sends = rawSends.map(row => { const fact = facts.get(row.requestId); assert.ok(fact); return fact; });
    assert.equal(rawSends.length, source.maxRequests, "scenario expected send count differs; never retry to fix it");
    assert.equal(stats.length, rawSends.length); assert.equal(sdkRows.length, rawSends.length);
    const before = rawSends.length;
    await client.runs.result({ sessionId: session.id, runId: run.id, projectKey: root });
    assert.equal(rawSends.length, before);
    await client.sessions.close(session.id); await local.dispose();
    cold = new TokenStatsCollector({ enabled: true, filePath: join(home, "router", "stats.json") });
    const durable = cold.readEntityJournal().lines.filter(Boolean).map(line => JSON.parse(line)).filter(row => row.sessionId === session.id);
    assert.deepEqual(durable, stats);
    const temporaryStats = join(home, "router", "stats.jsonl");
    assert.ok((await readFile(temporaryStats, "utf8")).includes(root));
    let sharedText = "";
    try { sharedText = await readFile(sharedStats, "utf8"); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    assert.equal(sharedText.includes(root), false, "this unique project must never appear in shared stats");
    if (source.cancelAtFirstContent && cancellation.socketObserved && !cancellation.socketClosed) {
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 1000);
        timer.unref();
        for (const socket of sockets) socket.once("close", () => { clearTimeout(timer); resolve(); });
      });
    }
    const artifact = { root, mode: source.mode, protocol: provider.protocol, scenario, session, result, events, reads, workspace, rawSends, terminals, sends,
      trace, stats, durable, sdkPage, sdkRows, nativeHistory, admittedInput, reservedOutput,
      isolation: { temporaryStats, sharedStats, uniqueProject: root, sharedContainsProject: false },
      batchAdmission: source.batchAdmission?.snapshot(),
      cancellation, deadline, execution,
      limits: "request cap and per-request output setting enforced; live exact-body input admission required; no universal bill/cost guarantee" };
    await mkdir(process.env.E_ACCEPTANCE_EVIDENCE!, { recursive: true });
    const output = source.mode === "live" ? redactProviderEvidence(artifact, source) : artifact;
    await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, `E-sdk-provider-${scenario}.json`), JSON.stringify(output, null, 2));
    return output;
  } catch (error) {
    source.batchAdmission?.stop();
    try {
      const failure = { root, mode: source.mode, protocol: provider.protocol, scenario, reads, workspace,
        rawSends, terminals, sends: [...facts.values()], admittedInput, reservedOutput, cancellation, deadline, execution,
        batchAdmission: source.batchAdmission?.snapshot(),
        failure: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { value: String(error) } };
      const output = source.mode === "live" ? redactProviderEvidence(failure, source) : failure;
      await mkdir(process.env.E_ACCEPTANCE_EVIDENCE!, { recursive: true });
      await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, `E-sdk-provider-${scenario}-failure.json`), JSON.stringify(output, null, 2));
    } catch { /* Evidence failure must not replace the original driver error. */ }
    throw error;
  } finally {
    headersChannel.unsubscribe(onHeaders);
    for (const socket of sockets) socket.off("close", onSocketClose);
    cold?.dispose(); await client.close(); entityTransport.close();
    for (const socket of server.clients) socket.terminate();
    await new Promise<void>(done => server.close(() => done())); await local.dispose();
  }
}
