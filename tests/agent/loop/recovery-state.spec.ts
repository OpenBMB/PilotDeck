import { createTestAgentLoop } from "../../helpers/agentLoopFixture.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { ToolRegistry } from "../../../src/tool/index.js";
import type { CanonicalModelRequest } from "../../../src/model/index.js";
import assert from "node:assert/strict";
import test from "node:test";
import { ModelRecoveryState } from "../../../src/agent/loop/recovery/ModelRecoveryState.js";
import { TransientRecoveryPrompts } from "../../../src/agent/loop/recovery/modelRecoveryMessages.js";
import { ToolFailureRecovery } from "../../../src/agent/loop/recovery/toolFailureRecovery.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";

function invalid(message = "missing path"): PilotDeckToolResult[] {
  return [{
    type: "error", toolCallId: "call", toolName: "read_file", content: [],
    error: { code: "invalid_tool_input", message }, startedAt: "start", completedAt: "end"
  }];
}

test("tool progress resets output recovery but preserves independent run guards", () => {
  const recovery = new ModelRecoveryState();
  recovery.markAttempt("compact"); recovery.markAttempt("reasoningContent");
  recovery.markAttempt("outputRetry"); recovery.markAttempt("emptyRetry"); recovery.markAttempt("imageStrip");
  recovery.increment("output"); recovery.increment("empty"); recovery.increment("stream");
  recovery.increment("json"); recovery.increment("unknownFinish");
  recovery.resetAfterToolProgress();
  assert.equal(recovery.count("output"), 0);
  assert.equal(recovery.count("empty"), 0);
  for (const kind of ["stream", "json", "unknownFinish"] as const) assert.equal(recovery.count(kind), 1);
  for (const kind of ["compact", "reasoningContent"] as const) assert.equal(recovery.attempted(kind), true);
  for (const kind of ["outputRetry", "emptyRetry", "imageStrip"] as const) assert.equal(recovery.attempted(kind), false);
  assert.equal(new ModelRecoveryState().attempted("compact"), false);
});

test("identical invalid tools receive one grace prompt, changed failures restart the guard", () => {
  const recovery = new ToolFailureRecovery();
  assert.deepEqual(Array.from({ length: 4 }, () => recovery.observeInvalid(invalid())), ["continue", "continue", "prompt", "stop"]);
  assert.equal(recovery.repeatedInvalidCount, 4);
  assert.equal(recovery.observeInvalid(invalid("different error")), "continue");
  assert.equal(recovery.repeatedInvalidCount, 1);
  recovery.resetAfterNonInvalidBatch([]);
  assert.equal(recovery.observeInvalid(invalid()), "continue");
  assert.equal(new ToolFailureRecovery().observeInvalid(invalid()), "continue");
});

test("transient recovery prompts expire without removing user or unrelated synthetic messages", () => {
  const prompts = new TransientRecoveryPrompts();
  const user: CanonicalMessage = { role: "user", content: [{ type: "text", text: "continue" }] };
  const unrelated: CanonicalMessage = { ...user, metadata: { synthetic: true, transient: true, transientId: "other" } };
  const transient = prompts.create("retry", "empty_response_retry");
  assert.deepEqual(prompts.consume([user, transient, unrelated]), [user, unrelated]);
  assert.deepEqual(prompts.consume([transient]), [transient]);
  assert.notEqual(prompts.create("retry", "empty_response_retry").metadata?.transientId, transient.metadata?.transientId);
});

test("empty output retries remain local to each run and transient prompts never become durable", async () => {
  const requests: CanonicalModelRequest[] = [];
  const durable: CanonicalMessage[] = [];
  const loop = createTestAgentLoop({
    provider: "p", model: "m", cwd: "/workspace", maxOutputTokens: 100,
    permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false, bypassAvailable: false }),
  }, {
    router: {
      decide: async () => ({ provider: "p", model: "m", scenarioType: "default", isSubagent: false, orchestrating: false, resolvedFrom: "explicit", mutations: {} }),
      execute: async function* (_decision, request) {
        requests.push(structuredClone(request));
        yield { type: "message_start", role: "assistant" };
        if (requests.length % 2 === 0) yield { type: "text_delta", text: "done" };
        yield { type: "message_end", finishReason: "stop" };
      },
      stream: async function* () {},
    },
    tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } },
  });
  for (const turnId of ["first", "second"]) {
    const iterator = loop.run({
      turn: { sessionId: "s", turnId, messages: [{ role: "user", content: [{ type: "text", text: "answer" }] }] },
      host: { persistence: { onDurableMessage: message => { durable.push(message); } } },
    });
    let next = await iterator.next();
    while (!next.done) next = await iterator.next();
    assert.equal(next.value.result.type, "success");
    assert.ok(next.value.messages.every(message => message.metadata?.transient !== true));
  }
  assert.equal(requests.length, 4);
  assert.equal(requests[0]!.maxOutputTokens, requests[2]!.maxOutputTokens);
  assert.ok(requests[1]!.messages.some(message => message.metadata?.purpose === "empty_response_retry"));
  assert.ok(requests[3]!.messages.some(message => message.metadata?.purpose === "empty_response_retry"));
  assert.ok(durable.every(message => message.metadata?.transient !== true));
});
