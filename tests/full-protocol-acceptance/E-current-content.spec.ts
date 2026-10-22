import assert from "node:assert/strict";
import test from "node:test";
import { mapA2AMessage, isA2AFirstSendRequest } from "../../src/adapters/a2a/A2AContentMapper.js";
import "../adapters/acp/E-F2-load.spec.js";

test("current A2A raw data and URL support preserves content and rejects malformed counterparts", () => {
  const message = { messageId: "original-message", role: "ROLE_USER", parts: [{ text: "first" },
    { raw: "AA==", mediaType: "image/png" }, { data: { text: "x" } }, { url: "https://example.test/resource" }] };
  const before = structuredClone(message), mapped = mapA2AMessage(message);
  assert.equal(mapped.ok, true); if (!mapped.ok) return;
  assert.deepEqual(mapped.value.parts.map(part => part.content), ["text", "raw", "data", "url"]);
  assert.equal(mapped.value.parts[1].value, "AA=="); assert.deepEqual(mapped.value.parts[2].value, { text: "x" });
  assert.deepEqual(message, before); assert.equal(mapped.value.source.messageId, message.messageId);
  const configuration = { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true };
  assert.equal(isA2AFirstSendRequest({ message, configuration }), true);
  for (const part of [{ text: "a", url: "https://example.test" }, { raw: "A===" }, { raw: "!not-base64" },
    { data: Number.NaN }, { url: "" }, { kind: "text", text: "legacy" }, { content: { $case: "text", value: "SDK object" } }, { text: "x", metadata: "invalid" }]) {
    const malformed = { ...message, parts: [message.parts[0], part] };
    assert.equal(mapA2AMessage(malformed).ok, false, JSON.stringify(part));
    assert.equal(isA2AFirstSendRequest({ message: malformed, configuration }), false);
  }
  assert.equal(isA2AFirstSendRequest({ message: { ...message, taskId: "old-task" }, configuration }), false);
  assert.equal(isA2AFirstSendRequest({ message, configuration, tenant: "foreign" }), false);
  assert.equal(isA2AFirstSendRequest({ message: { ...message, parts: [{ text: "x".repeat(1024 * 1024) }] }, configuration }), false);
});
