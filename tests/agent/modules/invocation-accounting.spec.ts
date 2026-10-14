import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { finalizeDefaultRequestContext } from "../../../src/agent/request/DefaultRequestPolicy.js";
import assert from "node:assert/strict";
import test from "node:test";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModelInvokerPort, HostModelModuleMethod, HostBudgetModuleMethod, ModuleCallRequest } from "../../../src/agent/modules/protocol.js";

const request = { provider: "p", model: "m", messages: [] };
const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "invocation" };
const prepare: ModelInvokerPort["prepare"] = async ({ request }) => ({ request, provider: request.provider, model: request.model });

for (const kind of ["zero", "unknown", "estimated", "throw"] as const) {
  test(`compatibility accounting preserves ${kind} provenance and repeated settlement`, async () => {
    const port = withInvocationAccounting({ prepare, async *stream() {
      if (kind === "zero") yield { type: "usage", usage: { nativeCost: 0 } };
      if (kind === "throw") { yield { type: "usage", usage: { nativeCost: 0.2 } }; throw new Error("partial failure"); }
      yield { type: "text_delta", text: "hello" };
    } }, kind === "estimated" || kind === "zero" ? () => 0.4 : undefined);
    const prepared = await port.prepare({ request, context });
    const consume = async () => { for await (const _ of port.stream({ prepared, context })) { /* consume */ } };
    if (kind === "throw") await assert.rejects(consume, /partial failure/); else await consume();
    const bill = (await port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.coverage, "single_attempt_estimate");
    assert.equal(bill.attempts.length, 1);
    assert.equal(bill.knownCostUsd, kind === "estimated" ? 0.4 : kind === "throw" ? 0.2 : 0);
    assert.equal(bill.attempts[0]?.costSource, kind === "unknown" ? "unknown" : kind === "estimated" ? "compatibility_estimate" : "provider_reported");
    assert.equal(bill.attempts[0]?.status, kind === "throw" ? "failed" : "completed");
    assert.deepEqual(await port.settleInvocation!({ prepared, context }), bill);
    bill.attempts.length = 0;
    assert.equal((await port.settleInvocation!({ prepared, context }))?.attempts.length, 1);
  });
}

test("sidecar settles after close, replays without execution, without a budget policy", async () => {
  let requests = 0;
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const, permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default", canPrompt: false }) };
  const dispatcher = createSidecarDefaultModuleDispatcher({
    steerCommit: new HostSteerCommit(undefined, message => message),
    config, input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
    checkpoint: new HostToolCheckpoint({}), capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    modules: {
      requestPolicy: { finalize: finalizeDefaultRequestContext },
      model: { execution: { prepare, async *stream() { requests++; yield { type: "usage", usage: { nativeCost: 0.25 } }; yield { type: "text_delta", text: "never consumed" }; } } },
      capability: { execution: { list: () => [], execute: async () => { throw new Error("unused"); } } as never,
        runtimeContext: { bindTurn: () => ({ permissionContext: () => config.permissionContext, toolRuntimeContext: () => ({} as never), executionContext: () => ({} as never), contextIdentity: source => ({ ...(source ?? {}) }) }) } },
    },
  });
  const call = async (input: Omit<ModuleCallRequest, "kind" | "messageId" | "method">) => {
    const handler = dispatcher.handlers[input.module as "model" | "budget"]!;
    return { kind: "response" as const, messageId: "response", inReplyTo: input.requestId, ok: true, payload: await handler({ ...input, kind: "request", messageId: "call", method: "module_call" }) };
  };
  const methods = dispatcher.manifest.hostModules as { model: { methods: HostModelModuleMethod[] }; budget: { methods: HostBudgetModuleMethod[] } };
  const port = createHostModelInvokerPort(call, { methods: methods.model.methods });
  try {
    const prepared = await port.prepare({ request, context });
    for await (const event of port.stream({ prepared, context })) { if (event.type === "usage") break; }
    const bill = (await port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.knownCostUsd, 0.25);
    assert.deepEqual(await port.settleInvocation!({ prepared, context }), bill);
    assert.equal(requests, 1);
  } finally { await dispatcher.dispose(); }
});
