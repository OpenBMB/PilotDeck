import assert from "node:assert/strict";
import test from "node:test";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";

test("abandoning an SDK transport iterator releases only its local queue and ignores late frames", async () => {
  const sent: any[] = [];
  const transport = new GatewayTransport({ url: "ws://127.0.0.1", token: "local" });
  (transport as any).socket = { readyState: 1, send(raw: string) { sent.push(JSON.parse(raw)); }, close() {} };
  const stream = transport.stream("submit_turn", { sessionKey: "session" });
  const iterator = stream[Symbol.asyncIterator]();
  const pending = iterator.next();
  assert.equal(typeof iterator.return, "function");
  await iterator.return!();
  assert.equal((await pending).done, true);
  assert.equal((transport as any).streams.size, 0); assert.equal((transport as any).lastSeq.size, 0);
  (transport as any).handleMessage(JSON.stringify({ type: "event", id: sent[0].id, seq: 0, final: false,
    event: { type: "assistant_text_delta", text: "late" } }));
  assert.equal((await iterator.next()).done, true);
  assert.equal(sent.length, 1, "local iterator abandonment does not synthesize a business cancellation");
  transport.close();
});
