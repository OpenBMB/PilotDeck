import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

for (const raw of [null, [], 5, "plain", true,
  { event: { chat_id: "chat", text: { invalid: true } } },
  { header: { event_id: "id", event_type: "im.message.receive_v1" }, event: { message: { chat_id: 5, message_type: "text", content: "{}" } } },
  { header: { event_id: 5, event_type: "im.message.receive_v1" }, event: { message: { chat_id: "chat", message_type: "text", content: "{}" } } },
]) test(`Feishu ignores malformed callback shape ${JSON.stringify(raw)}`, () => {
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  assert.deepEqual((channel as any).parseInbound(JSON.stringify(raw)), { kind: "ignore" });
});

test("Feishu null stream payload is ignored without queuing or dispatch", async () => {
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  const handle = await channel.start({ gateway: {} as any });
  try { await (channel as any).handleStreamEvent(null); assert.equal((channel as any).inboundBatches.size, 0); }
  finally { await handle.stop(); }
});

test("Feishu valid direct, v1, v2 and challenge shapes retain original values", () => {
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  const parse = (value: any) => (channel as any).parseInbound(JSON.stringify(value));
  assert.deepEqual(parse({ chatId: "chat", text: "original", eventId: "direct" }), {
    kind: "message", chatId: "chat", text: "original", eventId: "direct", messageType: "text",
  });
  assert.deepEqual(parse({ uuid: "v1", event: { chat_id: "chat", text: "original" } }), {
    kind: "message", chatId: "chat", text: "original", eventId: "v1", messageType: "text",
  });
  const content = JSON.stringify({ text: "original" });
  const v2 = parse({ header: { event_id: "v2", event_type: "im.message.receive_v1" }, event: { message: {
    chat_id: "chat", message_type: "text", message_id: "message", content,
  } } });
  assert.equal(v2.chatId, "chat"); assert.equal(v2.text, "original"); assert.equal(v2.eventId, "v2");
  assert.equal(v2.messageId, "message"); assert.equal(v2.content, content);
  assert.deepEqual(parse({ type: "url_verification", challenge: "original" }), { kind: "url_verification", challenge: "original" });
  assert.deepEqual(parse({ header: { event_id: "other", event_type: "other" }, event: { message: {} } }), { kind: "ignore" });
});
