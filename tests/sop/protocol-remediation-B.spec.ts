import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import type { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { SopExecutionClient, type SopCall, type SopJson } from "../../src/sop/execution/SopExecutionClient.js";
import { SopExecutionHost } from "../../src/sop/execution/SopExecutionHost.js";
import { createSopNodeExecutor } from "../../src/sop/execution/createSopNodeExecutor.js";
import { SopAgentLoop } from "../../src/sop/staffdeck/SopAgentLoop.js";
import { PortableSopRuntimeClient } from "../../src/sop/staffdeck/PortableSopRuntimeClient.js";

const deferred = <T = void>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
};
const call = { id: "call", attempt: 1, lease: { token: "original" } } as SopCall;
const python = process.env.SOP_RUNTIME_PYTHON;

test("B disposal attempts both original owners and caches their aggregate rejection", async () => {
  const nodes = new Error("node cleanup"), runner = new Error("runner cleanup");
  const attempts: string[] = [];
  const loop = Object.assign(Object.create(SopAgentLoop.prototype), {
    nodeSessions: { async dispose() { attempts.push("nodes"); throw nodes; } },
    runner: { async dispose() { attempts.push("runner"); throw runner; } },
  }) as SopAgentLoop;
  const first = loop.dispose();
  assert.equal(loop.dispose(), first);
  await assert.rejects(first, (error: unknown) => error instanceof AggregateError &&
    error.errors[0] === nodes && error.errors[1] === runner);
  assert.deepEqual(attempts, ["nodes", "runner"]);
});

test("B shutdown reconciles a claim that returns after admission stopped", async () => {
  const claiming = deferred(), claimed = deferred<{ calls: SopCall[] }>();
  let effects = 0;
  const submissions: unknown[] = [];
  const client = new SopExecutionClient("http://unused", "local");
  client.preflight = async () => {};
  client.request = async <T>(path: string, _scope?: string, body?: unknown): Promise<T> => {
    if (path === "/healthz") return { maxConcurrency: 1 } as T;
    if (path.endsWith("/claim")) { claiming.resolve(); return await claimed.promise as T; }
    submissions.push(body); return { accepted: true } as T;
  };
  const host = new SopExecutionHost(client, async () => { effects++; return { status: "completed" }; });
  await host.start(); await claiming.promise;
  const disposal = host.dispose();
  assert.equal(host.dispose(), disposal);
  claimed.resolve({ calls: [call] });
  await disposal;
  assert.equal(effects, 0);
  assert.equal((submissions[0] as SopJson).status, "result_unknown");
});

test("B stale original receipt reaches the host diagnostic", async () => {
  const diagnosed = deferred<unknown>();
  const stale = Object.assign(new Error("stale"), { code: "SOP_LEASE_STALE" });
  let leased = false, submits = 0;
  const client = new SopExecutionClient("http://unused", "local");
  client.preflight = async () => {};
  client.request = async <T>(path: string): Promise<T> => {
    if (path === "/healthz") return { maxConcurrency: 1 } as T;
    if (path.endsWith("/claim")) { const calls = leased ? [] : [call]; leased = true; return { calls } as T; }
    submits++; throw stale;
  };
  const host = new SopExecutionHost(client, async () => ({ status: "completed" }), error => diagnosed.resolve(error));
  try { await host.start(); assert.equal(await diagnosed.promise, stale); }
  finally { await host.dispose(); }
  assert.equal(submits, 1);
});

test("B rejected structured result cannot turn an applied effect into retryable failure", async () => {
  const done = deferred();
  const receipts: SopJson[] = [];
  let leased = false, effects = 0;
  const client = new SopExecutionClient("http://unused", "local");
  client.preflight = async () => {};
  client.request = async <T>(path: string, _scope?: string, body?: unknown): Promise<T> => {
    if (path === "/healthz") return { maxConcurrency: 1 } as T;
    if (path.endsWith("/claim")) { const calls = leased ? [] : [call]; leased = true; return { calls } as T; }
    receipts.push(body as SopJson);
    if (receipts.length === 1) throw Object.assign(new Error("missing next node"), { code: "NEXT_NODE_REQUIRED" });
    done.resolve(); return { accepted: true } as T;
  };
  const host = new SopExecutionHost(client, async () => { effects++; return { status: "completed" }; });
  try { await host.start(); await done.promise; } finally { await host.dispose(); }
  assert.equal(effects, 1);
  assert.equal(receipts[1].status, "result_unknown");
  assert.equal(receipts[1].leaseToken, "original");
});

for (const terminal of ["missing event", "missing structured output"] as const) {
  test(`B ${terminal} retains unknown effect outcome`, async () => {
    const scope = await mkdtemp(join(tmpdir(), "sop-missing-result-"));
    let disposed = 0;
    const execute = createSopNodeExecutor({ defaultModel: () => ({ provider: "test", model: "test" }),
      createSession: async () => ({ abort() {}, async dispose() { disposed++; }, async *submit() {
        if (terminal === "missing structured output") yield { type: "turn_completed", result: { type: "success", usage: {} } };
      } } as unknown as AgentHandle),
    });
    try {
      const result = await execute({ ...call, scope, input: {}, history: [], node: {}, runId: "run", executionId: "execution" }, new AbortController().signal);
      assert.equal(result.status, "result_unknown"); assert.equal(disposed, 1);
    } finally { await rm(scope, { recursive: true, force: true }); }
  });
}

test("B client distinguishes dispatch uncertainty from local rejection and query failures", async () => {
  const original = globalThis.fetch;
  let sends = 0;
  globalThis.fetch = async () => { sends++; throw new Error("connection lost"); };
  const client = new SopExecutionClient("http://local", "token");
  const id = "a".repeat(32);
  try {
    await assert.rejects(client.request(`/v4/runs/${id}/cancel`, "project", { requestId: "original" }),
      (error: unknown) => {
        const e = error as { code: string; retryable: boolean; details: SopJson };
        assert.equal(e.code, "RESULT_UNKNOWN"); assert.equal(e.retryable, false);
        assert.deepEqual(e.details.recovery, { action: "query_original_operation", requestId: "original", runId: id });
        assert.equal(e.details.scope, "project"); return true;
      });
    await assert.rejects(client.request("/healthz"), /connection lost/);
    await assert.rejects(client.request("/v4/preflight", undefined, {}), /connection lost/);
    const controller = new AbortController(); controller.abort();
    await assert.rejects(client.request("/v4/runs", "project", {}, controller.signal), { name: "AbortError" });
    assert.equal(sends, 3);
  } finally { globalThis.fetch = original; }
});

test("B HTTP Runtime drains original Host receipt after cancel; aborted effect cannot retry", { skip: !python, timeout: 20_000 }, async () => {
  await withRuntime("staffdeck_sop_runtime.execution_api_v4:app_factory", true, async (endpoint, root) => {
    const client = new SopExecutionClient(endpoint, "local-remediation");
    await client.preflight();
    await client.request("/v4/definitions", undefined, { schema: "sop.definition/v4", skill_id: "leaf", version: "1",
      start_node_id: "work", terminal_node_ids: ["work"], nodes: [{ node_id: "work" }], edges: [] });
    const { runId } = await client.call("run_sop", root, { requestId: "start", sopId: "leaf", version: "1" });
    const started = deferred(), aborted = deferred(), release = deferred(), submitted = deferred();
    let effects = 0, diagnostics = 0;
    const request = client.request.bind(client);
    client.request = async <T>(path: string, scope?: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
      const value = await request<T>(path, scope, body, signal);
      if (path.endsWith("/submit")) submitted.resolve();
      return value;
    };
    const host = new SopExecutionHost(client, async (_call, signal) => {
      signal.addEventListener("abort", () => aborted.resolve(), { once: true });
      started.resolve(); await release.promise; effects++;
      return { status: "completed", output: { committed: true } };
    }, () => { diagnostics++; }, 1, 10);
    try {
      await host.start(); await started.promise;
      const cancelled = await client.call("sop_cancel", root, { runId, requestId: "cancel" });
      assert.equal(cancelled.status, "running"); assert.equal(cancelled.cancelRequested, true);
      assert.equal(effects, 0); await aborted.promise;
      release.resolve(); await submitted.promise;
      const status = await client.call("sop_status", root, { runId });
      assert.equal(status.status, "cancelled");
      const results = await client.call("sop_result", root, { runId });
      assert.deepEqual((results.items as SopJson[])[0].output, { committed: true });
      assert.equal(effects, 1); assert.equal(diagnostics, 0);
    } finally { release.resolve(); await host.dispose(); }
    const second = await client.call("run_sop", root, { requestId: "start-abort", sopId: "leaf", version: "1" });
    const began = deferred(), handleAborted = deferred();
    let disposed = 0;
    const execute = createSopNodeExecutor({ defaultModel: () => ({ provider: "test", model: "test" }),
      createSession: async () => ({ abort() { handleAborted.resolve(); }, async dispose() { disposed++; }, async *submit() {
        effects++; began.resolve(); await handleAborted.promise;
        yield { type: "turn_completed", result: { type: "aborted", stopReason: "aborted_tools", usage: {} } };
      } } as unknown as AgentHandle),
    });
    const secondHost = new SopExecutionHost(client, execute);
    try { await secondHost.start(); await began.promise; } finally { await secondHost.dispose(); }
    const status = await client.call("sop_status", root, { runId: second.runId });
    assert.equal(status.status, "result_unknown"); assert.equal(disposed, 1); assert.equal(effects, 2);
    await assert.rejects(client.call("sop_retry", root, { runId: second.runId, requestId: "retry-abort", callIds: [(status.calls as SopJson[])[0].id] }), { code: "SOP_RETRY_INVALID" });
  });
});

test("B strict v3 portable client accepts new request identity on original idempotent replay", { skip: !python, timeout: 20_000 }, async () => {
  await withRuntime("staffdeck_sop_runtime.api:app", false, async endpoint => {
    const client = new PortableSopRuntimeClient(endpoint);
    await client.publishDefinition({ sop_id: "leaf", version: "1", content: {
      start_node_id: "work", terminal_node_ids: ["work"], nodes: [{ node_id: "work" }], edges: [] } });
    const request = { protocolVersion: "3.0" as const, sessionId: "session", sopId: "leaf", version: "1",
      requestId: "first", operationId: "prepare", turnId: "turn", idempotencyKey: "logical" };
    const first = await client.prepare(request);
    assert.deepEqual(await client.prepare({ ...request, requestId: "second" }), first);
    assert.deepEqual(await client.prepare(request), first);
    assert.equal((await client.session("session")).state.revision, 0);
  });
});

async function withRuntime(target: string, factory: boolean, run: (endpoint: string, root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "sop-remediation-http-"));
  const listener = createServer();
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = (listener.address() as AddressInfo).port;
  await new Promise<void>(resolve => listener.close(() => resolve()));
  const child = spawn(python!, ["-m", "uvicorn", target, ...(factory ? ["--factory"] : []), "--host", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, PYTHONPATH: join(process.cwd(), "packages/sop-runtime/src"),
      SOP_RUNTIME_DB: join(root, "v3.sqlite"), SOP_V4_DB: join(root, "v4.sqlite"), SOP_V4_HOST_TOKEN: "local-remediation" }, stdio: "ignore",
  });
  const exit = new Promise(resolve => child.once("exit", resolve));
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try { ready = (await fetch(endpoint + "/healthz")).ok; if (ready) break; } catch { /* Wait for the isolated child. */ }
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    assert.ok(ready, "isolated runtime starts");
    await run(endpoint, root);
  } finally { child.kill("SIGTERM"); await exit; await rm(root, { recursive: true, force: true }); }
}
