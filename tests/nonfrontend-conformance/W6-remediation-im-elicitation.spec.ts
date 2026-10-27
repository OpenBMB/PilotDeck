import assert from "node:assert/strict";
import test from "node:test";
import { ImElicitationHelper } from "../../src/adapters/channel/protocol/ImElicitationHelper.js";
import type { Gateway, GatewayEvent } from "../../src/gateway/index.js";

function event(requestId: string): GatewayEvent & { type: "elicitation_request" } {
  return { type: "elicitation_request", requestId, toolCallId: "tool", toolName: "ask", questions: [
    { question: "single", header: "One", options: [{ label: "alpha", description: "A" }, { label: "beta", description: "B" }] },
    { question: "multiple", header: "Many", multiSelect: true,
      options: [{ label: "first", description: "1" }, { label: "second", description: "2" }] },
  ] };
}

test("IM elicitation maps one reply per original question and delegates exactly once", async () => {
  const helper = new ImElicitationHelper(); const answers: unknown[] = [];
  const gateway = { async respondElicitation(input: unknown) { answers.push(input); } } as Gateway;
  const text = helper.capture("chat", "session", event("request"));
  assert.match(text, /single/); assert.match(text, /multiple/);
  await helper.answer("chat", "2,1", gateway);
  assert.deepEqual(answers, [{ sessionKey: "session", requestId: "request", answer: {
    type: "answered", answers: { single: "beta", multiple: ["second", "first"] },
  } }]);
  await helper.answer("chat", "1", gateway); assert.equal(answers.length, 1);
  assert.equal(helper.hasPending("chat"), false);
});

test("IM elicitation propagates uncertain delegation failure without replay or retiring a replacement", async () => {
  const helper = new ImElicitationHelper();
  const failure = new Error("response acknowledgement lost"); let calls = 0;
  const gateway = { async respondElicitation() { calls++; helper.capture("chat", "replacement", event("new")); throw failure; } } as unknown as Gateway;
  helper.capture("chat", "original", event("old"));
  await assert.rejects(helper.answer("chat", "1", gateway), error => error === failure);
  assert.equal(calls, 1); assert.equal(helper.hasPending("chat"), true);
  let delivered: unknown;
  await helper.answer("chat", "0", { async respondElicitation(input: unknown) { delivered = input; } } as Gateway);
  assert.deepEqual(delivered, { sessionKey: "replacement", requestId: "new", answer: { type: "cancelled", reason: "user cancelled" } });
  assert.equal(helper.hasPending("chat"), false);
});
