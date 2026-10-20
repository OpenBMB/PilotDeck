import assert from "node:assert/strict";
import test from "node:test";
import { assembleLoopPlugins } from "../../../src/agent/loop/plugins/assembly.js";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import { LifecycleDispatcher } from "../../../src/agent/loop/lifecycleDispatch.js";
import { bindHostLifecycleCall, hostLifecycleHook } from "../../../src/agent/loop/plugins/builtin/hostLifecycleBinding.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import type { ModelRecoveryDependencies } from "../../../src/agent/loop/recovery/ModelRecoveryContext.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { LoopPlugin, LoopSnapshot, LoopStage } from "../../../src/agent/loop/plugins/protocol.js";
import type { PolicyFrame } from "../../../src/agent/loop/plugins/internal.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HookRuntime } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../../src/lifecycle/runtime/LifecycleRuntime.js";

type Dispatch = Parameters<NonNullable<ConstructorParameters<typeof LifecycleDispatcher>[1]>["dispatch"]>[0];
const empty = () => ({ effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] });
const now = () => new Date("2026-10-20T00:00:00Z");
function input(sessionId = "s", controller = new AbortController()): AgentLoopInput {
  return { turn: { sessionId, turnId: `${sessionId}-turn`, messages: [] }, execution: {
    identity: { runId: `${sessionId}-original-run`, operationId: `${sessionId}-original-operation`, idempotencyKey: `${sessionId}-original-key` }, abortSignal: controller.signal,
  } };
}
function definitions(dispatch: (call: Dispatch) => ReturnType<NonNullable<ConstructorParameters<typeof LifecycleDispatcher>[1]>["dispatch"]>, external: LoopPlugin[] = []) {
  const lifecycle = new LifecycleDispatcher({ cwd: "/tmp", env: {}, permissionMode: "default" }, { dispatch });
  const env = { now, lifecycle, config: { agentLoop: { preset: "minimal", plugins: external.map(p => ({ id: p.id })) } } } as unknown as ModelRecoveryDependencies;
  return assembleLoopPlugins(env, {} as never, external);
}
function runtime(defs: LoopPlugin[]) {
  return new LoopPluginRuntime({ now, services: {} as never, options: [], emitStatus: async status => ({ type: "agent_status", sessionId: "s", turnId: "s-turn", ...status }) }, defs);
}
async function drain(runtime: LoopPluginRuntime, stage: LoopStage, frame: PolicyFrame) {
  const stream = runtime.dispatch(stage, frame);
  let next = await stream.next();
  const events = [];
  while (!next.done) { events.push(next.value); next = await stream.next(); }
  return { outcome: next.value, events };
}

test("assembled local builtin carries the original parent for every stage and iteration, including StopFailure", async () => {
  const calls: Dispatch[] = [], snapshots: unknown[] = [];
  const observer: LoopPlugin = { id: "external", apiVersion: 2, create: () => ({ hooks: {
    beforeRequest(view) { snapshots.push(view); return {}; },
    requestBuilt(view) { snapshots.push(view); return {}; },
  } }) };
  const r = runtime(definitions(async call => { calls.push(call); return empty(); }, [observer]));
  const original = input();
  await r.initialize(original, "synthetic-observation-run");
  const frame: PolicyFrame = { input: original, messages: [] };
  const observation = new RuntimeObservation({ runId: "untrusted-observation-run", operationId: "untrusted-observation-op" });
  for (let iteration = 0; iteration < 2; iteration++) {
    for (const stage of ["beforeRequest", "instructionsLoaded", "requestBuilt", "afterInvocation", "beforeComplete"] as const) {
      frame.accounting = { iteration };
      await observation.run(() => drain(r, stage, frame));
    }
  }
  frame.error = { message: "original model failure" };
  const failed = await drain(r, "modelError", frame);
  assert.equal(failed.outcome.type, "stop");
  assert.ok(failed.events.some(event => event.type === "stop_failure"));
  assert.deepEqual(calls.map(c => c.event), [...Array(2)].flatMap(() => ["BeforeRequestPreparation", "InstructionsLoaded", "PreModelRequest", "PostModelInvocation", "Stop"]).concat("StopFailure"));
  for (const call of calls) {
    assert.deepEqual(call.execution, { sessionId: "s", turnId: "s-turn", runId: "s-original-run", operationId: "s-original-operation", idempotencyKey: "s-original-key" });
    assert.equal(call.signal, original.execution!.abortSignal);
  }
  assert.deepEqual(calls.filter(c => c.event === "PostModelInvocation").map(c => c.payload?.accounting), [{ iteration: 0 }, { iteration: 1 }]);
  for (const view of snapshots as LoopSnapshot[]) { assert.equal("execution" in view.input, false); assert.equal("host" in view.input, false); }
  await assert.rejects(drain(r, "beforeRequest", { input: input("other"), messages: [] }), /different turn binding/);
  await r.dispose();
});

test("cancellation reaches the actual lifecycle dispatch and prevents later loop handlers", async () => {
  const controller = new AbortController();
  const original = input("cancel", controller);
  let later = 0, calls = 0;
  const external: LoopPlugin = { id: "later", apiVersion: 2, create: () => ({ hooks: { beforeRequest() { later++; return {}; } } }) };
  const r = runtime(definitions(async call => {
    calls++; assert.equal(call.signal, controller.signal);
    controller.abort(new Error("cancel original"));
    assert.equal(call.signal!.aborted, true);
    return empty();
  }, [external]));
  await r.initialize(original);
  await drain(r, "beforeRequest", { input: original, messages: [] });
  assert.deepEqual([calls, later], [1, 0]);
  await r.dispose();
});

test("same-name external plugins receive no host capability and cannot activate a builtin closure", async () => {
  const original = input();
  let observed: unknown;
  const fake: LoopPlugin = { id: "host.lifecycle", apiVersion: 2, create: () => ({ hooks: { beforeRequest(view) { observed = view; return {}; } } }) };
  const fakeRuntime = runtime([fake]); await fakeRuntime.initialize(original);
  await drain(fakeRuntime, "beforeRequest", { input: original, messages: [] });
  assert.equal("execution" in (observed as LoopSnapshot).input, false);
  const builtin = definitions(async () => assert.fail("external invoked host"))[0]!;
  const instance = await builtin.create({ options: {}, services: {} as never });
  await assert.rejects(async () => { await instance.hooks!.beforeRequest!(observed as never); }, /binding is unavailable/);
  await fakeRuntime.dispose();
});

test("private call bindings reject wrong stage, replay, another handler, and another runtime owner", async () => {
  const original = input(); const view = { input: { turn: original.turn }, sessionId: "s", turnId: "s-turn", messages: [] } as LoopSnapshot;
  let received: AgentLoopInput | undefined;
  const handler = hostLifecycleHook("beforeRequest", (_view, trusted) => { received = trusted; return {}; });
  const owner = {};
  assert.throws(() => bindHostLifecycleCall(handler, "requestBuilt", view, original, owner), /stage.*conflict/);
  const release = bindHostLifecycleCall(handler, "beforeRequest", view, original, owner);
  await handler(view); assert.equal(received, original);
  assert.throws(() => handler(view), /unavailable or reused/);
  release();
  assert.throws(() => bindHostLifecycleCall(handler, "beforeRequest", view, input("other"), {}), /runtime binding conflict/);
  const another = hostLifecycleHook("beforeRequest", () => assert.fail("wrong handler"));
  bindHostLifecycleCall(handler, "beforeRequest", view, original, owner);
  assert.throws(() => another(view), /unavailable/);
});

test("separate local runtimes retain their own parent identities across interleaved stages", async () => {
  const calls: Dispatch[] = [];
  const one = runtime(definitions(async call => { calls.push(call); return empty(); }));
  const two = runtime(definitions(async call => { calls.push(call); return empty(); }));
  const a = input("a"), b = input("b"); await one.initialize(a); await two.initialize(b);
  for (const stage of ["beforeRequest", "requestBuilt", "afterInvocation"] as const) {
    await drain(one, stage, { input: a, messages: [] }); await drain(two, stage, { input: b, messages: [] });
  }
  assert.deepEqual(calls.map(c => c.execution!.operationId), ["a-original-operation", "b-original-operation", "a-original-operation", "b-original-operation", "a-original-operation", "b-original-operation"]);
  await one.dispose(); await two.dispose();
});

test("actual local AgentLoop keeps the same trusted binding through afterInvocation and Stop", async () => {
  const calls: Dispatch[] = [];
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream() { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
      toolExecution: { list: () => [], executeAll: async () => [] } },
    lifecycle: { async dispatch(call) { calls.push(call); return empty(); } },
  }));
  let completed = false;
  for await (const event of loop.run(input("loop"))) if (event.type === "turn_completed") { assert.equal(event.result.type, "success"); completed = true; }
  assert.equal(completed, true);
  assert.ok(calls.some(call => call.event === "PostModelInvocation"));
  assert.ok(calls.some(call => call.event === "Stop"));
  for (const call of calls) assert.deepEqual(call.execution, { sessionId: "loop", turnId: "loop-turn", runId: "loop-original-run", operationId: "loop-original-operation", idempotencyKey: "loop-original-key" });
});

test("natural AgentLoop tool continuation dispatches both iterations with the original parent", async t => {
  const calls: Dispatch[] = [];
  const natural = naturalLifecycle(calls);
  t.after(() => natural.lifecycle.dispose());
  let sends = 0, tools = 0;
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const original = input("iterations");
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream() {
        sends++;
        if (sends === 1) {
          yield { type: "tool_call_end", toolCall: { id: "command", name: "fixture", input: {} } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          yield { type: "text_delta", text: "done" };
          yield { type: "message_end", finishReason: "stop" };
        }
      } }, toolExecution: { list: () => [], executeAll: async () => {
        tools++;
        return [{ type: "success", toolCallId: "command", toolName: "fixture", content: [], startedAt: "now", completedAt: "now" }];
      } } }, lifecycle: natural.lifecycle,
  }));
  let terminal = 0;
  for await (const event of loop.run(original)) {
    if (event.type === "turn_completed") { terminal++; assert.equal(event.result.type, "success"); }
  }
  assert.deepEqual([sends, tools, terminal], [2, 1, 1]);
  assert.deepEqual(calls.map(call => call.event), [
    "BeforeRequestPreparation", "InstructionsLoaded", "PreModelRequest", "PostModelInvocation",
    "BeforeRequestPreparation", "InstructionsLoaded", "PreModelRequest", "PostModelInvocation", "Stop",
  ]);
  assert.deepEqual(natural.callbacks, calls.map(call => `${call.baseInput.sessionId}:${call.event}`));
  for (const call of calls) {
    assert.deepEqual(call.execution, { sessionId: "iterations", turnId: "iterations-turn", runId: "iterations-original-run", operationId: "iterations-original-operation", idempotencyKey: "iterations-original-key" });
    assert.equal(call.signal, original.execution!.abortSignal);
  }
});

test("natural AgentLoop model failure reaches StopFailure once with the original parent", async t => {
  const calls: Dispatch[] = [];
  const natural = naturalLifecycle(calls);
  t.after(() => natural.lifecycle.dispose());
  const original = input("failure");
  let sends = 0, terminal = 0, failures = 0;
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream() { sends++; yield { type: "error", error: { provider: "p", protocol: "openai", code: "invalid_request", message: "original failure", retryable: false } }; } },
      toolExecution: { list: () => [], executeAll: async () => [] } },
    lifecycle: natural.lifecycle,
  }));
  for await (const event of loop.run(original)) {
    if (event.type === "stop_failure") failures++;
    if (event.type === "turn_completed") { terminal++; assert.equal(event.result.type, "error"); }
  }
  assert.deepEqual([sends, terminal, failures], [1, 1, 1]);
  assert.equal(calls.filter(call => call.event === "StopFailure").length, 1);
  assert.equal(calls.filter(call => call.event === "Stop").length, 0);
  assert.deepEqual(natural.callbacks, calls.map(call => `${call.baseInput.sessionId}:${call.event}`));
  for (const call of calls) {
    assert.deepEqual(call.execution, { sessionId: "failure", turnId: "failure-turn", runId: "failure-original-run", operationId: "failure-original-operation", idempotencyKey: "failure-original-key" });
    assert.equal(call.signal, original.execution!.abortSignal);
  }
});

test("natural AgentLoop cancellation in the second iteration stops later handlers and sends", async t => {
  const calls: Dispatch[] = [];
  const controller = new AbortController();
  const original = input("natural-cancel", controller);
  let beforeRequests = 0, sends = 0, later = 0, terminal = 0;
  const natural = naturalLifecycle(calls, call => {
    if (call.event === "BeforeRequestPreparation" && ++beforeRequests === 2) controller.abort(new Error("original second iteration cancelled"));
  });
  t.after(() => natural.lifecycle.dispose());
  const observer: LoopPlugin = { id: "later-natural", apiVersion: 2, create: () => ({ hooks: {
    beforeRequest() { later++; return {}; },
  } }) };
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    agentLoop: { preset: "minimal" as const, plugins: [{ id: observer.id }] },
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream() { sends++; yield { type: "tool_call_end", toolCall: { id: "command", name: "fixture", input: {} } }; yield { type: "message_end", finishReason: "tool_call" }; } },
      toolExecution: { list: () => [], executeAll: async () => [{ type: "success", toolCallId: "command", toolName: "fixture", content: [], startedAt: "now", completedAt: "now" }] } },
    lifecycle: natural.lifecycle,
  }), [observer]);
  for await (const event of loop.run(original)) {
    if (event.type === "turn_completed") { terminal++; assert.equal(event.result.type, "aborted"); }
  }
  assert.deepEqual([beforeRequests, sends, later, terminal], [2, 1, 1, 1]);
  assert.deepEqual(calls.map(call => call.event), ["BeforeRequestPreparation", "InstructionsLoaded", "PreModelRequest", "PostModelInvocation", "BeforeRequestPreparation"]);
  assert.deepEqual(natural.callbacks, calls.map(call => `${call.baseInput.sessionId}:${call.event}`));
  for (const call of calls) {
    assert.equal(call.execution!.operationId, "natural-cancel-original-operation");
    assert.equal(call.signal, controller.signal);
  }
});

function naturalLifecycle(calls: Dispatch[], after?: (call: Dispatch) => void) {
  const events = ["BeforeRequestPreparation", "InstructionsLoaded", "PreModelRequest", "PostModelInvocation", "Stop", "StopFailure"] as const;
  const hooks = new HookRuntime(Object.fromEntries(events.map(event => [event, [{ hooks: [{ type: "callback", name: "same-name" }] }]])));
  const callbacks: string[] = [];
  hooks.getCallbackExecutor().register("same-name", ({ hookInput }) => {
    callbacks.push(`${hookInput.sessionId}:${hookInput.hookEventName}`);
    return "{}";
  });
  const lifecycle = new LifecycleRuntime(hooks);
  const dispatch = lifecycle.dispatch.bind(lifecycle);
  lifecycle.dispatch = async call => {
    calls.push(call);
    const result = await dispatch(call);
    after?.(call);
    return result;
  };
  return { lifecycle, callbacks };
}
