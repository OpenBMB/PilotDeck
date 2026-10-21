import assert from "node:assert/strict";
import test from "node:test";
import { mapA2AArtifactUpdate, mapA2AMessage, mapA2ATaskArtifacts } from "../../../src/adapters/a2a/A2AContentMapper.js";
import { agentMessage, completeParts, invalidParts, taskSnapshot } from "./C-F4-fixtures.js";

test("C F4 message preserves every native Part payload, source and order", () => {
  const input = agentMessage();
  const mapped = mapA2AMessage(input);
  assert.ok(mapped.ok, JSON.stringify(mapped));
  if (!mapped.ok) return;
  assert.equal(mapped.value.source.messageId, input.messageId);
  assert.equal(mapped.value.source.contextId, input.contextId);
  assert.equal(mapped.value.source.taskId, input.taskId);
  assert.deepEqual(mapped.value.parts.map(part => part.content), ["text", "data", "raw", "url", "data", "data", "data", "data", "data"]);
  assert.deepEqual(mapped.value.parts.map(part => part.index), completeParts.map((_, index) => index));
  assert.deepEqual(mapped.value.parts.map(part => part.value), ["first", { answer: 42, items: [true, null] },
    "AAEC/w==", "https://reference.invalid/never-fetch.pdf", null, ["array", 0, false], "scalar", 0, false]);
  assert.equal(mapped.value.parts[2].filename, "bytes.bin");
  assert.equal(mapped.value.parts[2].mediaType, "application/octet-stream");
  assert.deepEqual(mapped.value.parts[0].metadata, { origin: "text" });
  assert.deepEqual(mapped.value.usage, { availability: "unavailable" });
  input.parts[0].metadata!.origin = "mutated";
  assert.deepEqual(mapped.value.parts[0].metadata, { origin: "text" });
});

test("C F4 mapper accepts ProtoJSON base64 input variants without changing the wire source", () => {
  for (const raw of ["AAEC/w==", "AAEC_w==", "AAEC/w", "AAEC_w", "", "AA", "AAA"]) {
    const mapped = mapA2AMessage({ ...agentMessage(), parts: [{ raw }] });
    assert.ok(mapped.ok, `${raw}: ${JSON.stringify(mapped)}`);
    if (mapped.ok) assert.equal(mapped.value.parts[0].value, raw);
  }
});

for (const { name, value } of invalidParts) {
  test(`C F4 mapper rejects ${name} without codec coercion`, () => {
    const mapped = mapA2AMessage({ ...agentMessage(), parts: [value] });
    assert.equal(mapped.ok, false, JSON.stringify(mapped));
  });
}

test("C F4 task keeps status message, history and artifacts as distinct sources", () => {
  const mapped = mapA2ATaskArtifacts(taskSnapshot());
  assert.ok(mapped.ok, JSON.stringify(mapped));
  if (!mapped.ok) return;
  assert.equal(mapped.value.kind, "supported");
  if (mapped.value.kind !== "supported") return;
  assert.equal(mapped.value.statusMessage?.source.messageId, "status-message");
  assert.deepEqual(mapped.value.history?.map(message => message.source.messageId), ["user-1", "status-message"]);
  assert.equal(mapped.value.artifacts.length, 1);
  assert.equal(mapped.value.artifacts[0].artifactId, "artifact-c");
  assert.deepEqual(mapped.value.artifacts[0].parts.map(part => part.value),
    mapped.value.statusMessage?.parts.map(part => part.value));
  assert.deepEqual(mapped.value.usage, { availability: "unavailable" });
});

test("C F4 missing legacy history/status is not synthesized from artifacts", () => {
  const mapped = mapA2ATaskArtifacts({ id: "task-c", contextId: "context-c", artifacts: [{ artifactId: "a", parts: [{ text: "output" }] }] });
  assert.ok(mapped.ok);
  if (!mapped.ok || mapped.value.kind !== "supported") return;
  assert.equal(mapped.value.statusMessage, undefined);
  assert.equal(mapped.value.history, undefined);
});

test("C F4 malformed history/status content cannot be reported supported", () => {
  for (const patch of [
    { history: [{ ...agentMessage(), parts: [{ raw: "!bad!" }] }] },
    { status: { state: "TASK_STATE_COMPLETED", message: { ...agentMessage(), parts: [{ data: undefined }] } } },
  ]) {
    const mapped = mapA2ATaskArtifacts({ ...taskSnapshot(), ...patch });
    assert.ok(!mapped.ok || mapped.value.kind === "unsupported", JSON.stringify(mapped));
  }
});

test("C F4 artifact delta preserves flags independently of task completion", () => {
  for (const append of [false, true]) {
    const mapped = mapA2AArtifactUpdate({ taskId: "task-c", contextId: "context-c", append, lastChunk: true,
      artifact: { artifactId: "artifact-c", parts: structuredClone(completeParts) } });
    assert.ok(mapped.ok, JSON.stringify(mapped));
    if (!mapped.ok) continue;
    assert.equal(mapped.value.source.append, append);
    assert.equal(mapped.value.source.lastChunk, true);
    assert.equal(mapped.value.source.artifactId, "artifact-c");
    assert.deepEqual(mapped.value.parts.map(part => part.value), completeParts.map(part =>
      "text" in part ? part.text : "data" in part ? part.data : "raw" in part ? part.raw : part.url));
    assert.deepEqual(mapped.value.usage, { availability: "unavailable" });
  }
});
