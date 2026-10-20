import assert from "node:assert/strict";
import test from "node:test";
import { createQueryWithTransport } from "../src/client.js";
import { HostedHookServer } from "../src/hook-server.js";
import { PilotDeckMcpServerImpl } from "../src/mcp-server.js";
import type { GatewayTransportClient } from "../src/transport.js";
import type { PilotDeckOptions, PilotDeckUserMessage } from "../src/types.js";

for (const kind of ["hooks", "mcp"] as const) {
  test(`E-26 ${kind} close waits for a pending start and permits a fresh generation`, async () => {
    const server = kind === "hooks"
      ? new HostedHookServer({ PreToolUse: [{ hooks: [() => ({})] }] })
      : new PilotDeckMcpServerImpl({ name: "phase1", tools: [] });
    try {
      const starting = server.start();
      await server.close();
      const endpoint = await starting;
      await assert.rejects(fetch(endpoint.url));
      const next = await server.start();
      const response = await fetch(next.url);
      assert.equal(response.status, kind === "hooks" ? 404 : 406);
      await response.text();
    } finally {
      await server.close();
    }
  });
}

for (const stop of ["timeout", "close", "abort"] as const) {
  for (const point of ["connect", "new_session", "model_catalog_list"] as const) {
    test(`E-26 ${stop} fences the ${point} initialization continuation`, async () => {
      const entered = gate();
      const release = gate();
      const calls: string[] = [];
      const wait = async (method: string) => {
        calls.push(method);
        if (point === method) { entered.open(); await release.promise; }
      };
      const transport: GatewayTransportClient = {
        async connect() { await wait("connect"); return { mode: "remote" }; },
        async request(method) {
          await wait(method);
          return method === "model_catalog_list"
            ? { items: [{ id: "fixture", provider: "test", model: "fixture" }] }
            : { sessionKey: "phase1" };
        },
        stream() { calls.push("submit_turn"); return { async *[Symbol.asyncIterator]() {} }; },
        close() {},
      };
      const query = createQueryWithTransport("hello", {
        gatewayUrl: "ws://127.0.0.1", authToken: "test", projectKey: "phase1", model: "fixture",
        ...(stop === "timeout" ? { loadTimeoutMs: 10 } : {}),
      }, transport);
      const next = query.next().catch((error: unknown) => error);
      await entered.promise;
      if (stop === "timeout") await next;
      else if (stop === "close") query.close();
      else await query.abort();
      const stoppedCalls = [...calls];
      release.open();
      await next;
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.deepEqual(calls, stoppedCalls);
      assert.equal((await query.result()).status, stop === "abort" ? "aborted" : "result_unknown");
      query.close();
    });
  }
}

for (const stop of ["timeout", "close", "abort"] as const) {
 for (const kind of ["hooks", "mcp"] as const) {
  test(`E-26 ${stop} rolls back a late ${kind} listener without publishing a turn`, async (t) => {
    const entered = gate();
    const release = gate();
    const closed = gate();
    let url: string | undefined;
    const hookStart = HostedHookServer.prototype.start;
    const mcp = new PilotDeckMcpServerImpl({ name: "phase1", tools: [] });
    const mcpStart = mcp.start.bind(mcp);
    const startLate = async (start: () => Promise<{ url: string }>) => {
      entered.open();
      await release.promise;
      const endpoint = await start();
      url = endpoint.url;
      return endpoint;
    };
    if (kind === "hooks") {
      t.mock.method(HostedHookServer.prototype, "start", function (this: HostedHookServer, ...args: Parameters<typeof hookStart>) {
        return startLate(() => hookStart.apply(this, args));
      });
      const close = HostedHookServer.prototype.close;
      t.mock.method(HostedHookServer.prototype, "close", async function (this: HostedHookServer) {
        await close.call(this);
        if (url) closed.open();
      });
    } else {
      t.mock.method(mcp, "start", () => startLate(mcpStart));
      const close = mcp.close.bind(mcp);
      t.mock.method(mcp, "close", async () => { await close(); if (url) closed.open(); });
    }
    const requests: string[] = [];
    const streams: string[] = [];
    const query = createQueryWithTransport("hello", {
      gatewayUrl: "ws://127.0.0.1", authToken: "test",
      ...(stop === "timeout" ? { loadTimeoutMs: 10 } : {}),
      ...(kind === "hooks" ? { hooks: { PreToolUse: [{ hooks: [() => ({})] }] } } : { mcpServers: { phase1: mcp } }),
    }, fixtureTransport(requests, streams));
    const next = query.next().catch((error: unknown) => error);
    await entered.promise;
    if (stop === "timeout") await next;
    else if (stop === "close") query.close();
    else await query.abort();
    release.open();
    await next;
    await closed.promise;
    try {
      assert.ok(url);
      await assert.rejects(fetch(url));
      assert.deepEqual(requests, ["new_session"]);
      assert.deepEqual(streams, []);
    } finally {
      await mcp.close();
      query.close();
    }
  });
 }
}

test("E-26 failed initialization preserves a caller's already running MCP endpoint", async () => {
  const server = new PilotDeckMcpServerImpl({ name: "borrowed", tools: [] });
  const endpoint = await server.start();
  const entered = gate();
  const release = gate();
  const transport = fixtureTransport([], []);
  const request = transport.request;
  transport.request = async (method, params) => {
    if (method === "set_mcp_servers") {
      entered.open();
      await release.promise;
      throw new Error("closed during configuration");
    }
    return request(method, params);
  };
  const query = createQueryWithTransport("hello", {
    gatewayUrl: "ws://127.0.0.1", authToken: "test", mcpServers: { borrowed: server },
  }, transport);
  const next = query.next().catch((error: unknown) => error);
  await entered.promise;
  query.close();
  release.open();
  await next;
  try {
    const response = await fetch(endpoint.url);
    assert.equal(response.status, 406);
    await response.text();
  } finally {
    await server.close();
    query.close();
  }
});

for (const stop of ["timeout", "close", "abort", "signal"] as const) {
  test(`E-26 ${stop} during prompt collection prevents late hooks and submit`, async (t) => {
    const entered = gate();
    const release = gate();
    const settled = gate();
    const requests: string[] = [];
    const streams: string[] = [];
    const transport = fixtureTransport(requests, streams);
    let hookStarts = 0;
    const start = HostedHookServer.prototype.start;
    t.mock.method(HostedHookServer.prototype, "start", function (this: HostedHookServer, ...args: Parameters<typeof start>) {
      hookStarts += 1;
      return start.apply(this, args);
    });
    async function* prompt(): AsyncIterable<PilotDeckUserMessage> {
      entered.open();
      await release.promise;
      yield { type: "user", message: { role: "user", content: "hello" } };
      settled.open();
    }
    const controller = new AbortController();
    const options: PilotDeckOptions = {
      gatewayUrl: "ws://127.0.0.1", authToken: "test",
      hooks: { PreToolUse: [{ hooks: [() => ({})] }] },
      ...(stop === "timeout" ? { loadTimeoutMs: 10 } : {}),
      ...(stop === "signal" ? { abortController: controller } : {}),
    };
    const query = createQueryWithTransport(prompt(), options, transport);
    const next = query.next().catch((error: unknown) => error);
    await entered.promise;
    if (stop === "timeout") await next;
    else if (stop === "close") query.close();
    else if (stop === "signal") controller.abort();
    else void query.abort();
    release.open();
    await settled.promise;
    await next;
    await new Promise<void>((resolve) => setImmediate(resolve));
    try {
      assert.equal(hookStarts, 0);
      assert.deepEqual(streams, []);
      assert.deepEqual(requests, ["new_session"]);
      assert.equal((await query.result()).status, stop === "abort" || stop === "signal" ? "aborted" : "result_unknown");
    } finally {
      query.close();
    }
  });
}

function fixtureTransport(requests: string[], streams: string[]): GatewayTransportClient {
  return {
    async connect() { return { mode: "remote", serverVersion: "fixture", protocolVersion: "2", capabilities: [] }; },
    async request(method) { requests.push(method); return { sessionKey: "phase1" }; },
    stream(method) { streams.push(method); return { async *[Symbol.asyncIterator]() {} }; },
    close() {},
  };
}

function gate(): { promise: Promise<void>; open(): void } {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}
