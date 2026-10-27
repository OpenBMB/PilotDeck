import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { WebSocketServer, type WebSocket } from "ws";
import { createQueryWithTransport, createWarmQueryWithTransport } from "../../packages/sdk/src/client.js";
import { sdkClientAssemblyRecords } from "../../packages/sdk/src/module-assembly.js";
import { GatewayTransport, type GatewayTransportClient } from "../../packages/sdk/src/transport.js";

test("W6 actual SDK admission refuses missing selected methods and rolls back failed warm connect", async () => {
  let connects = 0, requests = 0, streams = 0, closes = 0;
  const transport: GatewayTransportClient = {
    async connect() { connects++; return { mode: "remote", capabilities: [] }; },
    async request() { requests++; return {}; },
    stream() { streams++; return { async *[Symbol.asyncIterator]() {} }; },
    close() { closes++; },
  };
  for (const method of ["connect", "request", "stream", "close"] as const) {
    const invalid = { ...transport, [method]: undefined } as unknown as GatewayTransportClient;
    assert.throws(() => createQueryWithTransport("original prompt", {}, invalid),
      { name: "TypeError", message: `Selected SDK Gateway transport is missing ${method}.` });
  }
  assert.deepEqual([connects, requests, streams, closes], [0, 0, 0, 0]);
  const records = sdkClientAssemblyRecords("query", transport, false);
  assert.equal(records.length, 2);
  assert.deepEqual(records.map(record => [record.moduleId, record.instanceId, record.implementationId, record.scope]), [
    ["M21.c", "sdk:transport", "host-selected:GatewayTransportClient", { kind: "process", id: "sdk-local" }],
    ["M21.c", "sdk:query", "PilotDeckQueryImpl", { kind: "process", id: "sdk-local" }],
  ]);
  assert.deepEqual(records[1]!.requires, [{ providerId: "sdk:transport", port: "gateway-transport", version: "1",
    methods: ["connect", "request", "stream", "close"] }]);
  assert.deepEqual(records[0]!.provides[0]!.capabilities, []);
  assert.equal(records[1]!.state[0]!.kind, "projection");
  assert.equal(Object.isFrozen(records[1]!.requires), true);
  const failure = new Error("original connect refusal");
  await assert.rejects(createWarmQueryWithTransport({}, { ...transport,
    async connect() { connects++; throw failure; },
  }), error => error === failure);
  assert.deepEqual([connects, requests, streams, closes], [1, 0, 0, 1]);
});

test("W6 native SDK WebSocket disconnect rejects admitted request and stream without replay", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  let socket: WebSocket | undefined;
  let received!: () => void;
  const admitted = new Promise<void>(resolve => { received = resolve; });
  const frames: Array<{ type: string; id?: string; method?: string }> = [];
  server.on("connection", client => {
    socket = client;
    client.on("message", raw => {
      const frame = JSON.parse(raw.toString()); frames.push(frame);
      if (frame.type === "hello") client.send(JSON.stringify({ type: "hello_ok", protocolVersion: "1.2",
        serverVersion: "fixture", serverInfo: { mode: "remote", capabilities: [] } }));
      if (frames.filter(frame => frame.type === "request").length === 2) received();
    });
  });
  await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const transport = new GatewayTransport({ url: `ws://127.0.0.1:${address.port}`, token: "local-only",
    connectTimeoutMs: 1000, requestTimeoutMs: 5000 });
  try {
    await transport.connect();
    const pending = transport.request("original_pending_query", { original: true }).catch((error: unknown) => error);
    const iterator = transport.stream("original_pending_stream", { original: true })[Symbol.asyncIterator]();
    const reading = iterator.next().catch((error: unknown) => error);
    await admitted; assert.ok(socket); socket.close(1011, "controlled disconnect after admission");
    const failures = await Promise.all([pending, reading]);
    for (const failure of failures) {
      assert.ok(failure instanceof Error && "code" in failure);
      assert.equal(failure.code, "transport_error");
      assert.equal(failure.message, "controlled disconnect after admission");
    }
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.deepEqual(frames.filter(frame => frame.type === "request").map(frame => frame.method),
      ["original_pending_query", "original_pending_stream"]);
    assert.equal(frames.filter(frame => frame.type === "hello").length, 1);
    transport.close(); transport.close();
  } finally {
    transport.close(); socket?.terminate();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
