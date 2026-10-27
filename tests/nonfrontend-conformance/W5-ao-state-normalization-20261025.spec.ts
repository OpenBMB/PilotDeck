import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import type { AlwaysOnDiscoveryOutcome, AlwaysOnDiscoveryState } from '../../src/always-on/protocol/types.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-state-normalization-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  return { paths, store: new DiscoveryStateStore(paths) };
}

test('W5 AO native state read normalizes next-day budget without rewrite then admitted start persists declared fields only', async () => {
  const { paths, store } = await fixture();
  const beforeDay = new Date('2026-10-24T23:59:59.999Z'), nextDay = new Date('2026-10-25T00:00:00Z');
  const seeded = { ...defaultDiscoveryState(beforeDay), todayRunCount: 9, consecutiveFailures: 3,
    lastRunId: 'original-run', lastPlanId: 'original-plan', lastFireOutcome: 'executed' as const,
    activeWorkCycleId: 'original-cycle', retainedExtension: { original: true } };
  await store.write(seeded);
  const before = { bytes: await readFile(paths.stateFile), mtime: (await stat(paths.stateFile)).mtimeMs };
  const normalized = await new DiscoveryStateStore(paths).read(nextDay);
  assert.equal(normalized.todayKey, '2026-10-25'); assert.equal(normalized.todayRunCount, 0);
  assert.equal(normalized.consecutiveFailures, 3); assert.equal(normalized.lastRunId, 'original-run');
  assert.equal(normalized.lastPlanId, 'original-plan'); assert.equal(normalized.lastFireOutcome, 'executed');
  assert.equal(normalized.activeWorkCycleId, 'original-cycle'); assert.equal('retainedExtension' in normalized, false);
  assert.deepEqual({ bytes: await readFile(paths.stateFile), mtime: (await stat(paths.stateFile)).mtimeMs }, before);
  const started = await store.markFireStarted('admitted-run', nextDay);
  assert.equal(started.todayRunCount, 1); assert.equal(started.todayKey, '2026-10-25');
  assert.equal(started.lastRunId, 'admitted-run'); assert.equal(started.lastFireStartedAt, nextDay.toISOString());
  assert.equal(started.lastPlanId, 'original-plan'); assert.equal(started.activeWorkCycleId, 'original-cycle');
  assert.equal(started.consecutiveFailures, 3); assert.equal(started.lastFireOutcome, 'executed');
  const persisted = JSON.parse(await readFile(paths.stateFile, 'utf8'));
  assert.equal('retainedExtension' in persisted, false); assert.equal(persisted.todayRunCount, 1);
  assert.equal(persisted.lastRunId, 'admitted-run');
  assert.deepEqual(await new DiscoveryStateStore(paths).read(nextDay), started);
});

test('W5 AO native terminal outcome table increments failed count and resets every other supported outcome with exact cold identity', async () => {
  const { paths, store } = await fixture(), now = new Date('2026-10-25T02:00:00Z');
  const supported: AlwaysOnDiscoveryOutcome[] = ['executed', 'no_plan', 'failed', 'result_unknown', 'aborted'];
  for (const outcome of supported) {
    const seed: AlwaysOnDiscoveryState = { ...defaultDiscoveryState(now), todayRunCount: 4, consecutiveFailures: 3,
      lastRunId: 'previous-run', lastPlanId: 'previous-plan', activeWorkCycleId: 'original-cycle',
      lastFireStartedAt: '2026-10-25T01:59:00.000Z' };
    await store.write(seed);
    const next = await store.markFireCompleted({ outcome, runId: 'terminal-' + outcome,
      ...(outcome === 'executed' ? { planId: 'terminal-plan' } : {}), now });
    assert.equal(next.lastFireOutcome, outcome); assert.equal(next.lastRunId, 'terminal-' + outcome);
    assert.equal(next.lastPlanId, outcome === 'executed' ? 'terminal-plan' : undefined);
    assert.equal(next.lastFireCompletedAt, now.toISOString()); assert.equal(next.lastFireStartedAt, seed.lastFireStartedAt);
    assert.equal(next.consecutiveFailures, outcome === 'failed' ? 4 : 0);
    assert.equal(next.todayRunCount, 4); assert.equal(next.activeWorkCycleId, 'original-cycle');
    assert.deepEqual(await new DiscoveryStateStore(paths).read(now), next);
    const persisted = JSON.parse(await readFile(paths.stateFile, 'utf8'));
    assert.equal(persisted.lastFireOutcome, outcome); assert.equal(persisted.lastRunId, 'terminal-' + outcome);
    assert.equal(Object.hasOwn(persisted, 'lastPlanId'), outcome === 'executed');
  }
});
