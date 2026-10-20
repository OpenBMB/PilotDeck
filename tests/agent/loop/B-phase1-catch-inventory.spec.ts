import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext, appendLoopContext, commitLoopSteer, commitContextCompaction, persistLoopMessage, persistProjectedLoopMessage } from "../../../src/agent/runtime/context/loopContext.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";
import { HostTurnUnitRuntime } from "../../../src/agent/turn/HostTurnUnitRuntime.js";
import { LifecycleUnitEvents } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import { AgentScopeLiveEventBus } from "../../../src/agent/scope/AgentScopeLiveEventBus.js";
import { AgentFactoryProvider } from "../../../src/agent/scope/AgentFactoryProvider.js";
import { AgentEventPump } from "../../../src/agent/stream/eventPump.js";
import { resolveRoutedModelMaxContextTokens } from "../../../src/agent/runtime/modelContextWindow.js";
import { logAutoCompactFailure } from "../../../src/agent/loop/compaction/compactionSupport.js";
import { logMemoryCatch } from "../../../src/context/memory/edgeclaw-memory-core/src/core/utils/text.js";
import { loadStaffDeckSopDefinitions } from "../../../src/sop/staffdeck/StaffDeckSopDefinitions.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";

const message = { role: "user" as const, content: [{ type: "text" as const, text: "hello" }] };
const original = Object.assign(new Error("private diagnostic payload"), { code: "TEST_FAILURE" });
function input(): AgentLoopInput { return { turn: { sessionId: "s", turnId: "t", messages: [] } }; }
type Row = { operation: string; level: string; sessionId?: string; turnId?: string; operationId?: string; stage?: string };
async function capture(run: (rows: Row[]) => void | Promise<void>) {
  const rows: Row[] = [];
  const writes: string[] = [];
  const write = process.stderr.write;
  process.stderr.write = ((chunk: unknown) => {
    const text = String(chunk); writes.push(text);
    if (text.startsWith("{")) rows.push(JSON.parse(text));
    return true;
  }) as typeof write;
  try { await run(rows); } finally { process.stderr.write = write; }
  assert.ok(writes.every(text => !text.includes("private diagnostic payload")));
  return rows;
}

test("context apply and five host projection handlers log locally and retain rejection/reservation semantics", async () => {
  const rows = await capture(async () => {
    const store = new ContextStore([]);
    assert.throws(() => store.apply({ type: "append", messages: [] }, { operationId: "op", actor: "test", reason: "test" }, 1), /revision conflict/);
    const append = input();
    const failedStore = new ContextStore([]);
    failedStore.apply = () => { throw original; };
    bindLoopContext(append, failedStore);
    assert.throws(() => appendLoopContext(append, [], [message], "test"), error => error === original);
    const steer = input(); steer.host = { steer: { commitSteerMessage: async () => { throw original; } } };
    await assert.rejects(commitLoopSteer(steer, "item", message), error => error === original);
    const compact = input(); const compactStore = new ContextStore([]); bindLoopContext(compact, compactStore);
    await assert.rejects(commitContextCompaction(compact, [], async () => { throw original; }, "test"), error => error === original);
    compactStore.reserve("after", 0)();
    for (const project of [false, true]) {
      const turn = input(); const current = new ContextStore([]); bindLoopContext(turn, current);
      turn.host = { persistence: { commitMessage: async () => { throw original; } } };
      await assert.rejects(project ? persistProjectedLoopMessage(turn, [], message, "test") : persistLoopMessage(turn, message), error => error === original);
      current.reserve("after", 0)();
    }
  });
  assert.deepEqual(rows.map(r => r.operation), ["context-store:apply", "loop-context:append", "loop-context:steer", "loop-context:compact", "loop-context:persist-message", "loop-context:project-message"]);
  assert.equal(rows[0]!.operationId, "op");
  for (const row of rows.slice(1)) assert.deepEqual([row.level, row.sessionId, row.turnId], ["warn", "s", "t"]);
});

test("steer commit/close and host unit failures preserve the original Error and skip later units", async () => {
  const rows = await capture(async () => {
    const commit = new HostSteerCommit({ persistSteerMessage: async () => { throw original; } }, value => value);
    await assert.rejects(commit.persist("item", message), error => error === original);
    const delivery = new TurnSteerDelivery("s", "t", {
      open() {}, drain: async () => [], drainOrClose: async () => ({ messages: [], closed: false }),
      claim: async () => {}, ack: () => true, close: async () => { throw original; },
    }, async () => { throw original; }, () => {});
    await assert.rejects(delivery.host.commitSteerMessage!("item", message), error => error === original);
    await assert.rejects(delivery.close(), error => error === original);
    const events = new LifecycleUnitEvents<"hostInput">();
    const runtime = new HostTurnUnitRuntime({ sessionId: "s", turnId: "t", runId: "r" }, events as LifecycleUnitEvents<import("../../../src/agent/turn/HostTurnUnitRuntime.js").HostTurnStage>);
    let later = 0;
    runtime.initialize([
      { id: "first", owner: "test", stage: "hostInput", execute() { throw original; } },
      { id: "later", owner: "test", stage: "hostInput", after: ["first"], execute() { later++; } },
    ]);
    await assert.rejects(runtime.dispatch("hostInput"), error => error === original);
    assert.equal(later, 0);
  });
  assert.deepEqual(rows.map(r => r.operation), ["host-steer:commit", "turn-steer:commit", "turn-steer:close", "host-turn:unit", "host-turn:unit-failure-handler"]);
  assert.ok(rows.every(r => r.level === "warn"));
});

test("subscriber callback failure, rejected factory transaction and event-pump failure retain drain behavior", async () => {
  const rows = await capture(async () => {
    const bus = new AgentScopeLiveEventBus({ onSubscriberError() { throw original; } });
    let sibling = 0;
    bus.subscribe(() => { throw original; }); bus.subscribe(async () => { throw original; });
    bus.subscribe(() => { sibling++; });
    assert.equal(await bus.publish({ type: "test" }), true);
    assert.equal(sibling, 1); assert.equal(bus.inFlight, 0); await bus.dispose();
    const factory = new AgentFactoryProvider();
    await assert.rejects(factory.create("test", async () => { throw original; }), error => error === original);
    assert.equal(factory.inFlightTransactions, 0); await factory.dispose();
    let drains = 0;
    const pump = new AgentEventPump({ drain() { drains++; return []; } });
    await assert.rejects(async () => { for await (const _ of pump.awaitCompactionWithEvents(Promise.reject(original))) {} }, error => error === original);
    assert.ok(drains >= 1);
  });
  assert.equal(rows.filter(r => r.operation === "agent-live-events:subscriber").length, 2);
  assert.equal(rows.filter(r => r.operation === "agent-live-events:error-callback").length, 2);
  assert.ok(rows.some(r => r.operation === "agent-factory:transaction" && r.level === "warn"));
  assert.ok(rows.some(r => r.operation === "agent-event-pump:compaction" && r.level === "warn"));
});

test("probe/definitions, compact helper and lifecycle observer use safe levels without replacing outcomes", async () => {
  const rows = await capture(async () => {
    assert.equal(resolveRoutedModelMaxContextTokens({ modelRuntime: { getCapabilities() { throw original; } }, agentModel: { id: "p/m", provider: "p", model: "m" }, provider: "p", model: "m" }), undefined);
    assert.throws(() => loadStaffDeckSopDefinitions(new URL("../../../src/sop", import.meta.url).pathname), /Failed to read/);
    logAutoCompactFailure("pre-routing", { sessionId: "s", turnId: "t" }, original);
    const events = new LifecycleUnitEvents();
    events.subscribe(() => { throw original; }); events.subscribe(async () => { throw original; });
    events.emit({ type: "started", sessionId: "s", turnId: "t", runId: "r", unitId: "u", stage: "test", invocationId: "i" });
    await Promise.resolve();
    logMemoryCatch("sqlite-rename-copy-fallback", original);
  });
  assert.ok(rows.some(r => r.operation === "agent-model:context-window-probe" && r.level === "debug"));
  assert.ok(rows.some(r => r.operation === "agent:auto-compact" && r.stage === "pre-routing" && r.sessionId === "s"));
  assert.equal(rows.filter(r => r.operation === "lifecycle-unit:observer" && r.level === "warn").length, 2);
  assert.ok(rows.some(r => r.operation === "sqlite-rename-copy-fallback" && r.level === "warn"));
  const write = process.stderr.write;
  process.stderr.write = (() => { throw original; }) as typeof write;
  try { assert.doesNotThrow(() => logAutoCompactFailure("pre-routing", { sessionId: "s", turnId: "t" }, original)); }
  finally { process.stderr.write = write; }
});

test("actual sqlite rename handler logs both permission fallback and original rethrow", () => {
  const source = readFileSync(new URL("../../../src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("function robustRenameSync("), source.indexOf("function sortSnapshotFiles("));
  const code = ts.transpile(body, { target: ts.ScriptTarget.ES2022 });
  for (const codeValue of ["EPERM", "EIO"]) {
    const error = Object.assign(new Error("test"), { code: codeValue });
    const calls: string[] = [];
    const rename = runInNewContext(`${code}; robustRenameSync`, {
      renameSync() { throw error; }, cpSync() { calls.push("copy"); }, rmSync() { calls.push("delete"); },
      logMemoryCatch(operation: string, caught: unknown) { assert.equal(caught, error); calls.push(operation); },
    });
    if (codeValue === "EPERM") { rename("src", "dst"); assert.deepEqual(calls, ["sqlite-rename-copy-fallback", "copy", "delete"]); }
    else { assert.throws(() => rename("src", "dst"), caught => caught === error); assert.deepEqual(calls, ["sqlite-rename"]); }
  }
});
