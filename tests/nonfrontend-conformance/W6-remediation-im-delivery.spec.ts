import assert from "node:assert/strict";
import test from "node:test";
import { ImAttachmentDelivery } from "../../src/adapters/channel/protocol/ImAttachmentDelivery.js";

test("IM attachment size refusal never sends prepared bytes and preserves fallback failure", async () => {
  const failure = new Error("fallback delivery failed"); let prepared = 0; let fallbacks = 0;
  const delivery = new ImAttachmentDelivery({ maxBytes: 1,
    async sendPrepared() { prepared++; }, async sendTextFallback() { fallbacks++; throw failure; } });
  await assert.rejects(delivery.send({ type: "file", name: "value.txt", content: Buffer.from("too large").toString("base64") }), error => error === failure);
  assert.equal(prepared, 0); assert.equal(fallbacks, 1);
});

test("IM attachment transport failure is not replayed and a successful fallback reports false", async () => {
  let prepared = 0; let fallback = "";
  const delivery = new ImAttachmentDelivery({ maxBytes: 100,
    async sendPrepared(attachment) { prepared++; assert.equal(attachment.buffer.toString(), "value"); throw new Error("send acknowledgement lost"); },
    async sendTextFallback(text) { fallback = text; } });
  assert.equal(await delivery.send({ type: "file", name: "value.txt", content: Buffer.from("value").toString("base64") }), false);
  assert.equal(prepared, 1); assert.match(fallback, /value.txt/);
});

test("IM local_path authorization fallback refuses content delivery and preserves fallback failure", async () => {
  let prepared = 0; const fallbacks: string[] = [];
  const failure = new Error("authorization fallback failed");
  const delivery = new ImAttachmentDelivery({ maxBytes: 3,
    async sendPrepared() { prepared++; },
    async sendTextFallback(text) { fallbacks.push(text); if (fallbacks.length === 2) throw failure; } });
  const attachment = { type: "file" as const, source: "local_path" as const,
    path: "/unavailable-W6-attachment/value.txt", content: Buffer.from("abc").toString("base64") };
  assert.equal(await delivery.send(attachment), false);
  await assert.rejects(delivery.send(attachment), error => error === failure);
  assert.equal(prepared, 0);
  assert.equal(fallbacks.length, 2);
  assert.ok(fallbacks.every(text => text.includes(attachment.path) && text.includes("授权")));
});

test("IM decoded attachment at exact byte limit delegates original bytes and normalized metadata once", async () => {
  const bytes = Buffer.from([0, 255, 127]); let prepared = 0; let fallbacks = 0;
  const delivery = new ImAttachmentDelivery({ maxBytes: bytes.length,
    async sendPrepared(value) {
      prepared++;
      assert.deepEqual(value.buffer, bytes);
      assert.equal(value.name, "photo_.png");
      assert.equal(value.mimeType, "image/png");
      assert.equal(value.fileType, "image");
      assert.equal(value.path, undefined);
    }, async sendTextFallback() { fallbacks++; } });
  assert.equal(await delivery.send({ type: "file", source: "tool_result", name: "photo?.png",
    content: bytes.toString("base64") }), true);
  assert.equal(prepared, 1); assert.equal(fallbacks, 0);
});
