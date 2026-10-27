import assert from "node:assert/strict";
import test from "node:test";
import { mapA2AMessage, mapA2AArtifactUpdate } from "../../../src/adapters/a2a/A2AContentMapper.js";

function freeze(value: unknown): void {
  if (!value || typeof value !== "object") return;
  Object.freeze(value); for (const item of Object.values(value)) freeze(item);
}
const message = (parts: unknown[]) => ({ messageId: "remote-message", contextId: "remote-context", role: "ROLE_AGENT", parts });
const update = (text: string, flags = {}) => ({ taskId: "remote-task", contextId: "remote-context",
  artifact: { artifactId: "remote-artifact", parts: [{ text }] }, ...flags });

test("ordered text and URL references preserve original identities and part positions without reading resources", () => {
  const input = { ...message([{ text: "first" }, { url: "file:///definitely-missing/image.png", filename: "image.png", mediaType: "image/png" },
    { text: "first" }]), referenceTaskIds: ["other-task"], extensions: ["urn:example:extension"],
    metadata: { nested: { value: "remote" } } };
  const before = structuredClone(input); freeze(input);
  const output = mapA2AMessage(input); assert.equal(output.ok, true); if (!output.ok) return;
  assert.deepEqual(input, before); assert.equal(output.value.canonical.role, "assistant");
  assert.deepEqual(output.value.parts.map(part => [part.index, part.content]), [[0, "text"], [1, "url"], [2, "text"]]);
  assert.deepEqual(output.value.canonical.content, [{ type: "text", text: "first" },
    { type: "text", text: "[Remote resource reference]\nURI: file:///definitely-missing/image.png\nFilename: image.png\nMedia type: image/png" },
    { type: "text", text: "first" }]);
  assert.equal(output.value.source.messageId, "remote-message"); assert.equal(Object.hasOwn(output.value.source, "taskId"), false);
  (output.value.source.metadata!.nested as { value: string }).value = "changed";
  output.value.source.referenceTaskIds!.push("new"); assert.deepEqual(input, before);
});

test("direct user messages remain messages and unavailable usage never becomes a native attempt or terminal", () => {
  const output = mapA2AMessage({ messageId: "direct", role: "ROLE_USER", parts: [{ text: "hello" }], metadata: { usage: { tokens: 42 } } });
  assert.equal(output.ok, true); if (!output.ok) return;
  assert.equal(output.value.canonical.role, "user"); assert.equal(output.value.source.kind, "message");
  assert.equal(Object.hasOwn(output.value.source, "taskId"), false);
  assert.deepEqual(output.value.usage, { availability: "unavailable" });
  for (const key of ["attemptId", "stopReason", "receipt", "status"]) assert.equal(Object.hasOwn(output.value, key), false);
});

test("raw and data preserve source values, identities and positions without mutating the input", () => {
  const input = message([{ text: "first" }, { raw: "YQ==", mediaType: "image/png" }, { data: { text: "x" } }]);
  const before = structuredClone(input); freeze(input);
  const output = mapA2AMessage(input); assert.equal(output.ok, true); if (!output.ok) return;
  assert.deepEqual(output.value.parts.map(part => [part.index, part.content, part.value]),
    [[0, "text", "first"], [1, "raw", "YQ=="], [2, "data", { text: "x" }]]);
  assert.equal(output.value.parts[1].mediaType, "image/png");
  assert.equal(output.value.source.messageId, "remote-message");
  assert.equal(output.value.source.contextId, "remote-context");
  assert.deepEqual(output.value.canonical.content, [{ type: "text", text: "first" },
    { type: "text", text: "[Inline resource content]\nBase64: YQ==\nMedia type: image/png" },
    { type: "text", text: '{"text":"x"}' }]);
  (output.value.parts[2].value as { text: string }).text = "changed";
  assert.deepEqual(input, before);
});

test("malformed raw/data, oneof and legacy shapes reject the whole message", () => {
  for (const part of [{ raw: "!invalid" }, { data: { value: Infinity } }, { kind: "text", text: "legacy" },
    { content: { $case: "text", value: "SDK object" } }, { text: "a", url: "https://example.test" }, { url: "" }, { unknown: "media" }]) {
    const input = message([{ text: "must not partially return" }, part]);
    const result = mapA2AMessage(input); assert.equal(result.ok, false); assert.equal(Object.hasOwn(result, "value"), false);
  }
});

test("missing source identities and unsupported role fail rather than generating message/task IDs", () => {
  for (const input of [{ ...message([{ text: "x" }]), messageId: "" }, { ...message([{ text: "x" }]), contextId: undefined },
    { ...message([{ text: "x" }]), role: "agent" }, { ...message([{ text: "x" }]), taskId: "" },
    { ...message([]) }, update("x", { taskId: "" })]) {
    assert.equal(mapA2AMessage(input).ok, false);
  }
  assert.equal(mapA2AArtifactUpdate(update("x", { contextId: "" })).ok, false);
  assert.equal(mapA2AArtifactUpdate({ ...update("x"), artifact: { parts: [{ text: "x" }] } }).ok, false);
});

test("artifact append and lastChunk are exact deltas, immutable and never merged or promoted to task completion", () => {
  const chunks = [update("same"), update("same", { append: true, lastChunk: false }), update("end", { append: true, lastChunk: true })];
  freeze(chunks);
  const mapped = chunks.map(chunk => mapA2AArtifactUpdate(chunk));
  assert.ok(mapped.every(item => item.ok));
  for (const [index, item] of mapped.entries()) {
    if (!item.ok) continue;
    assert.equal(item.value.source.artifactId, "remote-artifact"); assert.equal(item.value.source.taskId, "remote-task");
    assert.equal(item.value.source.append, index > 0); assert.equal(item.value.source.lastChunk, index === 2);
    assert.equal(item.value.canonical.content.length, 1); assert.equal(Object.hasOwn(item.value, "status"), false);
    assert.deepEqual(item.value.usage, { availability: "unavailable" });
  }
  assert.deepEqual(mapA2AArtifactUpdate(chunks[1]), mapA2AArtifactUpdate(chunks[1]));
  assert.equal(mapA2AArtifactUpdate(update("x", { append: "true" })).ok, false);
  assert.equal(mapA2AArtifactUpdate(update("x", { lastChunk: 1 })).ok, false);
});

test("artifact and part metadata are detached; malformed JSON metadata is explicitly rejected", () => {
  const input = { ...update("x"), metadata: { source: { value: "event" } }, artifact: { artifactId: "a", name: "Output",
    description: "Remote output", extensions: ["urn:test"], metadata: { nested: [1] },
    parts: [{ url: "https://not-contacted.invalid/data", metadata: { nested: [2] } }] } };
  const before = structuredClone(input); freeze(input);
  const output = mapA2AArtifactUpdate(input); assert.equal(output.ok, true); if (!output.ok) return;
  (output.value.source.metadata!.nested as number[]).push(3);
  (output.value.parts[0].metadata!.nested as number[]).push(4);
  assert.deepEqual(input, before);
  const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic;
  for (const metadata of [cyclic, { fn() {} }, { value: Infinity }, { date: new Date() }]) {
    assert.equal(mapA2AMessage({ ...message([{ text: "x" }]), metadata }).ok, false);
  }
});
