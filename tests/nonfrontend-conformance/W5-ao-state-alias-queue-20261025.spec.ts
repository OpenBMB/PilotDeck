import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }

test('W5 AO native symlink-home state aliases enter separate lexical queues and overwrite one acknowledged start', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-state-alias-'));
  const home = join(root, 'home'), alias = join(root, 'alias'), projectKey = join(root, 'project');
  await mkdir(home); await mkdir(projectKey); await symlink(home, alias, 'dir');
  const originalPaths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const aliasPaths = resolveAlwaysOnPaths({ pilotHome: alias, projectKey });
  assert.equal(originalPaths.projectId, aliasPaths.projectId);
  assert.notEqual(originalPaths.stateFile, aliasPaths.stateFile);
  const now = new Date('2026-10-25T03:00:00Z');
  const original = new DiscoveryStateStore(originalPaths), throughAlias = new DiscoveryStateStore(aliasPaths);
  await original.write({ ...defaultDiscoveryState(now), todayRunCount: 4, lastRunId: 'seed', activeWorkCycleId: 'cycle' });
  assert.equal(await realpath(originalPaths.stateFile), await realpath(aliasPaths.stateFile));
  const entered = gate(), release = gate(), nativeRead = original.read.bind(original);
  const order: string[] = [];
  original.read = async at => {
    const state = await nativeRead(at); assert.equal(state.todayRunCount, 4);
    order.push('original-read'); entered.resolve(); await release.promise; return state;
  };
  const pending = original.markFireStarted('original-start', now), observed = Promise.allSettled([pending]);
  try {
    await entered.promise;
    const acknowledged = await throughAlias.markFireStarted('alias-start', now);
    order.push('alias-commit');
    assert.equal(acknowledged.todayRunCount, 5); assert.equal(acknowledged.lastRunId, 'alias-start');
    const beforeRelease = JSON.parse(await readFile(originalPaths.stateFile, 'utf8'));
    assert.equal(beforeRelease.todayRunCount, 5); assert.equal(beforeRelease.lastRunId, 'alias-start');
    release.resolve();
    const overwritten = await pending; order.push('original-commit');
    assert.equal(overwritten.todayRunCount, 5); assert.equal(overwritten.lastRunId, 'original-start');
    const cold = await new DiscoveryStateStore(aliasPaths).read(now);
    assert.equal(cold.todayRunCount, 5); assert.equal(cold.lastRunId, 'original-start');
    assert.equal(cold.activeWorkCycleId, 'cycle');
    assert.equal(await readFile(aliasPaths.stateFile, 'utf8'), await readFile(originalPaths.stateFile, 'utf8'));
    original.read = nativeRead;
    const successor = await throughAlias.markFireStarted('alias-successor', now);
    assert.equal(successor.todayRunCount, 6); assert.equal(successor.lastRunId, 'alias-successor');
    assert.equal((await original.read(now)).todayRunCount, 6);
    assert.deepEqual(order, ['original-read', 'alias-commit', 'original-commit']);
    t.diagnostic(JSON.stringify({ samePhysicalStateFile: true, distinctLexicalQueues: true,
      initialCount: 4, acknowledgedStartsBeforeSuccessor: 2, coldCountBeforeSuccessor: cold.todayRunCount,
      acknowledgedAliasRunOverwritten: true, successorCount: successor.todayRunCount, order,
      schedulerOrGatewayEffects: 0 }));
  } finally { release.resolve(); await observed; original.read = nativeRead; }
});
