import assert from "node:assert/strict";
import test from "node:test";
import { ToolResultBudget } from "../../src/context/budget/ToolResultBudget.js";
import type { CanonicalMessage } from "../../src/model/index.js";

test("W2-BUDGET-01 tool results preserve distinct turn and call identities", async () => {
  const writes: string[] = [];
  const budget = new ToolResultBudget({ toolResultsDir: "/W2-fixture/results", maxResultSizeChars: 1,
    spillPort: {
      async writeTextIfAbsent(_path, content) { writes.push(content); return { created: true }; },
      async copyFileIfAbsent() { return { created: true }; },
    },
  });
  const message = (toolCallId: string, text: string): CanonicalMessage => ({ role: "user",
    content: [{ type: "tool_result", toolCallId, content: [{ type: "text", text }] }],
  });
  await budget.applyToMessage(message("c", "first result"), { turnId: "a-b" });
  const second = await budget.applyToMessage(message("b-c", "second result"), { turnId: "a" });
  const reference = second.content[0];
  assert.equal(reference.type, "tool_result_reference");
  if (reference.type !== "tool_result_reference") assert.fail("expected reference");
  assert.equal(reference.toolCallId, "b-c", "a prior turn must not substitute its tool-result identity");
  assert.equal(reference.preview, "second result");
  assert.deepEqual(writes, ["first result", "second result"]);
});
