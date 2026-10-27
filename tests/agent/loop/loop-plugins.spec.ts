import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalMessage } from "../../../src/model/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { LoopEffect, LoopHandler, LoopPlugin, LoopPluginConfig } from "../../../src/agent/loop/plugins/protocol.js";
import { parseLoopPluginConfig } from "../../../src/agent/loop/plugins/config.js";
import { loadLoopPlugins, describeLoopPlugins } from "../../../src/agent/loop/plugins/loader.js";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { PolicyFrame } from "../../../src/agent/loop/plugins/internal.js";
import { createSteerUnits } from "../../../src/agent/modules/steer/SteerLifecycle.js";
import type { LifecycleUnitEvent } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext } from "../../../src/agent/runtime/context/loopContext.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

const done: CanonicalModelEvent[] = [{ type: "text_delta", text: "done" }, { type: "message_end", finishReason: "stop" }];

test("internal continuation does not consume plugin recovery retries or dispatch later hooks", async () => {
  let later = 0;
  const runtime = new LoopPluginRuntime({
    now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => { assert.fail("internal continuation must not emit plugin status"); },
    internalUnits: createSteerUnits({ read: () => 1 }, ["test"]),
  }, [{ id: "test", apiVersion: 2, create: () => ({ hooks: {
    beforeComplete: () => { later++; return {}; },
    beforeStop: () => ({ decision: { type: "retry", reason: "recover", advance: false, notify: false } }),
  } }) }]);
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] }, policy: { maxTurns: 2 }, host: { steer: {
    drainOrCloseSteerMailbox: () => ({ closed: false, messages: [{ itemId: "one", message: { role: "user", content: [] } }] }),
    persistSteerMessage: (_id, message) => message,
  } } }, messages: [] };
  await runtime.initialize(frame.input);
  async function dispatch(stage: "beforeComplete" | "beforeStop") {
    const events: AgentEvent[] = [];
    const iterator = runtime.dispatch(stage, frame);
    while (true) {
      const next = await iterator.next();
      if (next.done) return { outcome: next.value, events };
      events.push(next.value);
    }
  }
  for (let i = 0; i < 3; i++) {
    const result = await dispatch("beforeComplete");
    assert.equal(result.outcome.type, "retry");
    assert.equal(result.events[0].type, "steer_applied");
    assert.deepEqual(result.events[1], { type: "turn_continued", sessionId: "s", turnId: "t", reason: "user_steer" });
  }
  assert.equal(later, 0);
  assert.equal((await dispatch("beforeStop")).outcome.type, "retry");
  assert.equal((await dispatch("beforeStop")).outcome.type, "stop");
  await runtime.dispose();
});
function fixture(plugins: LoopPlugin[] = [], config?: LoopPluginConfig, response: (attempt: number) => CanonicalModelEvent[] = () => done) {
  const requests: CanonicalModelRequest[] = [];
  let compactions = 0, tools = 0;
  const c: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }), agentLoop: config ?? { plugins: plugins.map(p => ({ id: p.id })) } };
  const loop = new AgentLoop(c, createSidecarAgentTurnCapabilities(c, {
    ports: {
      model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream({ prepared }) { requests.push(structuredClone(prepared.request)); yield* response(requests.length); } },
      toolExecution: { list: () => [], executeAll: async calls => { tools++; return calls.map(call => ({ type: "success" as const, toolCallId: call.id, toolName: call.name, content: [{ type: "text" as const, text: "ok" }], startedAt: "now", completedAt: "now" })); } },
    },
    context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }), tryAutoCompact: async () => { compactions++; return { type: "skipped", reason: "disabled" } as never; } },
  }), plugins);
  async function run(signal?: AbortSignal, maxTurns?: number) {
    const durable: CanonicalMessage[] = [], events: AgentEvent[] = [];
    const generator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] }, execution: { abortSignal: signal }, policy: { maxTurns }, host: { persistence: { onDurableMessage: message => { durable.push(structuredClone(message)); } } } });
    while (true) { const n = await generator.next(); if (n.done) return { ...n.value, events, durable }; events.push(n.value); }
  }
  return { loop, run, requests, stats: () => ({ tools, compactions }) };
}

test("minimal default makes one request without automatic compaction or empty-output retries", async () => {
  const f = fixture([], undefined, () => [{ type: "message_end", finishReason: "stop" }]);
  assert.equal((await f.run()).result.type, "success");
  assert.equal(f.requests.length, 1); assert.equal(f.stats().compactions, 0);
});
test("minimal performs multiple tool iterations, pairing results before the next request", async () => {
  const f = fixture([], undefined, n => n < 3 ? [{ type: "tool_call_end", toolCall: { id: `call-${n}`, name: "tool", input: {} } }, { type: "message_end", finishReason: "tool_call" }] : done);
  const result = await f.run();
  assert.equal(result.result.type, "success"); assert.equal(f.stats().tools, 2);
  assert.ok(f.requests[1].messages.some(m => m.content.some(b => b.type === "tool_result")));
});
test("minimal never executes a repaired or incomplete tool call", async () => {
  const f = fixture([], undefined, () => [{ type: "tool_call_end", wasRepaired: true, toolCall: { id: "c", name: "write_file", input: {} } }, { type: "message_end", finishReason: "length" }]);
  const result = await f.run(); assert.equal(result.result.type, "error"); assert.equal(f.stats().tools, 0); assert.equal(result.durable.length, 0);
});
test("stage order is explicit, snapshots are isolated, and request transforms reach the model", async () => {
  const seen: number[] = [];
  const f = fixture([
    { id: "first", apiVersion: 2, create: () => ({ hooks: { beforeRequest: view => { assert.ok(Object.isFrozen(view.messages)); seen.push(view.messages.length); return { effects: [{ type: "appendContext", messages: [{ role: "user", content: [{ type: "text", text: "context" }] }] }] }; } } }) },
    { id: "second", apiVersion: 2, create: () => ({ hooks: { beforeRequest: view => { seen.push(view.messages.length); return {}; }, requestBuilt: view => ({ effects: [{ type: "request", request: { ...structuredClone(view.request!), messages: structuredClone(view.request!.messages) as CanonicalMessage[], maxOutputTokens: 123 } as CanonicalModelRequest }] }) } }) },
  ]);
  assert.equal((await f.run()).result.type, "success"); assert.deepEqual(seen, [1, 2]); assert.equal(f.requests[0].maxOutputTokens, 123);
});
test("retry short-circuits later hooks and explicit maxTurns bounds plugin continuation", async () => {
  let later = 0;
  const f = fixture([
    { id: "retry", apiVersion: 2, create: () => ({ hooks: { beforeStop: () => ({ decision: { type: "retry", reason: "more" } }) } }) },
    { id: "later", apiVersion: 2, create: () => ({ hooks: { beforeStop: () => { later++; return {}; } } }) },
  ]);
  const result = await f.run(undefined, 2); assert.equal(result.result.type, "error"); assert.equal(f.requests.length, 2); assert.equal(later, 0);
});
test("control failure has one terminal, observation failures are nonfatal, and teardown runs in reverse", async () => {
  const disposed: string[] = [];
  const f = fixture([
    { id: "first", apiVersion: 2, create: () => ({ dispose() { disposed.push("first"); } }) },
    { id: "second", apiVersion: 2, create: () => ({ hooks: { beforeRequest() { throw new Error("broken policy"); } }, dispose() { disposed.push("second"); } }) },
  ]);
  const result = await f.run(); assert.equal(result.result.type, "error"); assert.match(result.result.errors![0].message, /second.*beforeRequest/);
  assert.equal(result.events.filter(e => e.type === "turn_completed").length, 1); assert.deepEqual(disposed, ["second", "first"]);
});
test("cancellation during a hook prevents its effects and still disposes its instance", async () => {
  const controller = new AbortController(); let disposed = false;
  const f = fixture([{ id: "cancel", apiVersion: 2, create: () => ({ hooks: { beforeRequest() { controller.abort(); return { effects: [{ type: "appendContext", messages: [] }] }; } }, dispose() { disposed = true; } }) }]);
  assert.equal((await f.run(controller.signal)).result.type, "aborted"); assert.equal(f.requests.length, 0); assert.equal(disposed, true);
});
test("each run gets independent state and versioned state is restored on the next execution", async () => {
  const states: number[] = [];
  const f = fixture([{ id: "state", apiVersion: 2, create: ({ state }) => { let count = (state?.value as number | undefined) ?? 0; states.push(count); return { hooks: { beforeRequest: () => { count++; return {}; } }, snapshot: () => ({ version: 1, value: count }) }; } }]);
  await f.run(); await f.run(); assert.deepEqual(states, [0, 1]); assert.equal(f.loop.snapshotPluginState().state.value, 2);
});
test("invalid preset, duplicate plugin IDs and non-JSON options fail admission", () => {
  assert.throws(() => parseLoopPluginConfig({ preset: "other" }), /preset/);
  assert.throws(() => parseLoopPluginConfig({ preset: "legacy", plugins: [{ id: "pilotdeck.auto-compact" }] }), /Duplicate/);
  assert.throws(() => parseLoopPluginConfig({ plugins: [{ id: "x", options: { f() {} } }] }), /JSON/);
});
test("installed ESM plugin is loaded only when enabled and versions must match", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "loop-plugin-")); t.after(() => rm(cwd, { recursive: true, force: true }));
  const dir = join(cwd, ".pilotdeck", "plugins", "example"); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "plugin.json"), JSON.stringify({ name: "example", version: "1.0", agentLoop: { apiVersion: 2, entry: "./loop.mjs" } }));
  await writeFile(join(dir, "loop.mjs"), 'export default { id: "example", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => ({ decision: { type: "stop", reason: "installed", error: false } }) } }) };');
  assert.deepEqual(await loadLoopPlugins(undefined, cwd), []);
  const config = { plugins: [{ id: "example" }] };
  const descriptors = await describeLoopPlugins(config, cwd);
  const plugins = await loadLoopPlugins(config, cwd, descriptors);
  assert.equal((await fixture(plugins, config).run()).result.type, "success");
  await assert.rejects(loadLoopPlugins(config, cwd, [{ ...descriptors[0], version: "2" }]), /versions/);
  await assert.rejects(loadLoopPlugins({ plugins: [{ id: "missing" }] }, cwd), /not installed/);
});

test("minimal model errors pair committed tool calls without executing them", async () => {
  const f = fixture([], undefined, () => [
    { type: "tool_call_end", toolCall: { id: "failed", name: "write_file", input: {} } },
    { type: "error", error: { provider: "p", protocol: "openai", code: "invalid_tool_arguments", message: "broken", retryable: false } },
  ]);
  const result = await f.run(); assert.equal(result.result.type, "error"); assert.equal(f.stats().tools, 0);
  assert.ok(result.durable.some(message => message.content.some(part => part.type === "tool_result")));
});
test("tool result hook failure still commits already executed tool results before stopping", async () => {
  const f = fixture([{ id: "fail", apiVersion: 2, create: () => ({ hooks: { beforeToolCommit() { throw new Error("result policy failed"); } } }) }], undefined, () => [
    { type: "tool_call_end", toolCall: { id: "call", name: "write_file", input: {} } }, { type: "message_end", finishReason: "tool_call" },
  ]);
  const result = await f.run(); assert.equal(result.result.type, "error"); assert.equal(f.stats().tools, 1);
  assert.ok(result.durable.some(message => message.content.some(part => part.type === "tool_result")));
  assert.equal(result.events.filter(event => event.type === "turn_completed").length, 1);
});
test("a beforeTools stop leaves neither durable calls nor a pending final call", async () => {
  const f = fixture([{ id: "block", apiVersion: 2, create: () => ({ hooks: { beforeTools: () => ({ decision: { type: "stop", reason: "blocked" } }) } }) }], undefined, () => [
    { type: "tool_call_end", toolCall: { id: "call", name: "write_file", input: {} } }, { type: "message_end", finishReason: "tool_call" },
  ]);
  const result = await f.run(); assert.equal(result.result.type, "error"); assert.equal(f.stats().tools, 0);
  assert.equal(result.durable.length, 0); assert.equal(result.result.finalMessage, undefined);
});
test("abort interrupts an awaiting control hook and ignores its late effects", async () => {
  const controller = new AbortController(); let enter!: () => void; let release!: () => void; let disposed = 0;
  const entered = new Promise<void>(r => { enter = r; });
  const gate = new Promise<void>(r => { release = r; });
  const f = fixture([{ id: "waiting", apiVersion: 2, create: () => ({ hooks: { async beforeStop() { enter(); await gate; return { decision: { type: "retry", reason: "late" } }; } }, dispose() { disposed++; } }) }]);
  const pending = f.run(controller.signal);
  await entered; controller.abort();
  try { assert.equal((await pending).result.type, "aborted"); assert.equal(disposed, 1); assert.equal(f.requests.length, 1); }
  finally { release(); }
});
test("partial create failure disposes earlier bindings without making a model request", async () => {
  let disposed = 0;
  const f = fixture([
    { id: "first", apiVersion: 2, create: () => ({ dispose() { disposed++; } }) },
    { id: "broken", apiVersion: 2, create() { throw new Error("bad initialization"); } },
  ]);
  const result = await f.run(); assert.equal(result.result.type, "error"); assert.equal(disposed, 1); assert.equal(f.requests.length, 0);
});

test("post-commit control cannot leave an unpaired durable call", async () => {
  for (const type of ["stop", "retry"] as const) {
    const f = fixture([{ id: "invalid-control", apiVersion: 2, create: () => ({ hooks: { afterMessageCommit: (() => ({ decision: { type, reason: "invalid" } })) as never } }) }], undefined, () => [
      { type: "tool_call_end", toolCall: { id: "pending", name: "tool", input: {} } }, { type: "message_end", finishReason: "tool_call" },
    ]);
    const r = await f.run(undefined, 2);
    assert.equal(r.result.type, "error");
    assert.equal(f.stats().tools, 0);
    assert.ok(r.durable.some(m => m.content.some(b => b.type === "tool_result" && b.toolCallId === "pending")));
  }
});
test("cancel after recovery persistence retains the committed window", async () => {
  const controller = new AbortController();
  const f = fixture([], { preset: "legacy" }, () => [{ type: "text_delta", text: "partial" }, { type: "message_end", finishReason: "unknown" }]);
  const durable: CanonicalMessage[] = [];
  const iterator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, execution: { abortSignal: controller.signal }, host: { persistence: { onDurableMessage(m) { durable.push(m); controller.abort(); } } } });
  while (true) { const n = await iterator.next(); if (n.done) { assert.equal(n.value.result.type, "aborted"); assert.deepEqual(n.value.messages, durable); break; } }
});
test("abort releases a pending observer without waiting for its promise", async () => {
  const controller = new AbortController(); let enter!: () => void; let release!: () => void;
  const entered = new Promise<void>(r => enter = r), gate = new Promise<void>(r => release = r);
  const f = fixture([{ id: "observer", apiVersion: 2, create: () => ({ async observe() { enter(); await gate; } }) }]);
  const pending = f.run(controller.signal); await entered; controller.abort();
  try { const r = await Promise.race([pending, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("cancellation blocked")), 200))]); assert.equal(r.result.type, "aborted"); }
  finally { release(); }
});

test("v2 async effects and stable stage ordering share the installed plugin path", async () => {
  const order: string[] = [];
  const f = fixture([
    { id: "last", apiVersion: 2, create: () => ({ order: { beforeRequest: { after: ["first", "absent"] } }, hooks: { beforeRequest: () => { order.push("last"); return {}; } } }) },
    { id: "first", apiVersion: 2, create: ({ services }) => ({ hooks: { async *beforeRequest() {
      assert.equal(services.metadata !== undefined, true);
      order.push("first");
      yield { type: "commitMessage", message: { role: "user", content: [{ type: "text", text: "effect" }] } };
      return {};
    } } }) },
  ]);
  const result = await f.run();
  assert.equal(result.result.type, "success"); assert.deepEqual(order, ["first", "last"]);
  assert.equal(result.durable[0].content[0].type, "text");
  assert.ok(f.requests[0].messages.some(m => m.content.some(b => b.type === "text" && b.text === "effect")));
});
test("ordering cycles and v1 plugins fail before model execution", async () => {
  const cycle = fixture(["a", "b"].map((id, i) => ({ id, apiVersion: 2 as const, create: () => ({ order: { beforeRequest: { after: [i ? "a" : "b"] } } }) })));
  assert.equal((await cycle.run()).result.type, "error"); assert.equal(cycle.requests.length, 0);
  const old = fixture([{ id: "old", apiVersion: 1, create: () => ({}) } as unknown as LoopPlugin]);
  assert.match((await old.run()).result.errors![0].message, /apiVersion 2/); assert.equal(old.requests.length, 0);
});
test("pending create releases cancellation and disposes a late instance once", async () => {
  const controller = new AbortController(); let enter!: () => void; let release!: () => void; let disposed = 0;
  const entered = new Promise<void>(r => enter = r), gate = new Promise<void>(r => release = r);
  const f = fixture([{ id: "slow-create", apiVersion: 2, async create() { enter(); await gate; return { dispose() { disposed++; } }; } }]);
  const pending = f.run(controller.signal); await entered; controller.abort();
  assert.equal((await pending).result.type, "aborted"); release();
  await new Promise(r => setImmediate(r)); assert.equal(disposed, 1);
});
test("finish and dispose share a bounded teardown deadline", async () => {
  const order: string[] = [];
  const f = fixture([{ id: "slow-finish", apiVersion: 2, create: () => ({ finish() { order.push("finish"); return new Promise(() => {}); }, dispose() { order.push("dispose"); } }) }]);
  const started = Date.now(); const r = await f.run();
  assert.equal(r.result.type, "success"); assert.deepEqual(order, ["finish", "dispose"]);
  assert.ok(Date.now() - started < 2000);
});
test("model exceptions can be recovered through the public v2 stage", async () => {
  const f = fixture([{ id: "error-policy", apiVersion: 2, create: () => ({ hooks: { modelError: () => ({ decision: { type: "retry", reason: "transient" } }) } }) }], undefined, n => {
    if (n === 1) throw new Error("temporary"); return done;
  });
  assert.equal((await f.run(undefined, 2)).result.type, "success"); assert.equal(f.requests.length, 2);
});

test("external compression uses calculation ports and commits before cancellation", async () => {
  const controller = new AbortController();
  const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "summary" }] };
  const boundary = { kind: "compact", subtype: "compact_boundary" } as never;
  let saved = false;
  const f = fixture([{ id: "external-compact", apiVersion: 2, create: ({ services }) => ({ hooks: {
    async beforeRequest(view) {
      const request = await services.requests.createModelRequest(structuredClone(view.messages) as CanonicalMessage[], view.input as never, { previewOnly: true, emitInstructionEvents: false });
      assert.equal(request.model, "m");
      return { effects: [{ type: "compact", boundary, messages: [summary] }] };
    },
  } }) }]);
  const iterator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, execution: { abortSignal: controller.signal }, host: { persistence: {
    onCompactPersisted() { saved = true; controller.abort(); },
  } } });
  while (true) { const n = await iterator.next(); if (n.done) {
    assert.equal(n.value.result.type, "aborted"); assert.deepEqual(n.value.messages, [summary]); break;
  } }
  assert.equal(saved, true); assert.equal(f.requests.length, 0);
});
test("minimal with external plugins does not create model policy state", async () => {
  const f = fixture([{ id: "noop", apiVersion: 2, create: () => ({}) }]);
  await f.run(); assert.deepEqual(f.loop.snapshotPluginState(), {});
});
test("external plugins can opt into the same model policy service and state owner", async () => {
  const plugin: LoopPlugin = { id: "custom-cap", apiVersion: 2, create: ({ services }) => ({ hooks: {
    beforeRequest: () => { services.modelPolicy!.updateTokenCaps("p", "m", { sessionMaxOutputTokens: 42 }); return {}; },
  } }) };
  const f = fixture([plugin], { plugins: [{ id: "pilotdeck.model-state" }, { id: plugin.id }] });
  await f.run(); assert.equal(f.requests[0].maxOutputTokens, 42);
  assert.ok(f.loop.snapshotPluginState()["pilotdeck.model-state"]);
});
for (const streaming of [false, true]) test(`failed message persistence never publishes a committed assistant event (streaming=${streaming})`, async () => {
  const effect = { type: "commitMessage" as const, message: { role: "assistant" as const, content: [{ type: "text" as const, text: "unsaved" }] } };
  const f = fixture([{ id: "writer", apiVersion: 2, create: () => ({ hooks: { beforeRequest: streaming ? async function* () { yield effect; return {}; } : () => ({ effects: [effect] }) } }) }]);
  const events: AgentEvent[] = [];
  const iterator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, host: { persistence: { onDurableMessage() { throw new Error("disk unavailable"); } } } });
  await assert.rejects(async () => { for await (const event of iterator) events.push(event); }, /disk unavailable/);
  assert.equal(events.some(e => e.type === "assistant_message"), false); assert.equal(f.requests.length, 0);
});

for (const preset of ["minimal", "legacy"] as const) test(`${preset} unit inventory matches actual stage execution and excludes handlerless plugins`, async () => {
  const f = fixture([
    { id: "empty", apiVersion: 2, create: () => ({}) },
    { id: "multi", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => ({}), beforeComplete: () => ({}) } }) },
  ], { preset, plugins: [{ id: "empty" }, { id: "multi" }] });
  const events: LifecycleUnitEvent[] = [];
  const unsubscribe = f.loop.subscribeUnitEvents(event => { events.push(event); });
  assert.deepEqual(f.loop.describeUnits(), []);
  const run = await f.run();
  assert.equal(run.result.type, "success");
  const units = f.loop.describeUnits();
  assert.equal(new Set(units.map(unit => unit.id)).size, units.length);
  assert.equal(units.some(unit => unit.owner === "empty"), false);
  assert.ok(units.some(unit => unit.id === "multi.beforeRequest"));
  assert.ok(units.some(unit => unit.id === "multi.beforeComplete"));
  for (const stage of ["beforeRequest", "beforeComplete"] as const) {
    const expected = units.filter(unit => unit.stage === stage);
    assert.equal(expected[0].owner, "host.steer");
    assert.deepEqual(expected.map(unit => unit.order), expected.map((_, index) => index + 1));
    assert.deepEqual(events.filter(event => event.type === "started" && event.stage === stage).map(event => event.unitId), expected.map(unit => unit.id));
  }
  if (preset === "minimal") assert.equal(units.some(unit => unit.owner.startsWith("pilotdeck.")), false);
  else assert.ok(units.some(unit => unit.owner === "pilotdeck.auto-compact"));
  for (const event of events.filter(event => event.type === "started")) {
    assert.equal(events.filter(other => other.invocationId === event.invocationId && other.type !== "started").length, 1);
    assert.equal(event.sessionId, "s"); assert.equal(event.turnId, "t"); assert.ok(event.runId);
  }
  assert.equal(run.events.some(event => ["started", "completed", "skipped"].includes(event.type)), false);
  const copy = f.loop.describeUnits(); copy.splice(0); assert.equal(f.loop.describeUnits().length, units.length);
  unsubscribe();
  const count = events.length; await f.run(); assert.equal(events.length, count);
});

test("unit observers cannot change outcomes and invocation IDs are unique across runs", async () => {
  const f = fixture(); const events: LifecycleUnitEvent[] = []; const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: record => records.push(record) });
  await observation.run(async () => {
    f.loop.subscribeUnitEvents(() => { throw new Error("sync observer"); });
    f.loop.subscribeUnitEvents(async () => { throw new Error("async observer"); });
    f.loop.subscribeUnitEvents(event => { events.push(event); });
    assert.equal((await f.run()).result.type, "success");
    assert.equal((await f.run()).result.type, "success");
    const starts = events.filter(event => event.type === "started");
    assert.equal(new Set(starts.map(event => event.invocationId)).size, starts.length);
    assert.ok(records.some(record => record.kind === "diagnostic" && record.data.level === "warn"));
  });
});

test("stopped and failed units report the decision or failure and skip only remaining entered-stage units", async () => {
  for (const fail of [false, true]) {
    const f = fixture([
      { id: "first", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => {
        if (fail) throw new Error("policy failed");
        return { decision: { type: "stop", reason: "policy stop", error: false } };
      } } }) },
      { id: "later", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => { assert.fail("skipped unit executed"); }, beforeStop: () => ({}) } }) },
    ]);
    const events: LifecycleUnitEvent[] = [];
    f.loop.subscribeUnitEvents(event => { events.push(event); });
    await f.run();
    const first = events.find(event => event.unitId === "first.beforeRequest" && event.type !== "started");
    assert.equal(first?.type, fail ? "failed" : "completed");
    if (first?.type === "completed") assert.equal(first.decision, "stop");
    assert.equal(events.find(event => event.unitId === "later.beforeRequest")?.type, "skipped");
    assert.equal(events.some(event => event.stage === "beforeStop"), false);
  }
});

test("cancelling a waiting plugin emits one cancelled invocation and skips the remaining units", async () => {
  const controller = new AbortController();
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const f = fixture([
    { id: "waiting", apiVersion: 2, create: () => ({ hooks: { beforeRequest: async () => { enter(); await gate; return {}; } } }) },
    { id: "later", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => ({}) } }) },
  ]);
  const events: LifecycleUnitEvent[] = [];
  f.loop.subscribeUnitEvents(event => { events.push(event); });
  const pending = f.run(controller.signal);
  await entered; controller.abort();
  try {
    assert.equal((await pending).result.type, "aborted");
    assert.deepEqual(events.filter(event => event.unitId === "waiting.beforeRequest").map(event => event.type), ["started", "cancelled"]);
    assert.equal(events.find(event => event.unitId === "later.beforeRequest")?.type, "skipped");
  } finally { release(); }
});

test("Steer commits settle during cancellation, project canonical receipts, and synchronize context", async () => {
  const f = fixture(); const controller = new AbortController();
  const events: LifecycleUnitEvent[] = []; f.loop.subscribeUnitEvents(event => { events.push(event); });
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const canonical: CanonicalMessage = { role: "user", content: [{ type: "text", text: "canonical" }], metadata: { queueItemId: "one" } };
  const generator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, execution: { abortSignal: controller.signal, identity: { runId: "commit-run" } }, host: { steer: {
    drainSteerMessages: () => [{ itemId: "one", message: { role: "user", content: [] } }],
    persistSteerMessage: async () => { enter(); await gate; return canonical; },
  } } });
  const pending = generator.next(); await entered; controller.abort();
  assert.equal(events.filter(event => event.unitId === "host.steer.before-request").length, 1);
  release();
  const applied = await pending;
  assert.equal(applied.done, false);
  if (!applied.done && applied.value.type === "steer_applied") assert.deepEqual(applied.value.message, canonical);
  while (true) {
    const next = await generator.next();
    if (next.done) { assert.equal(next.value.result.type, "aborted"); assert.deepEqual(next.value.messages, [canonical]); break; }
  }
  assert.deepEqual(events.filter(event => event.unitId === "host.steer.before-request").map(event => event.type), ["started", "cancelled"]);
  assert.ok(events.every(event => event.runId === "commit-run"));
  assert.equal(f.requests.length, 0);
});

test("Steer persistence failure records a failed unit and propagates without publishing unsaved messages", async () => {
  const f = fixture(); const events: LifecycleUnitEvent[] = [];
  f.loop.subscribeUnitEvents(event => { events.push(event); });
  const applied: AgentEvent[] = [];
  const generator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, host: { steer: {
    drainSteerMessages: () => [{ itemId: "one", message: { role: "user", content: [] } }],
    persistSteerMessage: () => { throw new Error("disk failed"); },
  } } });
  await assert.rejects(async () => { for await (const event of generator) applied.push(event); }, /disk failed/);
  assert.equal(applied.length, 0); assert.equal(f.requests.length, 0);
  assert.deepEqual(events.filter(event => event.unitId === "host.steer.before-request").map(event => event.type), ["started", "failed"]);
  assert.equal(events.find(event => event.unitId === "host.lifecycle.beforeRequest")?.type, "skipped");
});

test("an incomplete initialization exposes no partial unit inventory", async () => {
  const f = fixture([{ id: "broken", apiVersion: 2, create: () => { throw new Error("cannot initialize"); } }]);
  const events: LifecycleUnitEvent[] = []; f.loop.subscribeUnitEvents(event => { events.push(event); });
  assert.equal((await f.run()).result.type, "error");
  assert.deepEqual(f.loop.describeUnits(), []); assert.deepEqual(events, []);
});

test("closing the iterator during a unit produces exactly one cancellation and keeps its committed context", async () => {
  const f = fixture(); const events: LifecycleUnitEvent[] = [];
  f.loop.subscribeUnitEvents(event => { events.push(event); });
  const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "saved" }] };
  let saves = 0;
  const generator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, host: { steer: {
    drainSteerMessages: () => [{ itemId: "one", message }, { itemId: "two", message }],
    persistSteerMessage: (_id, value) => { saves++; return value; },
  } } });
  const next = await generator.next(); assert.equal(next.done, false);
  await generator.return(undefined as never);
  assert.equal(saves, 1);
  assert.deepEqual(events.filter(event => event.unitId === "host.steer.before-request").map(event => event.type), ["started", "cancelled"]);
  assert.equal(events.find(event => event.unitId === "loop.commit.close-pairs")?.type, "skipped");
});

test("completion guidance records retry, skips Stop, then starts fresh invocations", async () => {
  const f = fixture(); const events: LifecycleUnitEvent[] = []; let terminal = 0;
  f.loop.subscribeUnitEvents(event => { events.push(event); });
  const generator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, policy: { maxTurns: 3 }, host: { steer: {
    drainOrCloseSteerMailbox: () => ({ closed: terminal++ > 0, messages: terminal === 1
      ? [{ itemId: "one", message: { role: "user", content: [{ type: "text", text: "continue" }] } }] : [] }),
    persistSteerMessage: (_id, value) => value,
  } } });
  for await (const _event of generator) { /* Exhaust the run. */ }
  const terminalEvents = events.filter(event => event.stage === "beforeComplete");
  assert.deepEqual(terminalEvents.map(event => event.type), ["started", "completed", "skipped", "started", "completed", "started", "completed"]);
  const retried = terminalEvents[1];
  assert.equal(retried.type, "completed"); if (retried.type === "completed") assert.equal(retried.decision, "retry");
  assert.equal(new Set(terminalEvents.filter(event => event.type === "started").map(event => event.invocationId)).size, 3);
  assert.equal(f.requests.length, 2);
});

test("reserved internal identities and conflicting ordering fail initialization", async () => {
  for (const plugin of [
    { id: "host.steer.before-request", apiVersion: 2 as const, create: () => ({}) },
    { id: "cycle", apiVersion: 2 as const, create: () => ({ order: { beforeRequest: { before: ["host.steer.before-request"] } }, hooks: { beforeRequest: () => ({}) } }) },
  ]) {
    const f = fixture([plugin]);
    assert.equal((await f.run()).result.type, "error");
    assert.deepEqual(f.loop.describeUnits(), []); assert.equal(f.requests.length, 0);
  }
});

const forbiddenResultEffects: Array<{
  name: string;
  error: RegExp;
  effects(results: PilotDeckToolResult[]): LoopEffect[];
}> = [
  { name: "quantity", error: /preserve result identities and order/, effects: results => [
    { type: "toolResults", results: results.slice(0, 1) },
    { type: "toolResults", results: [...results, { ...results[0], toolCallId: "extra" }] },
  ] },
  { name: "order", error: /preserve result identities and order/, effects: results => [
    { type: "toolResults", results: [...results].reverse() },
  ] },
  { name: "lifecycle", error: /cannot change lifecycle decisions/, effects: results => [
    { type: "toolResults", results: results.map(result => ({ ...result, metadata: { lifecycle: { decision: "stop" } } })) },
    { type: "toolResults", results: results.map(result => ({ ...result, metadata: {} })) },
  ] },
  { name: "Context", error: /(?:Context effects are|appendContext is|replaceContext is|commitMessage is|compact is) not allowed at beforeToolCommit/, effects: () => [
    { type: "appendContext", messages: [{ role: "user", content: [{ type: "text", text: "forbidden append" }] }] },
    { type: "replaceContext", messages: [] },
    { type: "commitMessage", message: { role: "user", content: [{ type: "text", text: "forbidden save" }] } },
    { type: "compact", messages: [], boundary: { kind: "compact", subtype: "compact_boundary",
      compactMetadata: { trigger: "auto", preTokens: 1 } } },
  ] },
];

for (const scenario of forbiddenResultEffects) {
  test(`beforeToolCommit rejects ${scenario.name} effects without changing original results or Context`, async t => {
    const original: PilotDeckToolResult[] = ["one", "two"].map(toolCallId => ({
      type: "success", toolCallId, toolName: "read_file", content: [{ type: "text", text: `original ${toolCallId}` }],
      startedAt: "start", completedAt: "end", metadata: { lifecycle: { decision: "proceed" } },
    }));
    for (const [index, effect] of scenario.effects(structuredClone(original)).entries()) {
      const results = structuredClone(original);
      const messages: CanonicalMessage[] = [{ role: "user", content: [{ type: "text", text: "original Context" }] }];
      let saves = 0, compactions = 0, later = 0, statuses = 0;
      const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages },
        host: { persistence: {
          onDurableMessage: () => { saves++; }, onCompactPersisted: () => { compactions++; },
        } } }, messages, results };
      const store = new ContextStore(messages);
      bindLoopContext(frame.input, store);
      const before = structuredClone(store.snapshot());
      const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [],
        emitStatus: async () => { statuses++; assert.fail("rejected effect must not emit status"); },
      }, [
        { id: "invalid", apiVersion: 2, create: () => ({ hooks: { beforeToolCommit: ((view: Parameters<LoopHandler<"beforeToolCommit">>[0]) => {
          assert.deepEqual(view.results, original);
          assert.ok(Object.isFrozen(view.results));
          return { effects: [effect] };
        // Loaded JavaScript plugins can return effects excluded by the stage's TypeScript contract.
        }) as LoopHandler<"beforeToolCommit"> } }) },
        { id: "later", apiVersion: 2, create: () => ({ order: { beforeToolCommit: { after: ["invalid"] } },
          hooks: { beforeToolCommit: () => { later++; return {}; } } }) },
      ]);
      t.after(() => runtime.dispose());
      const lifecycle: LifecycleUnitEvent[] = [];
      runtime.subscribeUnitEvents(event => { lifecycle.push(event); });
      await runtime.initialize(frame.input, "run");
      const dispatch = runtime.dispatch("beforeToolCommit", frame);
      const emitted: AgentEvent[] = [];
      let outcome;
      while (true) {
        const next = await dispatch.next();
        if (next.done) { outcome = next.value; break; }
        emitted.push(next.value);
      }
      assert.equal(outcome.type, "stop", `${scenario.name} input ${index}`);
      assert.equal(outcome.termination.type, "error");
      assert.match(outcome.failure!.message, scenario.error);
      assert.equal(frame.results, results);
      assert.deepEqual(results, original);
      assert.deepEqual(frame.messages, messages);
      assert.deepEqual(store.snapshot(), before);
      assert.deepEqual(store.receipts(), []);
      assert.deepEqual([saves, compactions, later, statuses], [0, 0, 0, 0]);
      assert.deepEqual(emitted, []);
      assert.deepEqual(lifecycle.map(event => event.type), ["started", "failed", "skipped"]);
      assert.equal(lifecycle[0].invocationId, lifecycle[1].invocationId);
      assert.equal(lifecycle[2].type === "skipped" && lifecycle[2].reason, "failed");
    }
  });
}
