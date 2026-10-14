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
import type { LoopPlugin, LoopPluginConfig } from "../../../src/agent/loop/plugins/protocol.js";
import { parseLoopPluginConfig } from "../../../src/agent/loop/plugins/config.js";
import { loadLoopPlugins, describeLoopPlugins } from "../../../src/agent/loop/plugins/loader.js";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { PolicyFrame } from "../../../src/agent/loop/plugins/internal.js";

const done: CanonicalModelEvent[] = [{ type: "text_delta", text: "done" }, { type: "message_end", finishReason: "stop" }];

test("internal continuation does not consume plugin recovery retries or dispatch later hooks", async () => {
  let later = 0;
  const runtime = new LoopPluginRuntime({
    now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => { assert.fail("internal continuation must not emit plugin status"); },
    beforeStage: { beforeComplete: async function* (frame) {
      yield { type: "turn_continued", sessionId: "s", turnId: "t", reason: "user_steer" };
      return { type: "retry", messages: frame.messages, finalMessage: frame.finalMessage };
    } },
  }, [{ id: "test", apiVersion: 2, create: () => ({ hooks: {
    beforeComplete: () => { later++; return {}; },
    beforeStop: () => ({ decision: { type: "retry", reason: "recover", advance: false, notify: false } }),
  } }) }]);
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] }, policy: { maxTurns: 2 } }, messages: [] };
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
    assert.deepEqual(result.events, [{ type: "turn_continued", sessionId: "s", turnId: "t", reason: "user_steer" }]);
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
