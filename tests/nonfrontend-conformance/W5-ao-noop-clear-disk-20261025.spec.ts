import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';

test('W5 native AO no-op clear retains missing file and exact old-day bytes while returning normalized state', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-noop-clear-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const now = new Date('2026-10-25T00:00:00Z');
  const first = new DiscoveryStateStore(paths), second = new DiscoveryStateStore(paths);
  let writes = 0;
  for (const store of [first, second]) {
    const write = store.write.bind(store);
    store.write = async state => { writes++; await write(state); };
  }
  for (const operation of [first.clearDormant(now), second.clearActiveWorkCycleId(now)]) {
    const result = await operation;
    assert.equal(result.todayKey, '2026-10-25'); assert.equal(result.todayRunCount, 0);
    assert.equal(result.activeWorkCycleId, undefined); assert.equal(result.dormant, undefined);
  }
  assert.equal(writes, 0); await assert.rejects(stat(paths.stateFile), { code: 'ENOENT' });
  await mkdir(paths.projectDir, { recursive: true });
  const bytes = JSON.stringify({ schemaVersion: 1, todayKey: '2026-10-24', todayRunCount: 3, consecutiveFailures: 2,
    lastRunId: 'original', futureField: { preserve: true } }, null, 4) + '\n';
  await writeFile(paths.stateFile, bytes);
  const before = (await stat(paths.stateFile)).mtimeMs;
  for (const operation of [first.clearDormant(now), second.clearActiveWorkCycleId(now)]) {
    const result = await operation;
    assert.equal(result.todayKey, '2026-10-25'); assert.equal(result.todayRunCount, 0);
    assert.equal(result.consecutiveFailures, 2); assert.equal(result.lastRunId, 'original');
    assert.equal(result.activeWorkCycleId, undefined); assert.equal(result.dormant, undefined);
    assert.equal(await readFile(paths.stateFile, 'utf8'), bytes); assert.equal((await stat(paths.stateFile)).mtimeMs, before);
  }
  assert.equal(writes, 0);
  const cold = await new DiscoveryStateStore(paths).read(new Date('2026-10-24T12:00:00Z'));
  assert.equal(cold.todayKey, '2026-10-24'); assert.equal(cold.todayRunCount, 3);
  assert.equal(await readFile(paths.stateFile, 'utf8'), bytes); assert.equal((await stat(paths.stateFile)).mtimeMs, before);
  t.diagnostic(JSON.stringify({ missingFileCreated: false, noOpCalls: 4, writes, oldDayBytesAndMtimeUnchanged: true,
    returnedTodayCount: 0, originalColdCount: cold.todayRunCount, futureFieldBytesPreserved: true }));
});
