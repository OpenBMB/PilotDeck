import assert from "node:assert/strict";
import test from "node:test";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { HostTurnUnitRuntime, type HostTurnStage, type HostTurnUnit } from "../../../src/agent/turn/HostTurnUnitRuntime.js";
import { LifecycleUnitEvents, type LifecycleUnitEvent } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { LifecycleRuntime, type LifecycleDispatchInput } from "../../../src/lifecycle/index.js";
import type { AgentTurnResult } from "../../../src/agent/protocol/result.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

type HostEvent = LifecycleUnitEvent<HostTurnStage>;
const inputIds = ["accept-input", "commit-input", "input-metadata", "input-hooks"].map(id => `host.turn.${id}`);
const hostIds = ["host.turn.start-hooks", ...inputIds,
  ...["end-hooks", "commit-result", "metadata-tail", "settle-session"].map(id => `host.turn.${id}`)];

function fixture(options: { failHook?: string; failSave?: boolean; unknown?: boolean; aborted?: boolean; failStart?: boolean;
  failInput?: boolean; blockInput?: boolean; failStatus?: "sync" | "async" } = {}) {
  const calls: string[] = [];
  let saveAttempts = 0;
  let closed = 0;
  let failure = options.failHook;
  class Hooks extends LifecycleRuntime {
    override async dispatch(input: LifecycleDispatchInput) {
      calls.push(input.event);
      if (input.event === failure) { failure = undefined; throw new Error(`failed ${input.event}`); }
      if (options.blockInput && input.event === "UserPromptSubmit") {
        return { effects: [{ type: "block" as const, reason: "blocked", source: "test" }], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
      }
      return { effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
    }
  }
  class Writer extends InMemoryTranscriptWriter {
    override recordTurnResult(sessionId: string, turnId: string, result: AgentTurnResult) {
      saveAttempts++;
      calls.push("save");
      if (options.failSave) throw new Error("result storage unavailable");
      return super.recordTurnResult(sessionId, turnId, result);
    }
  }
  const writer = new Writer();
  if (options.failInput) writer.recordAcceptedInput = () => { throw new Error("input write failed"); };
  if (options.failStatus) writer.recordAgentStatusMessage = () => {
    if (options.failStatus === "sync") throw new Error("status write failed");
    return Promise.reject(new Error("status write failed"));
  };
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run(input) {
      try {
        calls.push("model");
        yield { type: "model_request_started", sessionId: input.turn.sessionId, turnId: input.turn.turnId, provider: "test", model: "test" };
        if (options.unknown) throw Object.assign(new Error("uncertain sidecar result"), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
        const result: AgentTurnResult = {
          type: options.aborted ? "aborted" : "success", stopReason: options.aborted ? "aborted_streaming" : "completed",
          sessionId: input.turn.sessionId, turnId: input.turn.turnId, usage: {}, permissionDenials: [], turns: 1,
          startedAt: "now", completedAt: "now",
        };
        yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
        yield { type: "user_prompt_submitted", sessionId: result.sessionId, turnId: result.turnId, prompt: "known result" };
        return { result, messages: input.turn.messages };
      } finally { closed++; }
    },
  };
  const hooks = new Hooks();
  const runner = new TurnRunner(loop, writer, undefined, undefined, hooks,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  if (options.failStart) runner.sessionEventRecorder.startTurn = async () => { throw new Error("start storage unavailable"); };
  const session = new AgentSession({ sessionId: "session", lifecycle: hooks, turnRunner: runner });
  return { runner, writer, session, handle: new AgentHandle(session), calls, saves: () => saveAttempts, closed: () => closed };
}

function assertPaired(events: HostEvent[]): void {
  const invocations = new Map<string, HostEvent[]>();
  for (const event of events) {
    const invocation = invocations.get(event.invocationId) ?? [];
    invocation.push(event);
    invocations.set(event.invocationId, invocation);
  }
  for (const invocation of invocations.values()) {
    const types = invocation.map(event => event.type);
    if (types[0] === "skipped") assert.deepEqual(types, ["skipped"]);
    else {
      assert.equal(types[0], "started");
      assert.equal(types.length, 2);
      assert.ok(["completed", "failed", "cancelled"].includes(types[1]));
      const end = invocation[1];
      if (end.type !== "started") assert.ok(end.durationMs >= 0);
    }
  }
}

test("Session forwards the actual host inventory and observes execution before public completion", async () => {
  const f = fixture();
  const events: HostEvent[] = [];
  assert.deepEqual(f.session.describeUnits(), []);
  const unsubscribe = f.session.subscribeUnitEvents(event => { events.push(event); });
  const stream = f.handle.submit({ type: "text", text: "hello" }, { turnId: "first", execution: { runId: "host-run" } });
  assert.deepEqual(f.runner.describeUnits(), []);
  const terminal: string[] = [];
  for await (const event of stream) {
    if (event.type === "turn_completed") {
      assert.equal(events.at(-1)?.unitId, "host.turn.settle-session");
      assert.equal(events.at(-1)?.type, "completed");
      assert.equal(f.session.snapshot().currentTurnId, undefined);
    }
    if (event.type === "turn_completed" || event.type === "session_ended") terminal.push(event.type);
  }
  const units = f.session.describeUnits();
  assert.deepEqual(units.map(unit => unit.id), hostIds);
  assert.deepEqual(units, f.runner.describeUnits());
  assert.ok(units.every(unit => unit.scope === "turn" && unit.execution === "awaited"));
  for (const stage of ["hostStart", "hostInput", "hostInputHooks", "hostFinalize", "hostSettle"] as const) {
    const stageUnits = units.filter(unit => unit.stage === stage);
    assert.deepEqual(stageUnits.map(unit => unit.order), stageUnits.map((_, index) => index + 1));
    assert.deepEqual(events.filter(event => event.stage === stage && event.type === "started").map(event => event.unitId), stageUnits.map(unit => unit.id));
  }
  assert.ok(events.every(event => event.runId === "host-run" && event.turnId === "first" && event.sessionId === "session"));
  assert.deepEqual(terminal, ["turn_completed", "session_ended"]);
  assert.equal(f.writer.entries.filter(entry => entry.type === "turn_result").length, 1);
  assertPaired(events);
  (units[0].before as string[]).push("mutated");
  units.splice(0);
  assert.deepEqual(f.runner.describeUnits().map(unit => unit.id), hostIds);
  assert.deepEqual(f.runner.describeUnits()[0].before, []);
  unsubscribe();
  const count = events.length;
  for await (const _event of f.handle.submit({ type: "text", text: "again" }, { turnId: "second" })) {}
  assert.equal(events.length, count);
});

test("direct TurnRunner omits Session units and assigns one fresh identity per run", async () => {
  const f = fixture();
  const events: HostEvent[] = [];
  f.runner.subscribeUnitEvents(event => { events.push(event); });
  for (const turnId of ["first", "second"]) {
    for await (const _event of f.runner.run({ sessionId: "session", turnId, messages: [], input: { type: "text", text: "hello" } })) {}
  }
  assert.deepEqual(f.runner.describeUnits().map(unit => unit.id), [...inputIds, "host.turn.commit-result", "host.turn.metadata-tail"]);
  assert.equal(new Set(events.map(event => event.runId)).size, 2);
  assert.equal(new Set(events.filter(event => event.type === "started").map(event => event.invocationId)).size, 12);
  for (const turnId of ["first", "second"]) assert.equal(new Set(events.filter(event => event.turnId === turnId).map(event => event.runId)).size, 1);
  assertPaired(events);
});

test("host observers cannot mutate events or interrupt execution", async () => {
  const f = fixture();
  const events: HostEvent[] = [];
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "session", turnId: "observer" }, { emit(record) { records.push(record); } });
  f.session.subscribeUnitEvents(event => {
    assert.equal(Object.isFrozen(event), true);
    throw new Error("sync observer");
  });
  f.session.subscribeUnitEvents(async () => { throw new Error("async observer"); });
  f.session.subscribeUnitEvents(event => { events.push(event); });
  for await (const _event of f.handle.submit({ type: "text", text: "hello" }, { observation })) {}
  await Promise.resolve();
  assert.equal(f.saves(), 1);
  assert.equal(f.session.snapshot().status, "idle");
  assert.equal(events.length, 18);
  assert.equal(records.filter(record => record.name === "lifecycle-unit:observer").length, 36);
  assertPaired(events);
});

for (const hook of ["SessionStart", "Setup", "SessionEnd"]) test(`${hook} failure is observed once and preserves host recovery`, async () => {
  const f = fixture({ failHook: hook });
  const events: HostEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  for await (const _event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) {}
  assert.equal(f.saves(), 1);
  assert.equal(f.session.snapshot().status, "failed");
  assert.equal(events.filter(event => event.type === "failed").length, 1);
  assert.equal(events.find(event => event.type === "failed")?.unitId, `host.turn.${hook === "SessionEnd" ? "end" : "start"}-hooks`);
  assert.equal(f.calls.filter(call => call === "SessionEnd").length, 1);
  assertPaired(events);
  for await (const _event of f.handle.submit({ type: "text", text: "again" }, { turnId: "second" })) {}
  assert.equal(f.session.snapshot().status, "idle");
});

test("a failed result write still dispatches settlement without retry or confirmed completion", async () => {
  const options = { failSave: true };
  const f = fixture(options);
  const events: HostEvent[] = [];
  const publicEvents: AgentEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  await assert.rejects(async () => {
    for await (const event of f.handle.submit({ type: "text", text: "hello" })) publicEvents.push(event);
  }, /result storage unavailable/);
  assert.equal(f.saves(), 1);
  assert.equal(publicEvents.some(event => event.type === "turn_completed"), false);
  assert.deepEqual(events.filter(event => event.type !== "started").map(event => [event.unitId, event.type]),
    hostIds.map(id => [id, id === "host.turn.commit-result" ? "failed" : "completed"]));
  assert.equal(f.session.snapshot().currentTurnId, undefined);
  assert.equal(f.handle.inFlight, 0);
  assertPaired(events);
  options.failSave = false;
  for await (const _event of f.handle.submit({ type: "text", text: "again" })) {}
  assert.equal(f.saves(), 2);
  assert.equal(f.session.snapshot().status, "idle");
});

test("result_unknown skips commitment but completes end hooks and Session settlement", async () => {
  const f = fixture({ unknown: true });
  const events: HostEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  await assert.rejects(async () => {
    for await (const _event of f.handle.submit({ type: "text", text: "hello" })) {}
  }, /uncertain sidecar result/);
  assert.equal(f.saves(), 0);
  assert.deepEqual(events.filter(event => event.type === "skipped").map(event => [event.unitId, event.reason]), [["host.turn.commit-result", "precondition"]]);
  assert.equal(events.at(-1)?.unitId, "host.turn.settle-session");
  assert.equal(f.session.snapshot().currentTurnId, undefined);
  assertPaired(events);
});

test("a durable start failure emits no unentered hostStart events", async () => {
  const f = fixture({ failStart: true });
  const events: HostEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  await assert.rejects(async () => {
    for await (const _event of f.handle.submit({ type: "text", text: "hello" })) {}
  }, /start storage unavailable/);
  assert.equal(events.some(event => event.stage === "hostStart"), false);
  assert.deepEqual(events.filter(event => event.type === "skipped").map(event => event.unitId), ["host.turn.end-hooks", "host.turn.commit-result"]);
  assert.equal(f.saves(), 0);
  assert.equal(f.session.snapshot().currentTurnId, undefined);
  assertPaired(events);
});

for (const boundary of ["session_started", "model_request_started", "user_prompt_submitted", "turn_completed"]) {
  test(`closing at ${boundary} keeps host invocations paired and finalization single`, async () => {
    const f = fixture();
    const events: HostEvent[] = [];
    f.session.subscribeUnitEvents(event => { events.push(event); });
    const stream = f.handle.submit({ type: "text", text: "hello" });
    while (true) {
      const next = await stream.next();
      assert.equal(next.done, false);
      if (next.value?.type === boundary && (next.value.type !== "user_prompt_submitted" || next.value.prompt === "known result")) break;
    }
    await stream.return(undefined);
    assert.equal(f.saves(), ["user_prompt_submitted", "turn_completed"].includes(boundary) ? 1 : 0);
    assert.equal(f.closed(), boundary === "session_started" ? 0 : 1);
    assert.equal(f.calls.filter(call => call === "SessionEnd").length, boundary === "session_started" ? 0 : 1);
    assert.equal(f.handle.inFlight, 0);
    assert.equal(f.session.snapshot().currentTurnId, undefined);
    assertPaired(events);
    if (boundary === "session_started") assert.deepEqual(events, []);
  });
}

test("queued and cancelled turns retain unique commitment and complete cleanup units", async () => {
  const f = fixture({ aborted: true });
  const events: HostEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  await f.session.enqueueTurn({ itemId: "queued", turnId: "queued-turn", input: { type: "text", text: "hello" }, submitOptions: {} });
  for await (const _event of f.session.submitQueuedTurn(f.session.pendingTurns()[0])) {}
  assert.equal(f.writer.entries.filter(entry => entry.type === "turn_started").length, 1);
  assert.equal(f.saves(), 1);
  assert.equal(f.session.snapshot().status, "aborted");
  assert.ok(events.filter(event => event.type !== "started").every(event => event.type === "completed"));
  assertPaired(events);
});

test("aborting during result persistence waits for commitment and settlement", async () => {
  const f = fixture();
  const events: HostEvent[] = [];
  let release!: () => void;
  const writing = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const writeStarted = new Promise<void>(resolve => { started = resolve; });
  const complete = f.runner.sessionEventRecorder.completeTurn.bind(f.runner.sessionEventRecorder);
  f.runner.sessionEventRecorder.completeTurn = async result => { started(); await writing; await complete(result); };
  f.session.subscribeUnitEvents(event => { events.push(event); });
  const draining = (async () => { for await (const _event of f.handle.submit({ type: "text", text: "hello" })) {} })();
  await writeStarted;
  f.session.abort("cancel during save");
  assert.equal(f.handle.inFlight, 1);
  assert.equal(events.some(event => event.unitId === "host.turn.settle-session"), false);
  release();
  await draining;
  assert.equal(f.saves(), 1);
  assert.equal(f.handle.inFlight, 0);
  assert.equal(events.find(event => event.unitId === "host.turn.commit-result" && event.type !== "started")?.type, "completed");
  assertPaired(events);
});

test("host runtime resolves stable ordering and exposes no partial inventory after initialization failure", async () => {
  const events: HostEvent[] = [];
  const observer = new LifecycleUnitEvents<HostTurnStage>();
  observer.subscribe(event => { events.push(event); });
  const runtime = new HostTurnUnitRuntime({ sessionId: "s", turnId: "t", runId: "r" }, observer);
  const calls: string[] = [];
  const unit = (id: string, after: string[] = [], stage: HostTurnStage = "hostFinalize"): HostTurnUnit => ({
    id, stage, owner: "test", after, execute: () => { calls.push(id); },
  });
  assert.deepEqual(runtime.describeUnits(), []);
  runtime.initialize([unit("second", ["first"]), unit("first"), unit("third", ["optional-missing"])]);
  assert.deepEqual(runtime.describeUnits().map(unit => unit.id), ["first", "second", "third"]);
  await runtime.dispatch("hostFinalize");
  assert.deepEqual(calls, ["first", "second", "third"]);
  assertPaired(events);
  assert.throws(() => runtime.initialize([unit("same", [], "hostStart"), unit("same")]), /Duplicate/);
  assert.deepEqual(runtime.describeUnits(), []);
  assert.throws(() => runtime.initialize([unit("start", [], "hostStart"), unit("a", ["b"]), unit("b", ["a"])]), /Cyclic/);
  assert.deepEqual(runtime.describeUnits(), []);
  const count = events.length;
  await runtime.dispatch("hostStart");
  assert.equal(events.length, count);
});

test("unhandled host unit failures skip the rest of that entered stage", async () => {
  const events: HostEvent[] = [];
  const observer = new LifecycleUnitEvents<HostTurnStage>();
  observer.subscribe(event => { events.push(event); });
  const runtime = new HostTurnUnitRuntime({ sessionId: "s", turnId: "t", runId: "r" }, observer);
  runtime.initialize([
    { id: "fail", owner: "test", stage: "hostFinalize", execute: () => { throw new Error("save failed"); } },
    { id: "later", owner: "test", stage: "hostFinalize", execute: () => assert.fail("should be skipped") },
    { id: "settle", owner: "test", stage: "hostSettle", execute: () => {} },
  ]);
  await assert.rejects(runtime.dispatch("hostFinalize"), /save failed/);
  assert.deepEqual(events.map(event => [event.unitId, event.type]), [["fail", "started"], ["fail", "failed"], ["later", "skipped"]]);
  assertPaired(events);
});

test("input persistence failure skips metadata and never enters input hooks", async () => {
  const f = fixture({ failInput: true });
  const events: HostEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  await assert.rejects(async () => {
    for await (const _event of f.session.submit({ type: "text", text: "unsaved" })) {}
  }, { code: "AGENT_LOOP_RESULT_UNKNOWN" });
  assert.deepEqual(events.filter(event => event.stage === "hostInput" && event.type !== "started")
    .map(event => [event.unitId, event.type]), [
    ["host.turn.accept-input", "completed"], ["host.turn.commit-input", "failed"], ["host.turn.input-metadata", "skipped"],
  ]);
  assert.equal(events.some(event => event.stage === "hostInputHooks"), false);
  assert.deepEqual(f.session.snapshot().messages, []);
  assert.equal(f.calls.includes("model"), false);
  assertPaired(events);
});

test("throwing input hooks retain durable human and synthetic input for the next turn", async () => {
  const f = fixture({ failHook: "UserPromptSubmit" });
  const synthetic = { role: "user" as const, content: [{ type: "text" as const, text: "synthetic" }], metadata: { synthetic: true } };
  for await (const _event of f.session.submit({ type: "text", text: "first" }, { syntheticMessages: [synthetic] })) {}
  assert.equal(f.calls.includes("model"), false);
  assert.equal(f.session.snapshot().messages.length, 2);
  for await (const _event of f.session.submit({ type: "text", text: "second" })) {}
  assert.deepEqual(f.session.snapshot().messages.map(message => message.content[0]), [
    { type: "text", text: "first" }, { type: "text", text: "synthetic" }, { type: "text", text: "second" },
  ]);
});

test("blocking input hooks complete their unit without invoking the model", async () => {
  const f = fixture({ blockInput: true });
  const events: HostEvent[] = [];
  f.session.subscribeUnitEvents(event => { events.push(event); });
  for await (const _event of f.session.submit({ type: "text", text: "blocked" })) {}
  assert.equal(f.calls.includes("model"), false);
  assert.equal(f.session.snapshot().status, "failed");
  assert.equal(events.find(event => event.unitId === "host.turn.input-hooks" && event.type !== "started")?.type, "completed");
});

for (const failStatus of ["sync", "async"] as const) test(`SessionEnd failure still publishes committed completion after ${failStatus} diagnostic failure`, async () => {
  const f = fixture({ failHook: "SessionEnd", failStatus });
  const terminals: string[] = [];
  for await (const event of f.session.submit({ type: "text", text: "hello" })) {
    if (event.type === "turn_completed" || event.type === "session_ended") terminals.push(event.type);
  }
  assert.equal(f.saves(), 1);
  assert.deepEqual(terminals, ["turn_completed", "session_ended"]);
  assert.equal(f.session.snapshot().status, "failed");
});
