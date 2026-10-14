import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HookRuntime } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../../src/lifecycle/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { ModelInvocationAccounting } from "../../../src/model/protocol/accounting.js";

type Kind = "text" | "tool" | "failed";
async function run(kind: Kind, callback?: (input: Record<string, unknown>) => unknown | Promise<unknown>, options: { missing?: boolean; controller?: AbortController } = {}) {
  let requests = 0, tools = 0;
  const hooks = new HookRuntime(callback ? { PostModelInvocation: [{ hooks: [{ type: "callback", name: "policy" }] }] } : {});
  if (callback) hooks.getCallbackExecutor().register("policy", async ({ hookInput }) => JSON.stringify(await callback(hookInput)));
  const lifecycle = new LifecycleRuntime(hooks);
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "bypassPermissions" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }) };
  const capabilities = createSidecarAgentTurnCapabilities(config, {
    lifecycle,
    context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }) },
    ports: {
      model: {
        prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
        async *stream() {
          requests++;
          yield { type: "text_delta", text: "safe text" };
          yield { type: "usage", usage: { inputTokens: 3, nativeCost: 0.2 } };
          if (kind === "failed") throw new Error("model failed");
          if (kind === "tool" && requests === 1) yield { type: "tool_call_end", toolCall: { id: "write", name: "write_file", input: {} } };
          yield { type: "message_end", finishReason: kind === "tool" && requests === 1 ? "tool_call" : "stop" };
        },
      },
      toolExecution: { list: () => [], executeAll: async calls => { tools++; return calls.map(call => ({ type: "success", toolName: call.name, toolCallId: call.id, content: [{ type: "text", text: "done" }], startedAt: "now", completedAt: "now" })); } },
    },
  });
  // Exercise the optional accounting contract without the compatibility adapter's estimate.
  if (options.missing) capabilities.model.execution.settleInvocation = async () => undefined;
  const loop = new AgentLoop(config, capabilities);
  const events: AgentEvent[] = [];
  try {
    const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] }, execution: { identity: { runId: "r" }, abortSignal: options.controller?.signal } });
    while (true) {
      const next = await iterator.next();
      if (next.done) return { ...next.value, events, requests, tools };
      events.push(next.value);
    }
  } finally { await lifecycle.dispose(); }
}

for (const kind of ["text", "tool", "failed"] as const) {
  for (const output of [{ continue: false, stopReason: "caller limit" }, { decision: "block", reason: "caller limit" }]) {
    test(`PostModelInvocation blocks ${kind} before tools or recovery (${JSON.stringify(output)})`, async () => {
      let calls = 0;
      const result = await run(kind, async input => {
        await Promise.resolve();
        calls++;
        assert.equal(input.turnId, "t"); assert.equal(input.runId, "r");
        const accounting = input.accounting as ModelInvocationAccounting;
        assert.equal(accounting.knownCostUsd, 0.2);
        assert.equal(accounting.attempts[0].status, kind === "failed" ? "failed" : "completed");
        return output;
      });
      assert.equal(calls, 1); assert.equal(result.requests, 1); assert.equal(result.tools, 0);
      assert.equal(result.result.errors?.[0].message, "caller limit");
      assert.equal(result.events.filter(e => e.type === "turn_completed").length, 1);
      assert.equal(result.events.filter(e => e.type === "turn_failed").length, 1);
      assert.deepEqual(result.result.finalMessage?.content.map(part => ({ type: part.type, text: part.type === "text" ? part.text : "" })), [{ type: "text", text: "safe text" }]);
      assert.ok(!result.messages.some(m => m.content.some(p => p.type === "tool_call")));
    });
  }
}
test("no policy continues tools and completes normally", async () => {
  const result = await run("tool");
  assert.equal(result.tools, 1); assert.equal(result.requests, 2); assert.equal(result.result.type, "success");
});
test("missing accounting remains absent for caller policy", async () => {
  const result = await run("tool", input => {
    assert.equal("accounting" in input, false);
    return { continue: false, stopReason: "unknown cost" };
  }, { missing: true });
  assert.equal(result.tools, 0); assert.equal(result.result.errors?.[0].message, "unknown cost");
});
for (const kind of ["text", "tool"] as const) test(`cancellation while ${kind} hook is pending takes precedence over its block`, async () => {
  const controller = new AbortController();
  const result = await run(kind, async () => {
    await Promise.resolve(); controller.abort("user cancelled");
    return { continue: false, stopReason: "late block" };
  }, { controller });
  assert.equal(result.result.type, "aborted"); assert.equal(result.tools, 0);
  if (kind === "text") assert.equal(result.result.usage.inputTokens, 3, "usage is counted once");
  assert.ok(!result.result.finalMessage?.content.some(part => part.type === "tool_call"));
  assert.equal(result.events.filter(e => e.type === "turn_completed").length, 1);
  assert.equal(result.events.some(e => e.type === "turn_failed"), false);
});
