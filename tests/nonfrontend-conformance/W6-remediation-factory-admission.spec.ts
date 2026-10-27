import assert from "node:assert/strict";
import test from "node:test";
import { createSidecarExecution } from "../../src/cli/pilotdeck-agent-loop-default-factory.js";

function create(payload: Record<string, unknown>, calls: unknown[] = []) {
  return createSidecarExecution({
    request: { kind: "request", method: "execute", messageId: "original-message", requestId: "original-request",
      operationId: "original-operation", runId: "original-run", sessionId: "original-session", turnId: "original-turn", payload },
    abortSignal: new AbortController().signal,
    async callModule(call) { calls.push(call); throw new Error("preflight admitted before malformed input refusal"); },
  });
}

const malformed = [
  { name: "unknown role", messages: [{ role: "system", content: "original" }] },
  { name: "unknown block beside valid text", messages: [{ role: "user", content: [{ type: "text", text: "original" }, { type: "future_block", data: "must not drop" }] }] },
  { name: "invalid text", messages: [{ role: "assistant", content: [{ type: "text", text: 42 }] }] },
  { name: "nonarray messages", messages: { role: "user", content: "original" } },
  { name: "null message", messages: [null] },
  { name: "nonarray content", messages: [{ role: "user", content: {} }] },
  { name: "nested unknown tool result", messages: [{ role: "user", content: [{ type: "tool_result", toolCallId: "original-tool", content: [{ type: "future_block" }] }] }] },
];
for (const { name, ...payload } of malformed) for (const override of [false, true]) for (const preflight of [false, true]) test(`default factory refuses ${name} before host preflight (override ${override}, preflight ${preflight})`, async () => {
  const calls: unknown[] = [];
  await assert.rejects(create({ ...(override ? { contextOverride: payload } : payload),
    ...(preflight ? { hostModules: { capability: { methods: ["plan_todo"] } } } : {}) }, calls), error => error instanceof TypeError);
  assert.equal(calls.length, 0);
});

test("default factory validates original entry mapping before host preflight", async () => {
  const calls: unknown[] = [];
  await assert.rejects(create({ messages: [{ role: "user", content: "original" }], messageEntries: [],
    hostModules: { capability: { methods: ["plan_todo"] } } }, calls), /Initial entry mapping length mismatch/);
  assert.equal(calls.length, 0);
});

test("default factory preserves canonical empty messages and original entry alignment", async () => {
  const messages = [{ role: "user", content: [] }, { role: "assistant", content: [{ type: "text", text: "original" }] }];
  const entries = [{ entryId: "empty-original", position: 3 }, { entryId: "answer-original", position: 4 }];
  const execution = await create({ messages, messageEntries: entries });
  assert.deepEqual(execution.input.turn.messages, messages);
  assert.deepEqual(execution.input.turn.messageEntries, entries);
});

test("default factory retains legacy string/image input, task fallback and explicit empty override", async () => {
  const legacy = await create({ messages: [{ role: "user", content: "original", images: [{ type: "image_url", image_url: { url: "data:image/png;base64,YQ==" } }] }] });
  assert.deepEqual(legacy.input.turn.messages, [{ role: "user", content: [{ type: "text", text: "original" }, { type: "image", source: "base64", mimeType: "image/png", data: "YQ==" }] }]);
  assert.deepEqual((await create({ task: { prompt: "original task" } })).input.turn.messages, [{ role: "user", content: [{ type: "text", text: "original task" }] }]);
  assert.deepEqual((await create({ task: { prompt: "must not replace override" }, contextOverride: { messages: [] } })).input.turn.messages, []);
});
