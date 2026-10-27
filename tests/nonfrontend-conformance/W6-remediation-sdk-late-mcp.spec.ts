import assert from "node:assert/strict";
import test from "node:test";
import { createQueryWithTransport } from "../../packages/sdk/src/client.js";
import { PilotDeckMcpServerImpl } from "../../packages/sdk/src/mcp-server.js";

test("SDK disposal drains a late dynamic MCP acquisition and refuses configuration after close", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void;
  const starting = new Promise<void>(resolve => { entered = resolve; });
  const server = new PilotDeckMcpServerImpl({ name: "late-owned", tools: [] });
  const start = server.start.bind(server); const close = server.close.bind(server);
  let closes = 0; let configurations = 0;
  server.start = async () => { entered(); await gate; return start(); };
  server.close = async () => { closes++; await close(); };
  const run = createQueryWithTransport("hello", { gatewayUrl: "ws://127.0.0.1", authToken: "local", projectKey: "project" }, {
    async connect() { return { mode: "remote", capabilities: [] }; },
    async request(method) { if (method === "set_mcp_servers") { configurations++; return { added: [], removed: [], errors: [] }; } return { sessionKey: "session" }; },
    stream() { return { async *[Symbol.asyncIterator]() { yield { type: "turn.started", runId: "run" }; } }; }, close() {},
  });
  try {
    await run.next();
    const configuring = run.setMcpServers({ late: server }).then(() => undefined, error => error);
    await starting;
    let settled = false;
    const disposing = run[Symbol.asyncDispose]().then(() => { settled = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    const closedBeforeAcquisition = settled;
    release();
    const failure = await configuring;
    await disposing;
    assert.equal(closedBeforeAcquisition, false);
    assert.equal(failure?.code, "transport_error");
    assert.equal(configurations, 0);
    assert.equal(closes, 1);
    assert.equal(server.config, undefined);
    await assert.rejects(run.setMcpServers({ late: server }), { code: "transport_error" });
    assert.equal(closes, 1);
  } finally { release(); await run[Symbol.asyncDispose](); await close(); }
});

test("SDK closing during a dynamic MCP request drains it while retaining a borrowed endpoint", async () => {
  const server = new PilotDeckMcpServerImpl({ name: "borrowed", tools: [] });
  const endpoint = await server.start();
  const close = server.close.bind(server); let closes = 0;
  server.close = async () => { closes++; await close(); };
  let entered!: () => void; const admitted = new Promise<void>(resolve => { entered = resolve; });
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const run = createQueryWithTransport("hello", { gatewayUrl: "ws://127.0.0.1", authToken: "local", projectKey: "project" }, {
    async connect() { return { mode: "remote", capabilities: [] }; },
    async request(method) {
      if (method === "set_mcp_servers") { entered(); await gate; return { added: [], removed: [], errors: [] }; }
      return { sessionKey: "session" };
    },
    stream() { return { async *[Symbol.asyncIterator]() { yield { type: "turn.started", runId: "run" }; } }; }, close() {},
  });
  try {
    await run.next();
    const configuring = run.setMcpServers({ borrowed: server }).then(() => undefined, error => error);
    await admitted;
    let settled = false;
    const disposing = run[Symbol.asyncDispose]().then(() => { settled = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    const early = settled;
    release(); assert.equal((await configuring)?.code, "transport_error"); await disposing;
    assert.equal(early, false); assert.equal(closes, 0);
    const response = await fetch(endpoint.url); assert.equal(response.status, 406); await response.text();
  } finally { release(); await run[Symbol.asyncDispose](); await close(); }
});
