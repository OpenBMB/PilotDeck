import assert from "node:assert/strict";
import { AgentSession } from "../../../../src/agent/session/AgentSession.ts";
import { InMemorySessionEventStore } from "../../../../src/session/events/InMemorySessionEventStore.ts";
import {
  AGENT_TRANSCRIPT_PROJECTION_NAMES,
  WEB_HISTORY_PROJECTION_NAMES,
  createDefaultSessionProjectionRegistry,
  projectAgentTranscriptEntries,
  SessionProjectionDriver,
} from "../../../../src/session/projection/index.ts";

const summaryName = AGENT_TRANSCRIPT_PROJECTION_NAMES.turnSummary;
const webName = WEB_HISTORY_PROJECTION_NAMES.tokenUsage;
const usages = [
  { inputTokens: 3, outputTokens: 2, totalTokens: 5, nativeCost: 0.5 },
  { inputTokens: 7, outputTokens: 4, totalTokens: 11, nativeCost: 0.25 },
];
const expectedTokens = { inputTokens: 10, outputTokens: 6, totalTokens: 16 };
const json = (value) => JSON.parse(JSON.stringify(value));
const drivers = [];
const makeDriver = (options) => {
  const driver = new SessionProjectionDriver({
    registry: createDefaultSessionProjectionRegistry(),
    ...options,
  });
  drivers.push(driver);
  return driver;
};
const read = (driver) => {
  const { values } = driver.snapshot([summaryName, webName]);
  return json({ summary: values[summaryName].usage, webLatest: values[webName].latestTurnUsage });
};

async function runSession(projected) {
  const runtime = new InMemorySessionEventStore();
  const driver = makeDriver({ runtime });
  let checkpointAfterFirst;
  let index = 0;
  // Only the runner is a fixture; AgentSession, event store and reducers are source implementations.
  const runner = {
    sessionEventRecorder: {},
    async *run(input) {
      const result = {
        type: "success",
        sessionId: input.sessionId,
        turnId: input.turnId,
        stopReason: "completed",
        usage: usages[index++],
        permissionDenials: [],
        turns: 1,
        startedAt: "2026-10-18T00:00:00.000Z",
        completedAt: "2026-10-18T00:00:00.001Z",
      };
      await runtime.append(input.sessionId, input.turnId, { type: "turn_result", result });
      input.hostLifecycle.settle({ result, messages: [] });
      yield { type: "turn_completed", sessionId: input.sessionId, turnId: input.turnId, result };
    },
  };
  const session = new AgentSession({
    sessionId: "audit-native-cost",
    turnRunner: runner,
    ...(projected ? { projections: driver } : {}),
  });
  const snapshots = [];
  for (let turn = 1; turn <= 2; turn += 1) {
    for await (const _event of session.submit({ type: "text", text: "audit" }, { turnId: `turn-${turn}` })) {}
    snapshots.push(json(session.snapshot().usage));
    if (turn === 1) checkpointAfterFirst = json(driver.checkpoint());
  }
  await session.dispose();
  return { runtime, driver, snapshots, checkpointAfterFirst };
}

try {
  const projected = await runSession(true);
  const fallback = await runSession(false);
  const entries = (await projected.runtime.read()).entries;
  const checkpoint = json(projected.driver.checkpoint());
  const cold = makeDriver({ entries });
  const restored = makeDriver({ entries, checkpoint });
  const restoredWithTail = makeDriver({ entries, checkpoint: projected.checkpointAfterFirst });
  const hydrated = makeDriver({});
  hydrated.hydrate(entries, checkpoint);
  const states = Object.fromEntries([
    ["live", projected.driver], ["cold", cold], ["checkpoint", restored],
    ["checkpointWithTail", restoredWithTail], ["hydrate", hydrated],
  ].map(([name, driver]) => [name, read(driver)]));
  for (const state of Object.values(states)) {
    assert.deepEqual(state.summary, expectedTokens);
    assert.deepEqual(state.webLatest, usages[1]);
  }
  assert.deepEqual(entries.map((entry) => entry.result.usage), usages);
  assert.deepEqual(projected.snapshots[1], expectedTokens);
  assert.deepEqual(fallback.snapshots[1], { ...expectedTokens, nativeCost: 0.75 });
  assert.deepEqual(json(projectAgentTranscriptEntries(entries).usage), expectedTokens);

  // A populated checkpoint is accepted by the codec, then loses cost on the next reducer call.
  const seededCheckpoint = json(projected.checkpointAfterFirst);
  seededCheckpoint[summaryName].state.usage.nativeCost = 0.5;
  const seeded = makeDriver({ entries: entries.slice(0, 1), checkpoint: seededCheckpoint });
  assert.equal(read(seeded).summary.nativeCost, 0.5);
  const seededWithTail = makeDriver({ entries, checkpoint: seededCheckpoint });
  assert.equal(read(seededWithTail).summary.nativeCost, undefined);

  console.log(JSON.stringify({
    scope: "deterministic source-TS; in-memory transcript; fixture runner; no provider or durable settlement",
    rawUsage: entries.map((entry) => entry.result.usage),
    projectedSessionSnapshots: projected.snapshots,
    fallbackSessionSnapshots: fallback.snapshots,
    states,
    checkpointUsage: checkpoint[summaryName].state.usage,
    seededCheckpointCostBeforeTail: read(seeded).summary.nativeCost,
    seededCheckpointCostAfterTail: read(seededWithTail).summary.nativeCost ?? null,
    issue: "A-USAGE-001 remains open; M13.c.2/X05 failed",
  }, null, 2));
} finally {
  for (const driver of drivers) driver.dispose();
}
