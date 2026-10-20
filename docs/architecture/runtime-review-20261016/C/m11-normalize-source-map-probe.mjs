import assert from "node:assert/strict";
import { normalizeMessagesWithSources } from "../../../../src/agent/loop/model/modelRequestAssembly.ts";

const messages = [
  message("user", "u"),
  message("assistant", "a1"),
  message("assistant", "a2"),
  { role: "assistant", content: [] },
  { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] },
  message("assistant", "a3"),
];
const normalized = normalizeMessagesWithSources(messages);
const result = {
  inputCount: messages.length,
  outputCount: normalized.messages.length,
  outputTexts: normalized.messages.map(item => item.content.map(block => block.type === "text" ? block.text : block.type)),
  sourceIndices: normalized.sources,
  mergedAssistantContent: normalized.messages[1]?.content,
  toolCallBoundary: normalized.messages[2]?.content,
};
console.log(JSON.stringify(result, null, 2));

assert.equal(result.inputCount, 6);
assert.equal(result.outputCount, 4);
assert.deepEqual(result.outputTexts, [["u"], ["a1", "a2"], ["tool_call"], ["a3"]]);
assert.deepEqual(result.sourceIndices, [[0], [1, 2, 3], [4], [5]]);
assert.deepEqual(result.mergedAssistantContent.map(block => block.text), ["a1", "a2"]);
assert.equal(result.toolCallBoundary[0].type, "tool_call");

function message(role, text) {
  return { role, content: [{ type: "text", text }] };
}
