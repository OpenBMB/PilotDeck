import assert from "node:assert/strict";
import test from "node:test";
import { createBudgetHooks } from "../examples/budget-hook.mjs";
const bill = (id, cost) => ({ invocationId: id, knownCostUsd: cost ?? 0, attempts: [{ costUsd: cost }] });
test("caller policy deduplicates and isolates sessions, and gates later requests", () => {
  const hooks = createBudgetHooks(0.5);
  const after = hooks.PostModelInvocation[0].hooks[0];
  assert.deepEqual(after({ accounting: bill("a", 0.3) }), {});
  assert.deepEqual(after({ accounting: bill("a", 0.3) }), {});
  assert.equal(after({ accounting: bill("b", 0.2) }).continue, false);
  assert.equal(hooks.UserPromptSubmit[0].hooks[0]().continue, false);
  assert.deepEqual(createBudgetHooks(0.5).PostModelInvocation[0].hooks[0]({ accounting: bill("a", 0.3) }), {});
});
test("caller policy distinguishes unknown cost from a real zero", () => {
  const hooks = createBudgetHooks(0.5);
  const after = hooks.PostModelInvocation[0].hooks[0];
  assert.deepEqual(after({ accounting: bill("free", 0) }), {});
  assert.equal(after({ accounting: bill("unknown", undefined) }).continue, false);
  assert.equal(hooks.UserPromptSubmit[0].hooks[0]().continue, false);
  assert.equal(createBudgetHooks(1).PostModelInvocation[0].hooks[0]({}).continue, false);
});
