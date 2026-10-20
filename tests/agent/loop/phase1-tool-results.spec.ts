import assert from "node:assert/strict";
import test from "node:test";
import { ensureToolResultPairing } from "../../../src/agent/loop/tools/ensureToolResultPairing.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";

const calls = [{ id: "one", name: "read_file", input: {} }, { id: "two", name: "read_file", input: {} }];
const now = () => new Date(0);

test("pairing preserves real results in call order and compensates only missing results", () => {
  const second = result("two");
  const paired = ensureToolResultPairing(calls, [second], now);
  assert.equal(paired[0].toolCallId, "one");
  assert.equal(paired[0].type, "error");
  assert.equal(paired[1], second);
  const first = result("one");
  assert.deepEqual(ensureToolResultPairing(calls, [second, first], now), [first, second]);
});

test("orphan results are rejected instead of silently discarded", () => {
  assert.throws(() => ensureToolResultPairing(calls, [result("other")], now), /orphan.*other/i);
  assert.throws(() => ensureToolResultPairing([], [result("other")], now), /orphan.*other/i);
});

test("duplicate results are rejected whether identical or conflicting", () => {
  const first = result("one");
  assert.throws(() => ensureToolResultPairing(calls, [first, first], now), /duplicate.*one/i);
  assert.throws(() => ensureToolResultPairing(calls, [first, { ...first, content: [] }], now), /duplicate.*one/i);
});

test("duplicate call identities cannot consume or fabricate multiple results", () => {
  assert.throws(() => ensureToolResultPairing([calls[0], calls[0]], [result("one")], now), /duplicate.*one/i);
});

test("invalid result batches are rejected before missing-result compensation starts", () => {
  assert.throws(() => ensureToolResultPairing(calls, [result("other")], () => assert.fail("compensation started")), /orphan/i);
});

function result(toolCallId: string): PilotDeckToolResult {
  return { type: "success", toolCallId, toolName: "read_file", content: [{ type: "text", text: "actual output" }],
    startedAt: "now", completedAt: "now" };
}
