import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

for (const held of ['start', 'clear'] as const) {
  test(`W5 AO native held ${held} snapshot overwrites a completed independent state mutation`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-state-overlap-'));
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
    const now = new Date('2026-10-25T03:00:00Z');
    const starter = new DiscoveryStateStore(paths), cleaner = new DiscoveryStateStore(paths);
    await starter.write({ ...defaultDiscoveryState(now), todayRunCount: 4, consecutiveFailures: 2,
      lastRunId: 'previous-run', activeWorkCycleId: 'original-cycle' });
    const entered = deferred(), release = deferred(), selected = held === 'start' ? starter : cleaner;
    const read = selected.read.bind(selected);
    selected.read = async at => {
      const original = await read(at);
      assert.equal(original.todayRunCount, 4); assert.equal(original.activeWorkCycleId, 'original-cycle');
      assert.equal(original.lastRunId, 'previous-run');
      entered.resolve(); await release.promise; return original;
    };
    const pending = held === 'start' ? starter.markFireStarted('admitted-run', now) : cleaner.clearActiveWorkCycleId(now);
    const observed = Promise.allSettled([pending]);
    try {
      await entered.promise;
      if (held === 'start') {
        const acknowledged = await cleaner.clearActiveWorkCycleId(now);
        assert.equal(acknowledged.activeWorkCycleId, undefined); assert.equal(acknowledged.todayRunCount, 4);
        assert.equal((await new DiscoveryStateStore(paths).read(now)).activeWorkCycleId, undefined);
      } else {
        const acknowledged = await starter.markFireStarted('admitted-run', now);
        assert.equal(acknowledged.todayRunCount, 5); assert.equal(acknowledged.lastRunId, 'admitted-run');
        assert.equal(acknowledged.lastFireStartedAt, now.toISOString());
        assert.equal((await new DiscoveryStateStore(paths).read(now)).todayRunCount, 5);
      }
      release.resolve(); await pending;
      const cold = await new DiscoveryStateStore(paths).read(now);
      assert.equal(cold.consecutiveFailures, 2); assert.equal(cold.todayKey, '2026-10-25');
      assert.equal(cold.activeWorkCycleId, held === 'start' ? 'original-cycle' : undefined);
      assert.equal(cold.todayRunCount, held === 'start' ? 5 : 4);
      assert.equal(cold.lastRunId, held === 'start' ? 'admitted-run' : 'previous-run');
      assert.equal(cold.lastFireStartedAt, held === 'start' ? now.toISOString() : undefined);
      const persisted = JSON.parse(await readFile(paths.stateFile, 'utf8'));
      assert.equal(persisted.todayRunCount, cold.todayRunCount); assert.equal(persisted.lastRunId, cold.lastRunId);
      assert.equal(persisted.activeWorkCycleId, cold.activeWorkCycleId);
      t.diagnostic(JSON.stringify({ held, acknowledgedOverwritten: held === 'start' ? 'active-cycle-clear' : 'run-start-budget',
        finalCount: cold.todayRunCount, finalRunId: cold.lastRunId, finalActiveCycle: cold.activeWorkCycleId ?? null }));
    } finally { release.resolve(); await observed; selected.read = read; }
  });
}
