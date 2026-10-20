import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionRuntime } from "../../src/session/events/SessionRuntime.js";
import { SessionProjectionDriver } from "../../src/session/projection/SessionProjectionDriver.js";
import { SessionProjectionRegistry } from "../../src/session/projection/SessionProjectionRegistry.js";
import { createDefaultSessionProjectionRegistry } from "../../src/session/projection/BuiltinSessionProjections.js";
import { AGENT_TRANSCRIPT_PROJECTION_NAMES, projectAgentTranscriptEntries } from "../../src/session/projection/AgentTranscriptProjections.js";
import type { SessionProjectionDefinition } from "../../src/session/projection/SessionProjection.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { mergeSessionUsage } from "../../src/agent/session/AgentSessionState.js";
import { WEB_HISTORY_PROJECTION_NAMES, type WebTokenUsageProjectionResult } from "../../src/session/projection/WebHistoryProjections.js";

const count = (name: string): SessionProjectionDefinition<number> => ({
  name, version: 1, create: () => 0, reduce: state => state + 1,
  checkpoint: { encode: state => state, decode: value => {
    if (typeof value !== "number") throw new Error("bad checkpoint");
    return value;
  } },
});
const entry = (sequence: number): AgentTranscriptEntry => ({
  type: "session_metadata", sessionId: "s", turnId: "t", sequence,
  entryId: `e${sequence}`, createdAt: "now", metadata: {},
});

test("a reducer and diagnostic sink failure cannot block good cells or publish stale state", async () => {
  const runtime = new SessionRuntime();
  const registry = new SessionProjectionRegistry();
  registry.register({ ...count("bad"), reduce: () => { throw new Error("bad reducer"); } });
  registry.register(count("good"));
  const driver = new SessionProjectionDriver({ runtime, registry, onError: () => { throw new Error("bad sink"); } });
  await runtime.append("s", "t", { type: "session_metadata", metadata: {} });
  assert.deepEqual(driver.snapshot(), { asOfSequence: 1, values: { good: 1 } });
  assert.equal(driver.checkpoint().good.asOfSequence, 1);
  assert.equal(driver.checkpoint().bad, undefined);
  driver.dispose();
});

test("hydrate failure retains the old complete snapshot and checkpoint", () => {
  const registry = new SessionProjectionRegistry();
  registry.register(count("first"));
  registry.register({ ...count("second"), reduce: (state, item) => {
    if (item.sequence === 2) throw new Error("hydrate failed");
    return state + 1;
  } });
  registry.register(count("last"));
  const driver = new SessionProjectionDriver({ registry, entries: [entry(1)] });
  const before = driver.snapshot();
  const checkpoint = driver.checkpoint();
  assert.throws(() => driver.hydrate([entry(1), entry(2)]), /hydrate failed/);
  assert.deepEqual(driver.snapshot(), before);
  assert.deepEqual(driver.checkpoint(), checkpoint);
  driver.dispose();
});

test("view and checkpoint encoder failures leave the other cells queryable", () => {
  const registry = new SessionProjectionRegistry();
  registry.register({ ...count("bad-view"), finalize: () => { throw new Error("view failed"); } });
  registry.register({ ...count("bad-codec"), checkpoint: {
    encode: () => { throw new Error("encode failed"); }, decode: () => 0,
  } });
  registry.register(count("good"));
  const driver = new SessionProjectionDriver({ registry, entries: [entry(1)], onError: () => { throw new Error("sink"); } });
  assert.deepEqual(driver.snapshot().values, { "bad-codec": 1, good: 1 });
  assert.deepEqual(Object.keys(driver.checkpoint()), ["good"]);
  driver.dispose();
});

test("registry observer failure returns a usable registration and does not block late cells", () => {
  const registry = new SessionProjectionRegistry();
  let brokenCalls = 0;
  registry.subscribe(() => { brokenCalls++; throw new Error("observer failed"); });
  const driver = new SessionProjectionDriver({ registry, entries: [entry(1)] });
  const registration = registry.register(count("late"));
  assert.equal(driver.stateOf("late"), 1);
  assert.equal(registration.active, true);
  assert.throws(() => registry.register(count("late")), /already registered/);
  registration.dispose();
  assert.equal(driver.stateOf("late"), undefined);
  const replacement = registry.register(count("late"));
  registration.dispose();
  assert.equal(driver.stateOf("late"), 1);
  assert.equal(brokenCalls, 1);
  replacement.dispose();
  driver.dispose();
});

test("invalid checkpoint decoding and a missing watermark anchor rebuild from facts despite a failing sink", () => {
  const registry = new SessionProjectionRegistry();
  registry.register(count("count"));
  for (const cell of [
    { version: 1, asOfSequence: 1, state: "invalid" },
    { version: 1, asOfSequence: 2, state: 99 },
    { version: 1, asOfSequence: -5, state: 99 },
  ]) {
    const driver = new SessionProjectionDriver({ registry, entries: [entry(1), entry(3)],
      checkpoint: { count: cell }, onError: () => { throw new Error("sink"); } });
    assert.equal(driver.stateOf("count"), 2);
    assert.equal(driver.checkpoint().count.asOfSequence, 3);
    driver.dispose();
  }
});

test("native cost survives live, replay, checkpoint and old-version rebuilding", async () => {
  const runtime = new SessionRuntime();
  const registry = createDefaultSessionProjectionRegistry();
  const live = new SessionProjectionDriver({ runtime, registry });
  for (const [index, nativeCost] of [0.25, 0.5].entries()) {
    const turnId = `t${index}`;
    await runtime.append("s", turnId, { type: "turn_result", result: {
      type: "success", sessionId: "s", turnId, stopReason: "completed", turns: 1,
      permissionDenials: [], usage: { inputTokens: 2, nativeCost }, startedAt: "now", completedAt: "now",
    } });
  }
  const entries = (await runtime.read()).entries;
  const key = AGENT_TRANSCRIPT_PROJECTION_NAMES.turnSummary;
  assert.equal(projectAgentTranscriptEntries(entries).usage.nativeCost, 0.75);
  assert.equal((live.stateOf<{ usage: { nativeCost: number } }>(key))?.usage.nativeCost, 0.75);
  assert.equal(live.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage)?.latestTurnUsage?.nativeCost, 0.5);
  const checkpoint = live.checkpoint();
  for (const state of [checkpoint, { ...checkpoint, [key]: { ...checkpoint[key], version: 1, state: { usage: {}, permissionDenials: [] } } }]) {
    const cold = new SessionProjectionDriver({ registry: createDefaultSessionProjectionRegistry(), entries, checkpoint: state });
    assert.deepEqual(JSON.parse(JSON.stringify(cold.snapshot())), JSON.parse(JSON.stringify(live.snapshot())));
    assert.equal(cold.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage)?.latestTurnUsage?.nativeCost, 0.5);
    cold.dispose();
  }
  live.dispose();
});

test("native JSONL reopen and session projection agree with fallback native cost accounting", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-cost-"));
  const options = { projectRoot: directory, pilotHome: directory, sessionId: "s" };
  try {
    const storage = createAgentProjectSessionStorage(options);
    await storage.restore();
    for (const [index, nativeCost] of [0.25, 0.5].entries()) {
      const turnId = `t${index}`;
      await storage.transcript.recordTurnResult("s", turnId, {
        type: "success", sessionId: "s", turnId, stopReason: "completed", turns: 1,
        permissionDenials: [], usage: { inputTokens: 2, nativeCost }, startedAt: "now", completedAt: "now",
      });
    }
    const live = storage.projections.snapshot();
    assert.equal(storage.projections.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage)?.latestTurnUsage?.nativeCost, 0.5);
    await storage.dispose();
    const reopened = createAgentProjectSessionStorage(options);
    try {
      const history = await reopened.restore();
      assert.deepEqual(history.diagnostics, []);
      assert.deepEqual(JSON.parse(JSON.stringify(reopened.projections.snapshot())), JSON.parse(JSON.stringify(live)));
      const session = new AgentSession({ sessionId: "s", turnRunner: {} as never,
        projections: reopened.projections, eventRecorder: new AgentSessionEventRecorder(reopened.transcript) });
      assert.equal(session.snapshot().usage.nativeCost, 0.75);
      assert.equal(session.snapshot().usage.nativeCost, mergeSessionUsage({ nativeCost: 0.25 }, { nativeCost: 0.5 }).nativeCost);
      assert.equal(reopened.projections.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage)?.latestTurnUsage?.nativeCost, 0.5);
    } finally {
      await reopened.dispose();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
