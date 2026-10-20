import assert from "node:assert/strict";
import test from "node:test";
import { HookRuntime, type HookRuntimeRunInput } from "../../src/extension/hooks/execution/HookRuntime.js";
import { copyHookExecutionIdentity, type HookExecutionIdentity } from "../../src/extension/hooks/protocol/input.js";
import { LifecycleRuntime } from "../../src/lifecycle/runtime/LifecycleRuntime.js";
import type { LifecycleDispatchInput } from "../../src/lifecycle/protocol/payloads.js";
import { createSidecarDefaultModuleDispatcher } from "../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostSteerCommit } from "../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { ModuleCallRequest } from "../../src/agent/modules/protocol.js";

const baseInput = { sessionId: "session", transcriptPath: "", cwd: "/workspace" };
const identity = { sessionId: "session", turnId: "turn", runId: "run", operationId: "parent", requestId: "dispatch", messageId: "message", idempotencyKey: "parent-key" };
const hookInput = { ...baseInput, hookEventName: "PreModelRequest" as const };

function hooks() {
  const runtime = new HookRuntime({ PreModelRequest: [{ hooks: [{ type: "callback", name: "effect" }] }] });
  const inputs: Record<string, unknown>[] = [];
  runtime.getCallbackExecutor().register("effect", ({ hookInput }) => { inputs.push(hookInput); return "{}"; });
  return { runtime, inputs };
}

test("identity copies only declared fields, freezes them and rejects malformed or conflicting envelopes", () => {
  const source = { ...identity, untrusted: "not copied" };
  const copied = copyHookExecutionIdentity(source, { sessionId: "session", turnId: "turn" })!;
  assert.deepEqual(copied, identity);
  assert.notEqual(copied, source);
  assert.equal(Object.isFrozen(copied), true);
  source.operationId = "changed";
  assert.equal(copied.operationId, "parent");
  assert.equal(copyHookExecutionIdentity(undefined, baseInput), undefined);
  for (const invalid of [null, [], "fake", { ...identity, runId: " " }, { ...identity, operationId: 1 },
    { ...identity, requestId: "" }, { ...identity, sessionId: "other" }, { ...identity, turnId: "other" }]) {
    assert.throws(() => copyHookExecutionIdentity(invalid as HookExecutionIdentity, { sessionId: "session", turnId: "turn" }), TypeError);
  }
});

test("Lifecycle forwards a copied frozen host envelope independently of payload impersonation", async t => {
  const { runtime, inputs } = hooks();
  t.after(() => runtime.dispose());
  const seen: HookRuntimeRunInput[] = [];
  const run = runtime.run.bind(runtime);
  t.mock.method(runtime, "run", async (input: HookRuntimeRunInput) => { seen.push(input); return run(input); });
  const lifecycle = new LifecycleRuntime(runtime);
  const forged = { ...identity, operationId: "payload-forgery" };
  await lifecycle.dispatch({ event: "PreModelRequest", baseInput, execution: identity, payload: { execution: forged } });
  assert.deepEqual(seen[0]!.execution, identity);
  assert.notEqual(seen[0]!.execution, identity);
  assert.equal(Object.isFrozen(seen[0]!.execution), true);
  assert.deepEqual(inputs[0]!.execution, forged, "ordinary payload is not promoted to trusted identity");
  await lifecycle.dispatch({ event: "PreModelRequest", baseInput });
  assert.equal(seen[1]!.execution, undefined);
  assert.equal(Object.hasOwn(inputs[1]!, "execution"), false, "host envelope is not injected into external payload");
});

test("Lifecycle and direct Hook callers reject supplied scope conflicts before any side effect", async t => {
  const { runtime, inputs } = hooks();
  t.after(() => runtime.dispose());
  const lifecycle = new LifecycleRuntime(runtime);
  for (const execution of [{ ...identity, sessionId: "other" }, { ...identity, runId: "" }]) {
    await assert.rejects(lifecycle.dispatch({ event: "PreModelRequest", baseInput, execution }), TypeError);
  }
  await assert.rejects(lifecycle.dispatch({ event: "PreModelRequest", baseInput, execution: identity, payload: { sessionId: "forged" } }), TypeError);
  await assert.rejects(runtime.run({ event: "PreModelRequest", cwd: baseInput.cwd, hookInput: { ...hookInput, turnId: "other" }, execution: identity }), TypeError);
  await assert.rejects(runtime.run({ event: "PreModelRequest", cwd: baseInput.cwd, hookInput, execution: { ...identity, messageId: " " } }), TypeError);
  assert.equal(inputs.length, 0);
  await runtime.run({ event: "PreModelRequest", cwd: baseInput.cwd, hookInput });
  assert.equal(inputs.length, 1);
});

test("Hook admission snapshots identity before queueing and preserves legitimate repeated events", async t => {
  const { runtime, inputs } = hooks();
  t.after(() => runtime.dispose());
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  runtime.getCallbackExecutor().register("effect", async () => {
    calls++;
    if (calls === 1) { entered(); await gate; }
    return "{}";
  });
  const admitted: HookRuntimeRunInput[] = [];
  const prototype = Object.getPrototypeOf(runtime);
  const runActive = prototype.runActive;
  t.mock.method(prototype, "runActive", function (this: HookRuntime, input: HookRuntimeRunInput) {
    admitted.push(input);
    return runActive.call(this, input);
  });
  const first = runtime.run({ event: "PreModelRequest", cwd: baseInput.cwd, hookInput, execution: identity });
  await started;
  const secondIdentity = { ...identity, requestId: "next-dispatch", messageId: "next-message" };
  const queued = { event: "PreModelRequest" as const, cwd: baseInput.cwd, hookInput, execution: secondIdentity };
  const second = runtime.run(queued);
  secondIdentity.operationId = "mutated";
  queued.execution = { ...secondIdentity, requestId: "replaced" };
  release();
  await Promise.all([first, second]);
  assert.equal(calls, 2, "same event and parent key are not handler deduplication keys");
  assert.equal(admitted[1]!.execution!.operationId, "parent");
  assert.equal(admitted[1]!.execution!.requestId, "next-dispatch");
  assert.equal(Object.isFrozen(admitted[1]!.execution), true);
  assert.equal(inputs.length, 0);
});

test("sidecar uses original call and host turn identity while leaving business payload unchanged", async () => {
  const { runtime, inputs } = hooks();
  const lifecycle = new LifecycleRuntime(runtime);
  const seen: LifecycleDispatchInput[] = [];
  const dispatcher = createSidecarDefaultModuleDispatcher({
    config: { provider: "test", model: "test", cwd: baseInput.cwd, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: baseInput.cwd, canPrompt: false }) },
    input: { turn: { sessionId: "session", turnId: "turn", messages: [] } },
    steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
    capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    modules: createSidecarModuleComposition({
      model: { prepare: async ({ request }) => ({ request, provider: request.provider, model: request.model }), async *stream() {} },
      toolExecution: { list: () => [], executeAll: async () => [] },
      lifecycle: { async dispatch(input) { seen.push(input); return lifecycle.dispatch(input); } },
    }),
  });
  const call: ModuleCallRequest = { kind: "request", method: "module_call", module: "lifecycle",
    messageId: identity.messageId, runId: identity.runId, operationId: identity.operationId,
    requestId: identity.requestId, idempotencyKey: identity.idempotencyKey,
    payload: { operation: "dispatch", event: "PreModelRequest", execution: { operationId: "forged" },
      payload: { operationId: "ordinary-business-value" } } };
  try {
    await dispatcher.handlers.lifecycle!(call);
    await dispatcher.handlers.lifecycle!({ ...call, messageId: "next-message", requestId: "next-request" });
    assert.deepEqual(seen[0]!.execution, identity);
    assert.equal(Object.isFrozen(seen[0]!.execution), true);
    assert.equal(seen[1]!.execution!.requestId, "next-request");
    assert.equal(inputs.length, 2);
    assert.equal(inputs[0]!.operationId, "ordinary-business-value");
    assert.equal(Object.hasOwn(inputs[0]!, "execution"), false);
    await assert.rejects(dispatcher.handlers.lifecycle!({ ...call, runId: "" }), TypeError);
    assert.equal(inputs.length, 2);
  } finally { try { await dispatcher.dispose(); } finally { await lifecycle.dispose(); } }
});
