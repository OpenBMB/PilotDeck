import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { LoopCommitUnitRuntime, type AgentLoopUnitStage } from "../../../src/agent/loop/LoopCommitUnitRuntime.js";
import { LifecycleUnitEvents, type LifecycleUnitEvent } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import type { AgentLoopHost } from "../../../src/agent/loop/AgentLoopInput.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";

type UnitEvent = LifecycleUnitEvent<AgentLoopUnitStage>;
const text: CanonicalMessage = { role: "assistant", content: [{ type: "text", text: "saved" }] };

function fixture(tools = false, plugins: LoopPlugin[] = []) {
  const requests: CanonicalMessage[][] = [];
  const config: AgentRuntimeConfig = {
    provider: "test", model: "test", cwd: "/tmp", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }),
    agentLoop: { plugins: plugins.map(plugin => ({ id: plugin.id })) },
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: {
      prepare: async ({ request }) => ({ request, provider: "test", model: "test" }),
      async *stream({ prepared }) {
        requests.push(structuredClone(prepared.request.messages));
        if (tools && requests.length === 1) {
          yield { type: "tool_call_end", toolCall: { id: "call", name: "tool", input: {} } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          yield { type: "text_delta", text: "done" };
          yield { type: "message_end", finishReason: "stop" };
        }
      },
    },
    toolExecution: { list: () => [], executeAll: async calls => calls.map(call => ({
      type: "success" as const, toolCallId: call.id, toolName: call.name,
      content: [{ type: "text" as const, text: "ok" }], startedAt: "now", completedAt: "now",
    })) },
  } }), plugins);
  const events: UnitEvent[] = [];
  loop.subscribeUnitEvents(event => { events.push(event); });
  const run = (persistence?: AgentLoopHost["persistence"], signal?: AbortSignal) => loop.run({
    turn: { sessionId: "session", turnId: "turn", messages: [] },
    execution: { identity: { runId: "run" }, abortSignal: signal }, host: { persistence },
  });
  return { loop, events, requests, run };
}

function paired(events: UnitEvent[]): void {
  for (const event of events.filter(event => event.type === "started")) {
    assert.equal(events.filter(other => other.invocationId === event.invocationId && other.type !== "started").length, 1);
    assert.equal(event.sessionId, "session");
    assert.equal(event.runId, "run");
  }
  assert.equal(new Set(events.filter(event => event.type === "started").map(event => event.invocationId)).size,
    events.filter(event => event.type === "started").length);
}

test("ordinary assistant and tool commits share the real inventory and retain timeline positions", async () => {
  const f = fixture(true);
  const saved: CanonicalMessage[] = [];
  for await (const _event of f.run({ onDurableMessage: message => { saved.push(structuredClone(message)); } })) {}
  assert.ok(saved.some(message => message.content.some(block => block.type === "tool_call")));
  assert.ok(saved.some(message => message.content.some(block => block.type === "tool_result")));
  assert.equal(f.events.filter(event => event.unitId === "loop.commit.message" && event.type === "completed").length, saved.length);
  assert.ok(saved.every(message => message.content.some(block => block.timeline)));
  assert.deepEqual(f.loop.describeUnits().filter(unit => unit.owner === "AgentLoop").map(unit => unit.id),
    ["loop.commit.message", "loop.commit.close-pairs"]);
  assert.equal(f.events.at(-1)?.type, "skipped");
  paired(f.events);
});

test("early close pairs a durable tool call through an observed message commit", async () => {
  const f = fixture(true);
  const saved: CanonicalMessage[] = [];
  const stream = f.run({ onDurableMessage: message => { saved.push(structuredClone(message)); } });
  for (;;) {
    const next = await stream.next();
    assert.equal(next.done, false);
    if (!next.done && next.value.type === "assistant_message") break;
  }
  await stream.return(undefined as never);
  assert.equal(saved.length, 2);
  assert.ok(saved[1].content.some(block => block.type === "tool_result" && block.toolCallId === "call"));
  assert.deepEqual(f.events.filter(event => event.unitId === "loop.commit.close-pairs").map(event => event.type), ["started", "completed"]);
  paired(f.events);
});

test("partial persistence failure is observed once and suppresses pairing compensation", async () => {
  const f = fixture(true);
  let attempts = 0;
  const error = new Error("partial write");
  await assert.rejects(async () => {
    for await (const _event of f.run({ onDurableMessage: () => { attempts++; throw error; } })) {}
  }, candidate => candidate === error);
  assert.equal(attempts, 1);
  assert.equal(f.events.find(event => event.unitId === "loop.commit.message" && event.type !== "started")?.type, "failed");
  assert.equal(f.events.at(-1)?.type, "skipped");
  paired(f.events);
});

test("no persistence capability registers no message or compaction commit", async () => {
  const f = fixture();
  for await (const _event of f.run()) {}
  assert.deepEqual(f.loop.describeUnits().filter(unit => unit.owner === "AgentLoop").map(unit => unit.id), ["loop.commit.close-pairs"]);
  assert.equal(f.events.some(event => event.unitId === "loop.commit.message"), false);
});

test("a failed tool-result write leaves pairing disabled without retrying any pending call", async () => {
  const f = fixture(true);
  let writes = 0;
  await assert.rejects(async () => {
    for await (const _event of f.run({ onDurableMessage: () => {
      if (++writes === 2) throw new Error("tool result unavailable");
    } })) {}
  }, /tool result unavailable/);
  assert.equal(writes, 2);
  assert.equal(f.requests.length, 1);
  assert.equal(f.events.at(-1)?.type, "skipped");
  paired(f.events);
});

test("cancellation during persistence waits for its receipt and reports completed commitment", async () => {
  const f = fixture();
  const abort = new AbortController();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const writing = new Promise<void>(resolve => { started = resolve; });
  const task = (async () => {
    for await (const _event of f.run({ onDurableMessage: async () => { started(); await pending; } }, abort.signal)) {}
  })();
  await writing;
  abort.abort("cancel");
  assert.equal(f.events.some(event => event.unitId === "loop.commit.message" && event.type === "completed"), false);
  release();
  await task;
  assert.equal(f.events.find(event => event.unitId === "loop.commit.message" && event.type !== "started")?.type, "completed");
  paired(f.events);
});

test("compaction callbacks are observed through plugin effects with original payloads", async () => {
  const boundary = { kind: "compact" as const, subtype: "compact_boundary" as const,
    compactMetadata: { trigger: "manual" as const, preTokens: 1, compactionId: "compact" } };
  let once = false;
  const plugin: LoopPlugin = { id: "compact", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => {
    if (once) return {};
    once = true;
    return { effects: [{ type: "compact", boundary, messages: [text] }] };
  } } }) };
  const f = fixture(false, [plugin]);
  const saved: unknown[] = [];
  for await (const _event of f.run({ onCompactPersisted: compact => { saved.push(compact); } })) {}
  assert.equal(saved.length, 1);
  assert.deepEqual(f.events.filter(event => event.unitId === "loop.commit.compaction").map(event => event.type), ["started", "completed"]);
  assert.ok(f.requests[0].some(message => message.content.some(block => block.type === "text" && block.text === "saved")));
  paired(f.events);
});

test("initialization failure exposes neither fixed inventory nor commit events", async () => {
  const f = fixture(false, [{ id: "broken", apiVersion: 2, create: () => { throw new Error("create failed"); } }]);
  for await (const _event of f.run({ onDurableMessage: () => {} })) {}
  assert.deepEqual(f.loop.describeUnits(), []);
  assert.deepEqual(f.events, []);
});

test("fixed operations isolate observers, clone inventories and support unsubscribe", async () => {
  const bus = new LifecycleUnitEvents<AgentLoopUnitStage>();
  const events: UnitEvent[] = [];
  const warn = console.warn;
  console.warn = () => {};
  try {
    bus.subscribe(() => { throw new Error("observer"); });
    bus.subscribe(async () => { throw new Error("async observer"); });
    const off = bus.subscribe(event => { events.push(event); });
    const runtime = new LoopCommitUnitRuntime({ sessionId: "session", turnId: "turn", runId: "run" }, bus,
      { onDurableMessage: () => {} }, { enabled: () => false, execute: async () => {} });
    const inventory = runtime.describeUnits();
    inventory.splice(0);
    assert.equal(runtime.describeUnits().length, 2);
    await runtime.execute("loop.commit.message", text);
    off();
    await runtime.execute("loop.commit.message", text);
    assert.equal(events.length, 2);
    paired(events);
  } finally { console.warn = warn; }
});

test("compaction failure preserves the original error and completes one failed invocation", async () => {
  const bus = new LifecycleUnitEvents<AgentLoopUnitStage>();
  const events: UnitEvent[] = [];
  bus.subscribe(event => { events.push(event); });
  const error = new Error("compaction write failed");
  const runtime = new LoopCommitUnitRuntime({ sessionId: "session", turnId: "turn", runId: "run" }, bus,
    { onCompactPersisted: () => { throw error; } }, { enabled: () => false, execute: async () => {} });
  assert.deepEqual(runtime.describeUnits().map(unit => unit.id), ["loop.commit.compaction", "loop.commit.close-pairs"]);
  await assert.rejects(runtime.execute("loop.commit.compaction", {
    boundary: { kind: "compact", subtype: "compact_boundary", compactMetadata: { trigger: "manual", preTokens: 1 } }, messages: [],
  }), candidate => candidate === error);
  assert.deepEqual(events.map(event => event.type), ["started", "failed"]);
  paired(events);
});
