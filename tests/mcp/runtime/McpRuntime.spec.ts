import assert from "node:assert/strict";
import test from "node:test";

import { McpClient, McpClientError } from "../../../src/mcp/client/McpClient.js";
import { McpRuntime } from "../../../src/mcp/runtime/McpRuntime.js";
import type { PilotDeckMcpServerSpec } from "../../../src/mcp/protocol/types.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

const baseSpec: PilotDeckMcpServerSpec = {
  id: "server",
  transport: "stdio",
  command: "node",
};

const stubTransportFactory = (behaviour: () => Promise<void>): ((spec: PilotDeckMcpServerSpec) => Transport) => {
  return (_spec: PilotDeckMcpServerSpec) => {
    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      close: async () => undefined,
      // The Transport interface has more members; the client only calls
      // start → connect during handshake. We throw immediately so `start`
      // surfaces the error the test is asserting on.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...({} as any),
    } as Transport;
  };
};

const customErrorClient = async (): Promise<never> => {
  // Throwing a non-Error value (a plain string) used to produce
  // `error: undefined` in the status entry.
  throw "boom (non-Error throw)";
};

test("McpRuntime.start: status entry uses the McpClientError message when it surfaces", async () => {
  const client = new McpClient(baseSpec, {
    transportFactory: () => {
      throw new McpClientError("handshake exploded", "mcp_handshake_failed", "server");
    },
  });
  const runtime = new McpRuntime([baseSpec]);
  // Replace the auto-created client with our failing one.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (runtime as any).clients.set(baseSpec.id, client);
  const results = await runtime.start();
  assert.equal(results.length, 1);
  assert.equal(results[0].serverId, "server");
  assert.equal(results[0].status, "error");
  assert.equal(results[0].error, "handshake exploded");
});

test("McpRuntime.start reports sign-in only for the handshake that requires it", async t => {
  const { UnauthorizedError } = await import("@modelcontextprotocol/sdk/client/auth.js");
  let failure: Error = new UnauthorizedError("Sign in required");
  const runtime = new McpRuntime(
    [{ id: "remote", transport: "streamable_http", url: "https://mcp.example.test/mcp" }],
    { clientOptions: { fetch: async () => { throw failure; } } },
  );
  t.after(() => runtime.stop());

  const [unauthorized] = await runtime.start();
  assert.equal(unauthorized.status, "needs-auth");
  assert.equal(runtime.statuses()[0].status, "needs-auth");

  failure = new Error("Transport unavailable");
  const [retry] = await runtime.start();
  assert.equal(retry.status, "error");
  assert.equal(runtime.statuses()[0].status, "error");
});

test("McpRuntime.start: Error-subclass throws carry their message through", async () => {
  const client = new McpClient(baseSpec, {
    transportFactory: () => {
      throw new TypeError("bad transport");
    },
  });
  const runtime = new McpRuntime([baseSpec]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (runtime as any).clients.set(baseSpec.id, client);
  const results = await runtime.start();
  assert.equal(results[0].status, "error");
  assert.equal(results[0].error, "bad transport");
});

test("McpRuntime.start: non-Error throws fall back to String(err)", async () => {
  const client = new McpClient(baseSpec, {
    transportFactory: () => {
      throw "boom (non-Error throw)";
    },
  });
  const runtime = new McpRuntime([baseSpec]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (runtime as any).clients.set(baseSpec.id, client);
  const results = await runtime.start();
  assert.equal(results[0].status, "error");
  assert.equal(results[0].error, "boom (non-Error throw)", "non-Error throws must coerce to a string");
});

test("McpRuntime.start: non-Error throws of null/undefined surface as 'null' / 'undefined'", async () => {
  const runtime1 = new McpRuntime([baseSpec]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (runtime1 as any).clients.set(baseSpec.id, new McpClient(baseSpec, { transportFactory: () => { throw null; } }));
  const r1 = await runtime1.start();
  assert.equal(r1[0].error, "null");

  const runtime2 = new McpRuntime([baseSpec]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (runtime2 as any).clients.set(baseSpec.id, new McpClient(baseSpec, { transportFactory: () => { throw undefined; } }));
  const r2 = await runtime2.start();
  assert.equal(r2[0].error, "undefined");
});

// Keep an explicit reference to avoid `noUnusedParameters` complaints.
void customErrorClient;
void stubTransportFactory;

test("stop during startup prevents queued clients from starting", async t => {
  const runtime = new McpRuntime([baseSpec, { ...baseSpec, id: "queued" }], { connectConcurrency: 1 });
  let release!: () => void;
  t.mock.method(runtime.getClient(baseSpec.id)!, "start", () => new Promise<void>(resolve => { release = resolve; }));
  const queued = t.mock.method(runtime.getClient("queued")!, "start", async () => {});
  const pending = runtime.start();
  await runtime.stop();
  release();
  await pending;
  assert.equal(queued.mock.callCount(), 0);
});

test("concurrent stop callers wait for the same resource cleanup", async t => {
  const runtime = new McpRuntime([baseSpec]);
  let release!: () => void;
  const close = t.mock.method(runtime.getClient(baseSpec.id)!, "close", () => new Promise<void>(resolve => { release = resolve; }));
  const first = runtime.stop();
  let secondDone = false;
  const second = runtime.stop().then(() => { secondDone = true; });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(secondDone, false);
  assert.equal(close.mock.callCount(), 1);
  release();
  await Promise.all([first, second]);
});
