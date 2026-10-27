import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

test('W5 AO native absent and repeated pointer or dormancy clears preserve persisted bytes and mtime', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-noop-clear-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const now = new Date('2026-10-25T03:00:00Z');
  const first = new DiscoveryStateStore(paths), second = new DiscoveryStateStore(paths);
  const state = { ...defaultDiscoveryState(now), todayRunCount: 4, consecutiveFailures: 2,
    lastRunId: 'original-run', lastPlanId: 'original-plan' };
  await first.write(state);
  let writes = 0;
  for (const store of [first, second]) {
    const nativeWrite = store.write.bind(store);
    store.write = async value => { writes++; await nativeWrite(value); };
  }
  const capture = async () => ({ bytes: await readFile(paths.stateFile), mtime: (await stat(paths.stateFile, { bigint: true })).mtimeNs });
  const absent = await capture();
  const absentResults = await Promise.all([first.clearActiveWorkCycleId(now), second.clearDormant(now)]);
  for (const result of absentResults) {
    assert.equal(result.todayRunCount, 4); assert.equal(result.consecutiveFailures, 2);
    assert.equal(result.lastRunId, 'original-run'); assert.equal(result.lastPlanId, 'original-plan');
    assert.equal(result.activeWorkCycleId, undefined); assert.equal(result.dormant, undefined);
  }
  assert.equal(writes, 0); assert.deepEqual(await capture(), absent);
  await first.setActiveWorkCycleId('original-cycle', now);
  await second.setDormant(now);
  assert.equal(writes, 2);
  const cleared = await Promise.all([second.clearActiveWorkCycleId(now), first.clearDormant(now)]);
  assert.equal(cleared[0].activeWorkCycleId, undefined); assert.equal(cleared[1].dormant, undefined);
  assert.equal(writes, 4);
  const afterClear = await capture();
  await Promise.all([first.clearActiveWorkCycleId(now), second.clearDormant(now),
    second.clearActiveWorkCycleId(now), first.clearDormant(now)]);
  assert.equal(writes, 4); assert.deepEqual(await capture(), afterClear);
  const cold = await new DiscoveryStateStore(paths).read(now);
  assert.equal(cold.activeWorkCycleId, undefined); assert.equal(cold.dormant, undefined);
  assert.equal(cold.todayRunCount, 4); assert.equal(cold.consecutiveFailures, 2);
  assert.equal(cold.lastRunId, 'original-run'); assert.equal(cold.lastPlanId, 'original-plan');
  assert.deepEqual(await capture(), afterClear);
  t.diagnostic(JSON.stringify({ initialNoopWrites: 0, setWrites: 2, effectiveClearWrites: 2,
    repeatedNoopWrites: 0, coldReadWrites: 0, exactBytesAndMtimeRetained: true, stores: 2 }));
});
