import assert from 'node:assert/strict';
import childProcess, { type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs, { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }

test('W5 public AO rerun stop drains actual partial workspace failure and cold explicit rerun uses a fresh run destination', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT); assert.equal(process.platform, 'darwin');
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-public-partial-workspace-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const source = join(projectKey, 'original.txt'); await writeFile(source, 'Original public source\n');
  await writeFile(join(projectKey, 'removed-before-retry.txt'), 'Residual partial source\n');
  const original = { bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs };
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-25T03:00:00Z');
  const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', '# Original public plan\nSteps');
  await storage.planStore.upsert({ id: 'original-plan', title: 'Original public plan', createdAt: now.toISOString(), status: 'ready',
    summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
  const config = parseAlwaysOnConfig({ projects: { [projectKey]: { enabled: true } } }, [])!;
  const managers: ReturnType<typeof createAlwaysOnManager>[] = [], requests: string[] = [], closes: string[] = [];
  const failedTarget = join(storage.paths.snapshotsDir, 'failed-parent'), freshTarget = join(storage.paths.snapshotsDir, 'fresh-parent');
  const entered = gate(), release = gate(), nativeCp = fs.promises.cp, nativeSpawn = childProcess.spawn;
  const refusal = Object.assign(new Error('original public partial workspace EIO'), { code: 'EIO' });
  let fastCopies = 0, partialCopies = 0;
  childProcess.spawn = ((...args: Parameters<typeof childProcess.spawn>) => {
    if (args[0] === 'cp') {
      fastCopies++; const child = Object.assign(new EventEmitter(), { stdout: null, stderr: null });
      queueMicrotask(() => child.emit('close', 1)); return child as unknown as ChildProcess;
    }
    return nativeSpawn(...args);
  }) as typeof childProcess.spawn;
  fs.promises.cp = (async (...args: Parameters<typeof fs.promises.cp>) => {
    assert.equal(String(args[0]), projectKey); assert.equal(String(args[1]), failedTarget); partialCopies++;
    await mkdir(failedTarget, { recursive: true });
    await nativeCp(join(projectKey, 'removed-before-retry.txt'), join(failedTarget, 'removed-before-retry.txt'));
    entered.resolve(); await release.promise; throw refusal;
  }) as typeof fs.promises.cp;
  syncBuiltinESMExports();
  const make = (generation: 'failed' | 'fresh') => {
    let ids = 0;
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now,
      uuid: () => ++ids === 1 ? generation + '-parent' : 'fresh-cycle',
      logger: { info() {}, warn() {} }, alwaysOnStorageProvider: { create: () => storage } });
    managers.push(manager);
    manager.bindAgentGateway({ async *submitTurn(input) {
      requests.push(input.runId);
      const phase = input.runId.split('.').at(-1);
      if (phase === 'workspace') {
        const tool = manager.getTools().find(tool => tool.name === 'always_on_prepare_workspace'); assert.ok(tool);
        await tool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never);
      } else {
        assert.equal(generation, 'fresh'); assert.ok(phase === 'execute' || phase === 'report');
        assert.equal(manager.getSessionOverrides().get(input.sessionKey)?.cwd, freshTarget);
        assert.equal(existsSync(join(freshTarget, 'removed-before-retry.txt')), false);
        if (phase === 'report') {
          const tool = manager.getTools().find(tool => tool.name === 'always_on_report'); assert.ok(tool);
          await tool.execute({ content: '# Fresh public report\nClean new destination.' }, { sessionId: input.sessionKey } as never);
        }
      }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    return manager;
  };
  const first = make('failed'), running = first.rerunPlan({ projectKey, planId: 'original-plan' });
  const observed = Promise.allSettled([running]);
  let stopping: Promise<void> | undefined;
  try {
    await entered.promise;
    assert.deepEqual(requests, ['failed-parent.workspace']); assert.equal(closes.length, 0);
    assert.equal((await storage.cycleStore.readIndex()).cycles.length, 0);
    let stopped = false; stopping = first.stop().then(() => { stopped = true; });
    await new Promise(done => setImmediate(done)); assert.equal(stopped, false);
    assert.equal((await first.rerunPlan({ projectKey, planId: 'original-plan' })).error?.code, 'not_ready');
    release.resolve(); const failed = await running; await stopping;
    assert.equal(failed.runId, 'failed-parent'); assert.equal(failed.error?.code, 'workspace_prepare_failed');
    assert.equal(failed.error?.message, refusal.message); assert.equal(closes.length, 1);
    assert.equal(first.getSessionOverrides().get(closes[0]), undefined);
    assert.equal((await storage.planStore.getRecord('original-plan'))?.status, 'ready');
    assert.equal((await storage.cycleStore.readIndex()).cycles.length, 0);
    const state = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(state.lastRunId, 'failed-parent'); assert.equal(state.lastFireOutcome, 'failed'); assert.equal(state.activeWorkCycleId, undefined);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].outcome, 'failed'); assert.equal(history[0].error.message, refusal.message);
    assert.deepEqual(await readdir(failedTarget), ['removed-before-retry.txt']);
    const residual = { bytes: await readFile(join(failedTarget, 'removed-before-retry.txt')),
      mtime: (await stat(join(failedTarget, 'removed-before-retry.txt'), { bigint: true })).mtimeNs };
    await rm(join(projectKey, 'removed-before-retry.txt')); await writeFile(join(projectKey, 'added-before-retry.txt'), 'Fresh source\n');
    fs.promises.cp = nativeCp; syncBuiltinESMExports();
    const fresh = make('fresh');
    const result = await fresh.rerunPlan({ projectKey, planId: 'original-plan' }); await fresh.stop();
    assert.equal(result.error, undefined); assert.equal(result.runId, 'fresh-parent');
    assert.deepEqual(requests, ['failed-parent.workspace', 'fresh-parent.workspace', 'fresh-parent.execute', 'fresh-parent.report']);
    assert.equal(closes.length, 4); for (const key of closes) assert.equal(fresh.getSessionOverrides().get(key), undefined);
    assert.deepEqual(await readdir(freshTarget), ['added-before-retry.txt', 'original.txt']);
    assert.deepEqual({ bytes: await readFile(join(failedTarget, 'removed-before-retry.txt')),
      mtime: (await stat(join(failedTarget, 'removed-before-retry.txt'), { bigint: true })).mtimeNs }, residual);
    const finalHistory = (await readFile(storage.paths.runHistoryFile, 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(finalHistory.map(row => [row.runId, row.outcome]), [['failed-parent', 'failed'], ['fresh-parent', 'executed']]);
    assert.equal((await storage.planStore.getRecord('original-plan'))?.status, 'completed');
    assert.equal((await storage.cycleStore.getRecord('fresh-cycle'))?.workspace.cwd, freshTarget);
    assert.equal((await storage.stateStore.read(now)).activeWorkCycleId, 'fresh-cycle');
    assert.deepEqual({ bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs }, original);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(fastCopies, 2); assert.equal(partialCopies, 1);
    t.diagnostic(JSON.stringify({ stopWaitedPartialCopy: true, failedRun: failed.runId, failedOutcome: 'failed', failedCycleCount: 0,
      failedWorkspaceResidualRetained: true, explicitFreshRun: result.runId, freshTargetExcludesResidual: true,
      history: finalHistory.map(row => [row.runId, row.outcome]), submits: requests.length, closes: closes.length,
      controlledFastCopyRefusals: fastCopies, sourceOriginalPreserved: true, schedulerStarted: false, modelCalls: 0 }));
  } finally {
    release.resolve(); await observed; await stopping;
    fs.promises.cp = nativeCp; childProcess.spawn = nativeSpawn; syncBuiltinESMExports();
    for (const manager of managers) await manager.stop();
    await rm(failedTarget, { recursive: true, force: true }); await rm(freshTarget, { recursive: true, force: true });
  }
});
