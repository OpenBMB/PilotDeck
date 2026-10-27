import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PilotDeckMcpServerImpl } from "../../packages/sdk/src/mcp-server.js";
const { createQueryWithTransport } = await import(process.env.W6_DISPOSE_BEFORE_ROOT
  ? pathToFileURL(resolve(process.env.W6_DISPOSE_BEFORE_ROOT, "packages/sdk/src/client.ts")).href
  : "../../packages/sdk/src/client.js");

test("SDK async disposal drains the admitted mirror write and closes only its acquired MCP endpoint", async () => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void; const writing = new Promise<void>(resolve => { entered = resolve; });
  const server = new PilotDeckMcpServerImpl({ name: "local-owned", tools: [] });
  const originalClose = server.close.bind(server); let closes = 0;
  server.close = async () => { closes++; await originalClose(); };
  const run = createQueryWithTransport("hello", { gatewayUrl: "ws://127.0.0.1", authToken: "local", projectKey: "project",
    mcpServers: { owned: server }, sessionStoreFlush: "batched", sessionStore: {
      async append() { entered(); await gate; }, async load() { return []; }, async listSessions() { return []; },
    } }, { async connect() { return { mode: "remote", capabilities: [] }; }, async request() { return { sessionKey: "session" }; },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: "turn.started", runId: "run" }; } }; }, close() {} });
  try {
    assert.equal((await run.next()).done, false);
    let settled = false;
    const stopping = run[Symbol.asyncDispose]().then(() => { settled = true; });
    await writing; await new Promise<void>(resolve => setImmediate(resolve));
    const settledBeforeWrite = settled;
    release(); await stopping;
    assert.equal(settledBeforeWrite, false);
    assert.equal(closes, 1);
    run.close(); await run[Symbol.asyncDispose](); assert.equal(closes, 1);
  } finally { release(); run.close(); await originalClose(); }
});

test("SDK async disposal retains endpoint cleanup failures while releasing every acquired endpoint", async () => {
  const first = new PilotDeckMcpServerImpl({ name: "first-owned", tools: [] });
  const second = new PilotDeckMcpServerImpl({ name: "second-owned", tools: [] });
  const firstClose = first.close.bind(first); const secondClose = second.close.bind(second);
  const failure = new Error("first close failed");
  const closed: string[] = [];
  first.close = async () => { closed.push("first"); await firstClose(); throw failure; };
  second.close = async () => { closed.push("second"); await secondClose(); };
  const run = createQueryWithTransport("hello", { gatewayUrl: "ws://127.0.0.1", authToken: "local",
    mcpServers: { first, second } }, {
    async connect() { return { mode: "remote", capabilities: [] }; }, async request() { return { sessionKey: "session" }; },
    stream() { return { async *[Symbol.asyncIterator]() { yield { type: "turn.started", runId: "run" }; } }; }, close() {},
  });
  try {
    await run.next();
    const error = await run[Symbol.asyncDispose]().catch((error: unknown) => error);
    assert.ok(error instanceof AggregateError); assert.ok(error.errors.includes(failure));
    assert.deepEqual(closed.sort(), ["first", "second"]);
    assert.equal(await run[Symbol.asyncDispose]().catch((error: unknown) => error), error);
    assert.equal(first.config, undefined); assert.equal(second.config, undefined);
  } finally { await firstClose(); await secondClose(); }
});
