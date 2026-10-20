import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm, readFile, readdir, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, request, type IncomingMessage } from "node:http";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { handlePublicHostHttpRequest } from "../../src/composition/publicHostHttpTransport.js";
import type { CanonicalModelEvent } from "../../src/model/protocol/canonical.js";
import { invocationLogPath } from "../../src/storage/invocationStorage.js";
import { ModelProviderError } from "../../src/model/protocol/errors.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}
const principal = { pilotDeckUserId: "pilot", tenantId: "tenant", actorUserId: "actor" };
const input = { requestId: "same-client-request", modelId: "p/selected", request: {
  provider: "p", model: "selected", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
} };
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
async function artifact(name: string, facts: unknown) {
  const directory = new URL("../../docs/plan/phase-1/E-artifacts/public-model-operation/", import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL(`${name}.json`, directory), JSON.stringify(facts, null, 2));
}

async function fixture(t: { after(fn: () => void | Promise<unknown>): void }, blocked = false, failAdmission = false, routerEnabled = true,
  failure?: "provider-error" | "timeout") {
  const root = await mkdtemp(join(tmpdir(), "E-public-operation-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: p/selected", "extension:", "  builtinPluginsEnabled:", "    funasr: false",
    "model:", "  providers:", "    p:", "      protocol: openai", "      url: https://example.test/v1", "      apiKey: fixture",
    "      models:", "        selected:", "          capabilities:", `            supportsStreaming: ${failure === "timeout"}`,
    "router:", `  enabled: ${routerEnabled}`, "  tokenSaver:", "    enabled: false", "  zeroUsageRetry:", "    enabled: false", "  stats:", "    enabled: true", "",
  ].join("\n"));
  const entered = gate(), aborted = gate(), release = gate();
  const sessions: string[] = [];
  let sends = 0, fetchSignal: AbortSignal | undefined;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, "audit") },
    nativeSessionStorage: {
      getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
      createSessionStorage: value => {
        sessions.push(value.sessionId);
        if (failAdmission) throw new Error("original native admission unavailable");
        return createAgentProjectSessionStorage(value);
      },
    },
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
      sends++;
      const sent = JSON.parse(String(init?.body));
      assert.equal(sent.model, "selected");
      assert.match(JSON.stringify(sent.messages), /hello/);
      fetchSignal = init?.signal ?? undefined;
      if (failure === "provider-error") return new Response(JSON.stringify({ error: {
        type: "authentication_error", code: "invalid_api_key", message: "original provider rejected fixture credential",
      } }), { status: 401, headers: { "content-type": "application/json" } });
      const payload = JSON.stringify({ choices: [{ message: { role: "assistant", content: "public result" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6, cost: 0.125 } });
      if (!blocked) return new Response(payload, { headers: { "content-type": "application/json" } });
      fetchSignal?.addEventListener("abort", () => aborted.open(), { once: true });
      let cancelled = false;
      return new Response(new ReadableStream({
        async pull(controller) {
          entered.open(); await release.promise;
          if (!cancelled) { controller.enqueue(new TextEncoder().encode(payload)); controller.close(); }
        },
        async cancel() { cancelled = true; aborted.open(); await release.promise; },
      }, { highWaterMark: 0 }), { headers: { "content-type": "application/json" } });
    } }),
  });
  t.after(async () => { release.open(); await local.dispose(); });
  const provider = local.getPublicHostCapabilities();
  const call = (operation = "model_stream", raw = input) => provider.call(operation, raw, { principal });
  const history = async (sessionId: string) => {
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    try { return await cold.restore(); } finally { await cold.dispose(); }
  };
  return { root, local, provider, call, history, sessions, entered, aborted, release, sends: () => sends, signal: () => fetchSignal };
}

test("P25 native public prepare and stream preserve response and cold original accounting", { timeout: 20_000 }, async t => {
  const f = await fixture(t);
  const runtime = f.local.registry.resolve();
  const prepared = await f.call("model_prepare");
  assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
  assert.equal(f.sends(), 0);
  assert.equal(runtime.sessionLeases, 0);
  assert.equal((prepared.body as typeof input).requestId, input.requestId);
  const prepareHistory = await f.history(f.sessions[0]!);
  const prepareFacts = prepareHistory.entries.filter(entry => entry.type === "model_invocation_settled");
  assert.equal(prepareFacts.length, 1);
  assert.deepEqual(prepareFacts[0]!.accounting.attempts, []);
  for (let count = 0; count < 2; count++) {
    const mutable = structuredClone(input);
    const response = await f.call("model_stream", mutable);
    mutable.request.messages[0]!.content[0]!.text = "mutated after preflight";
    assert.equal(response.status, 200);
    assert.equal(response.headers?.["x-pilotdeck-model-id"], "selected");
    const events: CanonicalModelEvent[] = [];
    for await (const event of response.body as AsyncIterable<CanonicalModelEvent>) events.push(event);
    assert.match(JSON.stringify(events), /public result/);
  }
  assert.equal(f.sends(), 2);
  assert.equal(new Set(f.sessions).size, 3, "same client requestId admits distinct HTTP operations");
  assert.equal(runtime.sessionLeases, 0);
  const evidence = [];
  for (const sessionId of f.sessions.slice(1)) {
    const stored = await f.history(sessionId);
    const metadata = stored.entries.find(entry => entry.type === "session_metadata");
    assert.ok(metadata && metadata.type === "session_metadata");
    assert.deepEqual(metadata.metadata.publicModelAdmission?.principal, principal);
    assert.equal(metadata.metadata.publicModelAdmission?.requestId, input.requestId);
    const facts = stored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(facts.length, 1);
    const fact = facts[0]!;
    assert.equal(fact.accounting.knownCostUsd, 0.125);
    assert.equal(fact.accounting.attempts.length, 1);
    const rows = runtime.router.stats.sessionSnapshot!(sessionId)!.requestLog;
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.invocationId, fact.invocationId);
    const raw = await readFile(invocationLogPath({ root: join(f.root, "audit") }, f.root, sessionId), "utf8");
    const audit = raw.trim().split("\n").map(line => JSON.parse(line));
    assert.equal(audit.length, 1);
    assert.equal(audit[0].logicalCallId, fact.invocationId);
    assert.equal(audit[0].caller, "public_model");
    assert.equal(audit[0].purpose, "model_stream");
    assert.equal(audit[0].outcome, "success");
    evidence.push({ stored, rows, audit });
    const cold = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId });
    try {
      await cold.restore();
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!({ sessionId, turnId: fact.turnId,
        runId: fact.runId, operationId: fact.operationId, invocationId: fact.invocationId }), { state: "settled", accounting: fact.accounting });
    } finally { await cold.dispose(); }
  }
  await artifact("success", { boundary: "default native root/ModelRuntime parser; fixture fetch", prepareHistory, evidence, sends: f.sends() });
});

for (const failure of ["provider-error", "timeout"] as const) {
  test(`P25 increment default root ${failure} preserves original failure accounting and terminal`, { timeout: 20_000 }, async t => {
    const f = await fixture(t, failure === "timeout", false, true, failure);
    const runtime = f.local.registry.resolve();
    const timeoutMs = 80;
    const response = await f.provider.call("model_stream", { ...input,
      ...(failure === "timeout" ? { budget: { timeoutMs } } : {}),
    }, { principal });
    assert.equal(response.status, 200);
    const events: CanonicalModelEvent[] = [];
    let original: unknown;
    let finished = false;
    const startedAt = Date.now();
    const consuming = (async () => {
      try { for await (const event of response.body as AsyncIterable<CanonicalModelEvent>) events.push(event); }
      catch (error) { original = error; }
      finally { finished = true; }
    })();
    if (failure === "timeout") {
      await f.entered.promise;
      await f.aborted.promise;
      assert.ok(Date.now() - startedAt >= timeoutMs - 10, "public budget timer actually elapsed without caller abort");
      assert.equal(finished, false, "timeout must await the actual body cancel gate");
      assert.equal(runtime.sessionLeases, 1);
      assert.notEqual(runtime.runtimeState, "disposed");
      assert.equal(runtime.publicModelAbort.signal.aborted, false, "generation cancellation did not trigger this timeout");
      f.release.open();
    }
    await consuming;
    if (failure === "provider-error") {
      assert.ok(original instanceof ModelProviderError);
      assert.equal(original.error.code, "invalid_api_key");
      assert.equal(original.error.status, 401);
      assert.equal(original.error.retryable, false);
      assert.match(original.error.message, /original provider rejected fixture credential/);
    } else {
      const error = events.find(event => event.type === "error");
      assert.ok(error && error.type === "error");
      assert.equal(error.error.code, "RESULT_UNKNOWN");
      assert.equal((error.error.raw as { code: string }).code, "timeout");
      assert.equal(error.error.retryable, false);
      assert.match(error.error.message, /80ms/);
    }
    assert.equal(runtime.sessionLeases, 0);
    assert.equal(f.sessions.length, 1);
    assert.equal(f.sends(), 1);
    const stored = await f.history(f.sessions[0]!);
    const facts = stored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(facts.length, 1);
    const fact = facts[0]!;
    assert.equal(fact.accounting.attempts.length, 1);
    const attempt = fact.accounting.attempts[0]!;
    assert.equal(attempt.status, "failed");
    assert.equal(attempt.usageSource, "unknown");
    assert.equal(attempt.costSource, "unknown");
    assert.equal(attempt.usage, undefined);
    assert.equal(attempt.costUsd, undefined);
    assert.equal(fact.accounting.completeness?.unknownUsageCount, 1);
    assert.equal(fact.accounting.completeness?.unknownCostCount, 1);
    const audit = (await readFile(invocationLogPath({ root: join(f.root, "audit") }, f.root, fact.sessionId), "utf8"))
      .trim().split("\n").map(line => JSON.parse(line));
    assert.equal(audit.length, 1);
    assert.equal(audit[0].logicalCallId, fact.invocationId);
    assert.equal(audit[0].requestId, attempt.attemptId);
    assert.equal(audit[0].outcome, failure === "provider-error" ? "provider_error" : "timeout");
    assert.equal(audit[0].caller, "public_model");
    assert.equal(audit[0].purpose, "model_stream");
    const workspaces = await readdir(join(f.root, "audit", "workspaces"));
    const trace = await readFile(join(f.root, "audit", "workspaces", workspaces[0]!, "sessions", fact.sessionId, "runtime", `${fact.turnId}.jsonl`), "utf8");
    const completions = trace.trim().split("\n").map(line => JSON.parse(line)).filter(row => row.record?.name === "model.public.completed");
    assert.equal(completions.length, 1);
    assert.deepEqual(completions[0].record.data.accounting, fact.accounting);
    const rows = runtime.router.stats.sessionSnapshot!(fact.sessionId)!.requestLog;
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.invocationId, fact.invocationId);
    const terminals = stored.entries.filter(entry => entry.type === "turn_result");
    assert.equal(terminals.length, 1);
    const cold = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: fact.sessionId });
    try {
      await cold.restore();
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!({ sessionId: fact.sessionId, turnId: fact.turnId,
        runId: fact.runId, operationId: fact.operationId, invocationId: fact.invocationId }), { state: "settled", accounting: fact.accounting });
    } finally { await cold.dispose(); }
    await artifact(failure, { boundary: "default native root; fixture fetch; actual public timeout budget where applicable",
      stored, audit, completions, rows, events, error: original instanceof ModelProviderError ? original.error : undefined, sends: f.sends() });
    assert.equal(terminals[0]!.result.type, "error", "provider failure without caller cancellation must retain its error terminal");
    assert.equal(terminals[0]!.result.stopReason, "model_error");
  });
}

test("P25 increment missing and blank requestId retain original rejection with zero owner and send", { timeout: 20_000 }, async t => {
  const f = await fixture(t);
  for (const operation of ["model_prepare", "model_stream"]) {
    for (const requestId of [undefined, "", "   "]) {
      const raw = { modelId: input.modelId, request: input.request, ...(requestId !== undefined ? { requestId } : {}) };
      const response = await f.provider.call(operation, raw, { principal });
      assert.equal(response.status, 400);
      assert.equal((response.body as { code: string }).code, "invalid_request");
      assert.equal((response.body as { message: string }).message, "requestId is required");
      assert.equal(f.sessions.length, 0);
      assert.equal(f.sends(), 0);
      assert.equal(f.local.registry.resolve().sessionLeases, 0);
    }
  }
});

test("P25 unused body owns nothing and retired captured generation never switches", { timeout: 20_000 }, async t => {
  const f = await fixture(t);
  const old = f.local.registry.resolve();
  const response = await f.call();
  assert.equal(response.status, 200);
  assert.equal(old.sessionLeases, 0);
  assert.equal(f.sessions.length, 0);
  const unused = (response.body as AsyncIterable<CanonicalModelEvent>)[Symbol.asyncIterator]();
  await unused.return?.();
  assert.equal(f.sessions.length, 0);
  const stale = await f.call();
  f.local.registry.invalidate(f.root);
  const next = f.local.registry.resolve();
  assert.notEqual(next, old);
  await assert.rejects((stale.body as AsyncIterable<CanonicalModelEvent>)[Symbol.asyncIterator]().next());
  assert.equal(f.sends(), 0);
  assert.equal(f.sessions.length, 0);
  assert.equal(next.sessionLeases, 0);
});

for (const stop of ["return", "retire", "dispose"] as const) {
  test(`P25 pending next ${stop} aborts immediately and retains lease through actual body drain`, { timeout: 20_000 }, async t => {
    const f = await fixture(t, true);
    const runtime = f.local.registry.resolve();
    const response = await f.call();
    const iterator = (response.body as AsyncIterable<CanonicalModelEvent>)[Symbol.asyncIterator]();
    const consuming = (async () => { while (!(await iterator.next()).done) {} })();
    const rejected = assert.rejects(consuming);
    await f.entered.promise;
    assert.equal(runtime.sessionLeases, 1);
    let finished = false;
    const closing = stop === "return" ? assert.rejects(iterator.return!()) : stop === "dispose" ? f.local.dispose() : (f.local.registry.invalidate(f.root), Promise.resolve());
    const closed = Promise.resolve(closing).finally(() => { finished = true; });
    await f.aborted.promise;
    await tick();
    assert.equal(runtime.sessionLeases, 1);
    assert.notEqual(runtime.runtimeState, "disposed");
    if (stop !== "retire") assert.equal(finished, false);
    f.release.open();
    await rejected;
    await closed;
    assert.equal(runtime.sessionLeases, 0);
    if (stop !== "return") assert.equal(runtime.runtimeState, "disposed");
    const stored = await f.history(f.sessions[0]!);
    const facts = stored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(facts.length, 1);
    assert.equal(facts[0]!.accounting.attempts[0]!.status, "cancelled");
    assert.equal(facts[0]!.accounting.completeness?.unknownCostCount, 1);
    assert.equal(f.sends(), 1);
  });
}

test("P25 native admission failure sends nothing", { timeout: 20_000 }, async t => {
  const f = await fixture(t, false, true);
  const response = await f.call();
  await assert.rejects((response.body as AsyncIterable<CanonicalModelEvent>)[Symbol.asyncIterator]().next(), /original native admission unavailable/);
  assert.equal(f.sends(), 0);
  assert.equal(f.local.registry.resolve().sessionLeases, 0);
});

test("P25 router disabled retains explicitly enabled original public M13 statistics", { timeout: 20_000 }, async t => {
  const f = await fixture(t, false, false, false);
  const runtime = f.local.registry.resolve();
  assert.equal(runtime.snapshot.config.router?.stats?.enabled, true, "captured root retains explicit stats configuration");
  const response = await f.call();
  for await (const _event of response.body as AsyncIterable<CanonicalModelEvent>) {}
  const stored = await f.history(f.sessions[0]!);
  const fact = stored.entries.find(entry => entry.type === "model_invocation_settled");
  assert.ok(fact && fact.type === "model_invocation_settled");
  const rows = runtime.router.stats.sessionSnapshot!(fact.sessionId)!.requestLog;
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.invocationId, fact.invocationId);
  assert.equal(rows[0]!.caller, "public_model");
  assert.equal(rows[0]!.purpose, "model_stream");
  assert.equal(f.sends(), 1);
});

test("P25 retire while delivered event is awaiting next drains without consumer acknowledgement", { timeout: 20_000 }, async t => {
  const f = await fixture(t);
  const runtime = f.local.registry.resolve();
  const response = await f.call();
  const iterator = (response.body as AsyncIterable<CanonicalModelEvent>)[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value?.type, "request_started");
  f.local.registry.invalidate(f.root);
  await assert.rejects(iterator.next());
  assert.equal(f.sends(), 1);
  assert.equal(runtime.sessionLeases, 0);
  assert.equal(runtime.runtimeState, "disposed");
});

test("P25 throw retains caller error and original operation cleanup failure", { timeout: 20_000 }, async t => {
  const f = await fixture(t, true);
  const response = await f.call();
  const iterator = (response.body as AsyncIterable<CanonicalModelEvent>)[Symbol.asyncIterator]();
  const consuming = (async () => { while (!(await iterator.next()).done) {} })();
  const rejected = assert.rejects(consuming);
  await f.entered.promise;
  const original = new Error("caller requested stream termination");
  const closing = iterator.throw!(original);
  const closed = assert.rejects(closing, error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors[0], original);
    assert.ok(error.errors[1]);
    assert.equal(error.cause, original);
    return true;
  });
  await f.aborted.promise;
  assert.equal(f.local.registry.resolve().sessionLeases, 1);
  f.release.open();
  await rejected;
  await closed;
  assert.equal(f.local.registry.resolve().sessionLeases, 0);
});

test("P25 actual HTTP disconnect drains original operation and strips principal extensions", { timeout: 20_000 }, async t => {
  const f = await fixture(t, true);
  const handled = gate(), received = gate();
  const server = createServer((req, res) => {
    void handlePublicHostHttpRequest(req, res, { token: "fixture", resolve: () => f.provider }).finally(() => handled.open());
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); }));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  let incoming: IncomingMessage | undefined;
  const client = request(`http://127.0.0.1:${address.port}/api/module-host/call`, {
    method: "POST", headers: { authorization: "Bearer fixture", "content-type": "application/json" },
  });
  client.on("error", () => {});
  client.on("response", response => { incoming = response; response.on("error", () => {}); response.resume(); received.open(); });
  client.end(JSON.stringify({ principal: { ...principal, ignored: "not-persisted" }, operation: "model_stream", input }));
  await f.entered.promise;
  await received.promise;
  incoming!.destroy();
  client.destroy();
  await f.aborted.promise;
  let ended = false;
  void handled.promise.then(() => { ended = true; });
  await tick();
  assert.equal(ended, false);
  assert.equal(f.local.registry.resolve().sessionLeases, 1);
  f.release.open();
  await handled.promise;
  const stored = await f.history(f.sessions[0]!);
  const metadata = stored.entries.find(entry => entry.type === "session_metadata");
  assert.ok(metadata && metadata.type === "session_metadata");
  assert.deepEqual(metadata.metadata.publicModelAdmission?.principal, principal);
  const workspaces = await readdir(join(f.root, "audit", "workspaces"));
  const fact = stored.entries.find(entry => entry.type === "model_invocation_settled");
  assert.ok(fact && fact.type === "model_invocation_settled");
  const trace = await readFile(join(f.root, "audit", "workspaces", workspaces[0]!, "sessions", fact.sessionId, "runtime", `${fact.turnId}.jsonl`), "utf8");
  const completions = trace.trim().split("\n").map(line => JSON.parse(line)).filter(row => row.record?.name === "model.public.completed");
  assert.equal(completions.length, 1);
  assert.deepEqual(completions[0].record.data.accounting, fact.accounting);
  assert.equal(f.local.registry.resolve().sessionLeases, 0);
  await artifact("http-disconnect", { boundary: "real local HTTP; fixture fetch body cancel gate", stored, completions, sends: f.sends() });
});
