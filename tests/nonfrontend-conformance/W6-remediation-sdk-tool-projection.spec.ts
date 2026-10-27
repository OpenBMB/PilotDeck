import assert from "node:assert/strict";
import test from "node:test";
import { createQueryWithTransport } from "../../packages/sdk/src/client.js";
import { PILOTDECK_TOOL_ERROR_CODES } from "../../src/tool/protocol/errors.js";

const terminal = (fields: Record<string, unknown> = {}) => ({
  type: "tool_call_finished", toolCallId: "original-call", toolName: "original-tool", ok: true, ...fields,
});

async function receive(event: Record<string, unknown>) {
  let dispatches = 0;
  const query = createQueryWithTransport("input", { gatewayUrl: "ws://controlled", authToken: "local" }, {
    async connect() { return { mode: "remote", capabilities: [] }; },
    async request(method) { return method === "new_session" ? { sessionKey: "session" } : {}; },
    stream() { dispatches++; return { async *[Symbol.asyncIterator]() { yield event as never; } }; },
    close() {},
  });
  try { return (await query.next()).value; }
  finally { await query.close(); assert.equal(dispatches, 1); }
}

test("SDK refuses malformed existing tool terminal projection before public message delivery", async () => {
  for (const invalid of [
    terminal({ ok: "true" }), terminal({ toolCallId: 1 }),
    terminal({ ok: false, errorCode: "future-tool-error" }),
    terminal({ images: [{ mimeType: "image/png", data: "AA==", detail: "future" }] }),
    terminal({ images: [{ mimeType: "image/png", data: "AA==", bytes: -1 }] }),
    terminal({ resultBytes: -1 }), terminal({ resultLineCount: 0.5 }),
  ]) await assert.rejects(receive(invalid), /[Ii]nvalid.*tool/);
});

test("SDK preserves original error codes, unknown outcome, image fields and opaque data", async () => {
  for (const errorCode of PILOTDECK_TOOL_ERROR_CODES) {
    const message = await receive(terminal({ ok: false, errorCode }));
    assert.equal(message.type, "tool.failed"); assert.equal(message.errorCode, errorCode);
    assert.equal(message.toolCallId, "original-call");
  }
  const images = [{ mimeType: "image/png", data: "AA==", bytes: 1, detail: "high" }];
  const data = { opaque: { future: [null, 1, "value"] } };
  const message = await receive(terminal({ images, data, resultBytes: 0, resultLineCount: 0 }));
  assert.equal(message.type, "tool.completed"); assert.deepEqual(message.images, images); assert.deepEqual(message.data, data);
});
