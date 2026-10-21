import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../../src/adapters/acp/AcpGatewayAdapter.js";
import { GatewayPermissionBus } from "../../../src/gateway/permission/GatewayPermissionBus.js";
import { createGatewayPermissionHook } from "../../../src/gateway/permission/createGatewayPermissionHook.js";
import { HookRuntime } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../../src/lifecycle/runtime/LifecycleRuntime.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { PermissionRuntime } from "../../../src/permission/decision/PermissionRuntime.js";
import type { PermissionRule } from "../../../src/permission/protocol/types.js";
import type { GatewayEvent, GatewayPermissionDecisionInput, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";
import type { PilotDeckToolRuntimeContext } from "../../../src/tool/protocol/types.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
type PermissionCallback = NonNullable<ConstructorParameters<typeof AcpGatewayAdapter>[0]["requestPermission"]>;
const prompt = [{ type: "text", text: "run" }];

function fixture(callback?: PermissionCallback, mode = "normal", available = true) {
  const bus = new GatewayPermissionBus();
  const rules: PermissionRule[] = [];
  const decisions: GatewayPermissionDecisionInput[] = [];
  const updates: unknown[] = [];
  const controller = new AbortController();
  const queue: GatewayEvent[] = [];
  let wake = gate(); let finished = false; let effects = 0; let submits = 0; let callbacks = 0; let aborts = 0;
  let sequence = 0; let runId = ""; let done: Promise<unknown> = Promise.resolve();
  const emit = (event: GatewayEvent) => { queue.push({ ...event, runId }); wake.resolve(); return true; };
  const hook = createGatewayPermissionHook({ sessionKey: "s", bus, permissionRules: rules,
    uuid: () => `request-${++sequence}`, emit: event => {
      if (mode === "wrong-name" && event.type === "permission_request") event = { ...event, toolName: "forged" };
      emit(event); if (mode === "duplicate") emit(event); return true;
    } });
  const hooks = new HookRuntime({ PermissionRequest: [{ hooks: [{ type: "callback", name: "permission" }] }] });
  hooks.getCallbackExecutor().register("permission", hook);
  const lifecycle = new LifecycleRuntime(hooks);
  const registry = new ToolRegistry();
  registry.register({ name: "effect", kind: "custom", description: "Effect", inputSchema: { type: "object" },
    isReadOnly: () => false, isConcurrencySafe: () => false, async execute() { effects++; return { content: [] }; } });
  const runtime = new ToolRuntime(registry, new PermissionRuntime(), lifecycle);
  const gateway = {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() { await lifecycle.dispose(); },
    reconnectInteraction(input: Parameters<NonNullable<ConstructorParameters<typeof AcpGatewayAdapter>[0]["gateway"]["reconnectInteraction"]>>[0]) {
      return bus.reconnect(input.sessionKey, input.nextBinding!, input.previousBinding);
    },
    async listPermissions() { return { requests: mode === "no-live" ? [] : bus.snapshot("s").map(item => ({ requestId: item.requestId,
      toolName: item.toolName!, toolCallId: mode === "missing-id" ? "" : item.toolCallId!, payload: { toolCallId: "fake" } })) }; },
    async permissionDecide(input: GatewayPermissionDecisionInput) {
      decisions.push(input);
      const entry = bus.consume(input.sessionKey, input.requestId, input.interactionBinding);
      entry?.resolve({ ...input, remember: input.remember });
      if (mode === "abort-after-allow" && input.decision === "allow") controller.abort();
      return { delivered: Boolean(entry) };
    },
    async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
      aborts++;
      controller.abort(); bus.denySession("s", "cancelled"); await done;
      return { ...input, request: "requested" as const, cleanup: "normal_path_completed" as const };
    },
    async *submitTurn(input: GatewaySubmitTurnInput): AsyncIterable<GatewayEvent> {
      submits++; runId = input.runId!;
      if (!input.canPrompt) {
        assert.equal(input.canElicit, false);
        yield { type: "turn_completed", runId, resultType: "success", finishReason: "completed", usage: {} }; return;
      }
      assert.deepEqual(bus.currentBinding("s"), input.interactionBinding);
      const context: PilotDeckToolRuntimeContext = { sessionId: "s", turnId: runId, cwd: "/project", permissionMode: "default",
        abortSignal: controller.signal, permissionContext: { mode: "default", rules: { allow: rules, deny: [], ask: [] },
          cwd: "/project", additionalWorkingDirectories: [], canPrompt: true, bypassAvailable: false } };
      done = (async () => {
        for (const id of ["call-1", "call-2"]) {
          emit({ type: "tool_call_started", toolCallId: id, name: "effect" });
          await runtime.execute({ id, name: "effect", input: {} }, context);
          if (controller.signal.aborted) break;
        }
      })().finally(() => { finished = true; wake.resolve(); });
      while (!finished || queue.length) {
        if (queue.length) yield queue.shift()!;
        else { const waiting = wake.promise; await waiting; wake = gate(); }
      }
      await done;
      yield { type: "turn_completed", runId, resultType: controller.signal.aborted ? "aborted" : "success",
        finishReason: controller.signal.aborted ? "aborted_tools" : "completed", usage: {} };
    },
  };
  const adapter = new AcpGatewayAdapter({ gateway, projectKey: "/project",
    async prepareSession(input) { return { sessionKey: input.sessionKey, permissionPrompt: { available } }; },
    async sendUpdate(input) { updates.push(input); if (mode === "send-failure" && updates.length > 1) throw new Error("send failed"); },
    ...(callback ? { async requestPermission(...args: Parameters<PermissionCallback>) { callbacks++; return callback(...args); } } : {}) });
  adapter.initialize({ protocolVersion: 1 });
  return { adapter, bus, decisions, rules, updates, controller, gateway, emit,
    counts: () => ({ effects, submits, callbacks }), aborts: () => aborts, runId: () => runId };
}

test("real Hook/Bus/ToolRuntime allows once, rejects next same-name call, and never remembers", async () => {
  const ids: string[] = [];
  const f = fixture(async input => {
    ids.push(input.toolCall.toolCallId);
    return { outcome: { outcome: "selected", optionId: ids.length === 1 ? "allow_once" : "reject_once" } };
  }, "duplicate");
  const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
  assert.deepEqual(await f.adapter.prompt({ ...binding, prompt }), { stopReason: "end_turn" });
  assert.deepEqual(ids, [JSON.stringify([f.runId(), "call-1"]), JSON.stringify([f.runId(), "call-2"])]);
  assert.deepEqual(f.counts(), { effects: 1, submits: 1, callbacks: 2 });
  assert.deepEqual(f.rules, []);
  assert.deepEqual(f.decisions.map(item => [item.decision, item.remember]), [["allow", false], ["deny", false]]);
  assert.ok(f.decisions.every(item => item.interactionBinding?.generation === 0));
  assert.equal(f.bus.pendingCount("s"), 0); await f.adapter.dispose();
});

test("missing live ID and forged name never reach client approval or execute", async () => {
  for (const mode of ["missing-id", "wrong-name", "no-live"]) {
    const f = fixture(async () => assert.fail("must not prompt"), mode);
    const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
    await assert.rejects(f.adapter.prompt({ ...binding, prompt }), { code: "CAPABILITY_UNAVAILABLE" });
    assert.equal(f.counts().effects, 0); assert.equal(f.counts().callbacks, 0);
    assert.ok(f.decisions.every(item => item.decision === "deny"));
    assert.equal(f.bus.pendingCount("s"), 0); await assert.rejects(f.adapter.dispose(), { code: "result_unknown" });
  }
});

test("invalid option and callback failure deny the original wait without granting", async () => {
  for (const mode of ["invalid", "failure"]) {
    const f = fixture(async () => {
      if (mode === "failure") throw new Error("callback failed");
      return { outcome: { outcome: "selected", optionId: "allow_forever" } };
    });
    const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
    await assert.rejects(f.adapter.prompt({ ...binding, prompt }), { code: "CAPABILITY_UNAVAILABLE" });
    assert.equal(f.counts().effects, 0); assert.ok(f.decisions.every(item => item.decision === "deny"));
    assert.equal(f.bus.pendingCount("s"), 0); await assert.rejects(f.adapter.dispose(), { code: "result_unknown" });
  }
});

test("cancel drains the actual callback and tool wait; late duplicate allows have zero effect", async () => {
  const entered = gate(); const aborted = gate(); const release = gate(); let callbackDone = false;
  const f = fixture(async (_input, { signal }) => {
    entered.resolve(); signal.addEventListener("abort", aborted.resolve, { once: true });
    await aborted.promise; await release.promise; callbackDone = true;
    return { outcome: { outcome: "selected", optionId: "allow_once" } };
  });
  const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
  let promptDone = false;
  const running = f.adapter.prompt({ ...binding, prompt }).then(result => { promptDone = true; return result; });
  await entered.promise;
  const cancelling = f.adapter.cancel(binding); const duplicate = f.adapter.cancel(binding);
  await aborted.promise; assert.equal(promptDone, false); assert.equal(callbackDone, false);
  release.resolve(); await cancelling; await duplicate;
  assert.deepEqual(await running, { stopReason: "cancelled" }); assert.equal(callbackDone, true);
  assert.equal(f.counts().effects, 0); assert.equal(f.bus.pendingCount("s"), 0);
  assert.ok(f.decisions.every(item => item.decision === "deny")); await f.adapter.dispose();
});

test("stale original binding cannot authorize even when the client selects allow", async () => {
  let f!: ReturnType<typeof fixture>;
  f = fixture(async () => {
    const previous = f.bus.currentBinding("s")!;
    f.bus.reconnect("s", { connectionId: "replacement", generation: previous.generation + 1 }, previous);
    return { outcome: { outcome: "selected", optionId: "allow_once" } };
  });
  const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
  await assert.rejects(f.adapter.prompt({ ...binding, prompt }));
  assert.equal(f.counts().effects, 0); assert.equal(f.bus.pendingCount("s"), 0);
  await assert.rejects(f.adapter.dispose(), { code: "result_unknown" });
});

test("prepared capability and callback gates leave canPrompt false; original effect guard rejects abort after allow", async () => {
  for (const mode of ["no-callback", "no-answerer", "abort-after-allow"]) {
    const f = fixture(mode === "no-callback" ? undefined : async () => ({ outcome: { outcome: "selected", optionId: "allow_once" } }),
      mode, mode !== "no-answerer");
    const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
    if (mode === "abort-after-allow") await assert.rejects(f.adapter.prompt({ ...binding, prompt }));
    else assert.deepEqual(await f.adapter.prompt({ ...binding, prompt }), { stopReason: "end_turn" });
    assert.equal(f.counts().effects, 0); assert.equal(f.bus.pendingCount("s"), 0);
    if (mode === "abort-after-allow") await assert.rejects(f.adapter.dispose(), { code: "result_unknown" });
    else await f.adapter.dispose();
  }
});

test("cancellation during original reconnect never submits a later turn", async () => {
  const entered = gate(); const release = gate(); let submits = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() {},
    async reconnectInteraction(input) { entered.resolve(); await release.promise;
      return { outcome: "no_pending", binding: input.nextBinding, requests: [] }; },
    async listPermissions() { return { requests: [] }; }, async permissionDecide() { return { delivered: false }; },
    async abortTurnWithConfirmation(input) { return { ...input, request: "no_active_turn", cleanup: "unknown" }; },
    async *submitTurn() { submits++; },
  }, async prepareSession(input) { return { sessionKey: input.sessionKey, permissionPrompt: { available: true } }; },
  async sendUpdate() {}, async requestPermission() { assert.fail("must not prompt"); } });
  adapter.initialize({ protocolVersion: 1 }); const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = assert.rejects(adapter.prompt({ ...binding, prompt }), { code: "CAPABILITY_UNAVAILABLE" });
  await entered.promise; await adapter.cancel(binding); release.resolve(); await running;
  assert.equal(submits, 0); await assert.rejects(adapter.dispose(), { code: "result_unknown" });
});

test("update failure invalidates a waiting permission callback before waiting for iterator EOF", async () => {
  const entered = gate(); let settled = false;
  const f = fixture(async (_input, { signal }) => {
    entered.resolve();
    await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
    settled = true; return { outcome: { outcome: "cancelled" } };
  }, "send-failure");
  const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = assert.rejects(f.adapter.prompt({ ...binding, prompt }), { code: "result_unknown" });
  await entered.promise;
  // A host update can arrive while its original permission hook is still waiting.
  f.emit({ type: "tool_progress", toolCallId: "call-1", toolName: "effect", message: "waiting", createdAt: new Date().toISOString() });
  await running;
  assert.equal(settled, true); assert.equal(f.counts().effects, 0);
  await assert.rejects(f.adapter.prompt({ ...binding, prompt }), { code: "result_unknown" });
  await assert.rejects(f.adapter.dispose(), { code: "result_unknown" });
});

test("client cancelled outcome denies the original tool and requests exactly one run cancellation", async () => {
  const f = fixture(async () => ({ outcome: { outcome: "cancelled" } }));
  const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
  const outcome = await f.adapter.prompt({ ...binding, prompt });
  // Natural success may win the original cancellation race; the option itself never invents a stop reason.
  assert.ok(["end_turn", "cancelled"].includes(outcome.stopReason));
  assert.equal(f.aborts(), 1); assert.equal(f.counts().effects, 0); assert.equal(f.bus.pendingCount("s"), 0);
  assert.ok(f.decisions.every(item => item.decision === "deny")); await f.adapter.dispose();
});

test("request consumed while the client waits cannot be revived by a late allow", async () => {
  const entered = gate(); const release = gate(); let f!: ReturnType<typeof fixture>;
  f = fixture(async () => {
    const request = f.bus.snapshot("s")[0];
    f.bus.consume("s", request.requestId)!.resolve({ requestId: request.requestId, decision: "deny" });
    entered.resolve(); await release.promise;
    return { outcome: { outcome: "selected", optionId: "allow_once" } };
  });
  const binding = await f.adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = assert.rejects(f.adapter.prompt({ ...binding, prompt }));
  await entered.promise; release.resolve(); await running;
  assert.equal(f.counts().effects, 0); assert.equal(f.bus.pendingCount("s"), 0);
  assert.ok(f.decisions.every(item => item.decision === "deny"));
  await assert.rejects(f.adapter.prompt({ ...binding, prompt }), { code: "result_unknown" });
  await assert.rejects(f.adapter.dispose(), { code: "result_unknown" });
});
