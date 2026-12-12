import test from "node:test";
import assert from "node:assert/strict";

import {
  GatewayBrowserClient,
  type WebSocketLike,
} from "../../src/web/client/GatewayBrowserClient.js";
import type { WebEventFrame, WebGatewayEvent, WebHelloOk, WebSubmitTurnInput } from "../../src/web/client/protocol.js";

type SocketEvent = { data?: unknown; code?: number; reason?: string };
type Listener = (event: SocketEvent) => void;

/**
 * Minimal `WebSocketLike` double. It answers the `hello` handshake so
 * `connect()` resolves, and exposes `emit` so a test can drive frames and
 * transport closes deterministically.
 */
class FakeSocket implements WebSocketLike {
  readyState = 1;
  private readonly listeners = new Map<string, Listener[]>();

  send(data: string): void {
    const frame = JSON.parse(data) as { type: string; protocolVersion: string };
    if (frame.type !== "hello") {
      return;
    }
    queueMicrotask(() => {
      this.emit("message", {
        data: JSON.stringify({
          type: "hello_ok",
          protocolVersion: frame.protocolVersion,
          serverVersion: "test",
          serverInfo: { mode: "in_process", capabilities: [] },
        } satisfies WebHelloOk),
      });
    });
  }

  close(): void {}

  addEventListener(type: string, listener: Listener): void {
    const existing = this.listeners.get(type) ?? [];
    existing.push(listener);
    this.listeners.set(type, existing);
  }

  emit(type: string, event: SocketEvent = {}): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

const TURN: WebSubmitTurnInput = {
  sessionKey: "web:s_stream",
  channelKey: "web",
  message: "hello",
};

async function connectedClient(streamId: string): Promise<{
  client: GatewayBrowserClient;
  socket: FakeSocket;
}> {
  const socket = new FakeSocket();
  const client = new GatewayBrowserClient({
    url: "ws://gateway.test/ws",
    token: "test-token",
    webSocketFactory: () => socket,
    newId: () => streamId,
  });
  queueMicrotask(() => socket.emit("open"));
  await client.connect();
  return { client, socket };
}

function eventFrame(id: string, seq: number, final: boolean, event: WebGatewayEvent): SocketEvent {
  return { data: JSON.stringify({ type: "event", id, seq, final, event } satisfies WebEventFrame) };
}

/**
 * Asserts that `promise` rejects, but bounded in time. A regression of the
 * dropped-response bug leaves the stream pending forever; `assert.rejects`
 * alone would hang the file and cancel every test after it, so this reports
 * the hang as an ordinary assertion failure instead.
 */
async function rejectsWithin(promise: Promise<unknown>, ms: number): Promise<Error> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outcome = await Promise.race([
      promise.then(
        () => "settled" as const,
        (error: Error) => error,
      ),
      new Promise<"pending">((resolve) => {
        timer = setTimeout(() => resolve("pending"), ms);
      }),
    ]);
    if (outcome === "pending") {
      assert.fail(`stream did not settle within ${ms}ms — the consumer would hang forever`);
    }
    if (outcome === "settled") {
      assert.fail("stream completed cleanly instead of surfacing the failure");
    }
    return outcome;
  } finally {
    clearTimeout(timer);
  }
}

// When a reader is already waiting, the failure must go directly to it.
// Otherwise the next read receives it once, discarding any stale deltas.
for (const [state, code, reason] of [
  ["waiting", 1002, "protocol error"],
  ["waiting", 1006, "abnormal closure"],
  ["idle", 1006, "abnormal closure"],
  ["buffered", 1006, "abnormal closure"],
] as const) {
  test(`browser stream (${state}) reports close ${code} exactly once`, async () => {
    const { client, socket } = await connectedClient("req-close");
    const iterator = client.submitTurn(TURN)[Symbol.asyncIterator]();
    if (state === "buffered") {
      socket.emit("message", eventFrame("req-close", 1, false, { type: "assistant_text_delta", text: "pending" }));
    }
    const waiting = state === "waiting" ? iterator.next() : undefined;
    socket.emit("close", { code, reason });
    const error = await rejectsWithin(waiting ?? iterator.next(), 500);
    assert.ok(error.message.startsWith(`Gateway WebSocket closed (code=${code}`));
    assert.ok(error.message.includes(reason));
    assert.deepEqual(await iterator.next(), { done: true, value: undefined });
  });
}

for (const envelope of [{ code: "provider_error", message: "upstream model error" }, undefined]) {
  test(`a browser stream settles on a ${envelope ? "structured" : "missing"} error envelope`, async () => {
    const { client, socket } = await connectedClient("req-error");
    const iterator = client.submitTurn(TURN)[Symbol.asyncIterator]();
    const parked = iterator.next();
    socket.emit("message", {
      data: JSON.stringify({ type: "response", id: "req-error", ok: false, error: envelope }),
    });
    const error = (await rejectsWithin(parked, 500)) as Error & { code?: string };
    assert.equal(error.message, envelope?.message ?? "Gateway request failed.");
    assert.equal(error.code, envelope?.code ?? "gateway_request_failed");
    assert.deepEqual(await iterator.next(), { done: true, value: undefined });
  });
}

test("a normally completed stream still ends without an error", async () => {
  const { client, socket } = await connectedClient("req-ok");
  const events: WebGatewayEvent[] = [];

  const stream = client.submitTurn(TURN);
  socket.emit("message", eventFrame("req-ok", 1, false, { type: "assistant_text_delta", text: "hi" }));
  socket.emit("message", eventFrame("req-ok", 2, true, { type: "turn_completed", usage: {}, finishReason: "completed" }));

  for await (const event of stream) {
    events.push(event);
  }

  assert.deepEqual(events, [{ type: "assistant_text_delta", text: "hi" }]);
});

test("concurrent connects share the same browser handshake and do not wait for a poll", async () => {
  const socket = new FakeSocket();
  let opens = 0;
  const client = new GatewayBrowserClient({
    url: "ws://gateway.test/ws",
    token: "synthetic",
    webSocketFactory: () => { opens++; return socket; },
    helloTimeoutMs: 100,
  });
  const first = client.connect();
  const second = client.connect();
  socket.emit("open");
  const results = await Promise.allSettled([first, second]);
  client.close();
  assert.equal(opens, 1);
  assert.deepEqual(results.map(item => item.status), ["fulfilled", "fulfilled"]);
});

for (const stage of ["open", "hello"] as const) {
  test(`browser socket timeouts include waiting for ${stage} and prevent late activation`, async (t) => {
    const socket = new FakeSocket();
    t.mock.method(socket, "send", () => {});
    const close = t.mock.method(socket, "close", () => {});
    const client = new GatewayBrowserClient({
      url: "ws://gateway.test/ws", token: "synthetic", webSocketFactory: () => socket, helloTimeoutMs: 10,
    });
    const connecting = client.connect();
    if (stage === "hello") socket.emit("open");
    const error = await rejectsWithin(connecting, 500);
    assert.match(error.message, /timed out/);
    assert.equal(close.mock.callCount(), 1);
    socket.emit("message", { data: JSON.stringify({ type: "hello_ok" }) });
    assert.equal(client.connected, false);
  });
}

test("a failed browser handshake can retry without reviving the previous socket", async () => {
  const sockets: FakeSocket[] = [];
  const client = new GatewayBrowserClient({
    url: "ws://gateway.test/ws", token: "synthetic",
    webSocketFactory: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
  });
  const first = client.connect();
  sockets[0].emit("error");
  await assert.rejects(first, /Failed to connect/);
  const retry = client.connect();
  sockets[0].emit("message", { data: JSON.stringify({ type: "hello_ok" }) });
  assert.equal(client.connected, false);
  sockets[1]?.emit("open");
  assert.equal((await retry).serverVersion, "test");
  sockets[0].emit("close", { code: 1006 });
  assert.equal(client.connected, true);
  sockets[1].emit("close", { code: 1000 });
  await assert.rejects(client.connect(), /was closed/);
  assert.equal(sockets.length, 2);
});

test("closing while connecting rejects promptly even when the browser emits no close event", async () => {
  const socket = new FakeSocket();
  const client = new GatewayBrowserClient({
    url: "ws://gateway.test/ws", token: "synthetic", webSocketFactory: () => socket,
  });
  const connecting = client.connect();
  client.close();
  const error = await rejectsWithin(connecting, 500);
  assert.match(error.message, /closed/);
  await assert.rejects(client.connect(), /was closed/);
});

test("browser send failures release stream and request bookkeeping", async (t) => {
  const { client, socket } = await connectedClient("bad-send");
  t.mock.method(socket, "send", () => { throw new Error("synthetic send failure"); });
  await assert.rejects(client.describeServer(), /send failure/);
  assert.throws(() => client.submitTurn(TURN), /send failure/);
  const internals = client as unknown as { streams: Map<string, unknown>; pending: Map<string, unknown> };
  assert.equal(internals.pending.size, 0);
  assert.equal(internals.streams.size, 0);
  client.close();
});

test("returning a browser iterator cancels its own request exactly once", async (t) => {
  const socket = new FakeSocket();
  let id = 0;
  const client = new GatewayBrowserClient({
    url: "ws://gateway.test/ws", token: "synthetic", webSocketFactory: () => socket, newId: () => String(++id),
  });
  queueMicrotask(() => socket.emit("open"));
  await client.connect();
  const sent: Array<{ method: string; id: string; params: Record<string, unknown> }> = [];
  t.mock.method(socket, "send", (data: string) => {
    const frame = JSON.parse(data);
    sent.push(frame);
    if (frame.method === "abort_turn") {
      socket.emit("message", { data: JSON.stringify({ type: "response", id: frame.id, ok: true }) });
    }
  });
  const iterator = client.submitTurn(TURN)[Symbol.asyncIterator]();
  const parked = iterator.next();
  await iterator.return?.();
  await iterator.return?.();
  assert.deepEqual(sent.map(frame => frame.method), ["submit_turn", "abort_turn"]);
  assert.equal(sent[1].params.requestId, sent[0].id);
  assert.equal(sent[1].params.sessionKey, TURN.sessionKey);
  assert.equal(sent[1].params.runId, sent[0].params.runId);
  assert.deepEqual(await parked, { done: true, value: undefined });
  client.close();
});
