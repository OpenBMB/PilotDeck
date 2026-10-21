import assert from "node:assert/strict";
import test from "node:test";
import { acceptedUnknownFeePlan, type AcceptedUnknownFee } from "./C-M1-desktop-source.js";

test("explicit unknown-fee acceptance admits only this decision and bounds short encoded input without claiming tokens", async () => {
  const decision: AcceptedUnknownFee = { mode: "user-accepted-unknown-fee", userDecision: "你就用吧，大大方方的用", budgetIntentCny: 100 };
  const plan = acceptedUnknownFeePlan(decision);
  assert.match(plan.quotaEvidence, /no proven cost upper bound/);
  assert.equal(await plan.encodedInputUpper({ text: "中文" }), Buffer.byteLength(JSON.stringify({ text: "中文" }), "utf8"));
  await assert.rejects(plan.encodedInputUpper({ text: "x".repeat(65537) }), /byte cap/);
  assert.throws(() => acceptedUnknownFeePlan({ ...decision, budgetIntentCny: 0 } as unknown as AcceptedUnknownFee));
  assert.throws(() => acceptedUnknownFeePlan({ ...decision, userDecision: "implicit" } as unknown as AcceptedUnknownFee));
});
