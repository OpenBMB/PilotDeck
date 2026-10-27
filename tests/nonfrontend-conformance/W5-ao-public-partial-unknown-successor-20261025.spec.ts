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
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test('W5 explicit new AO preparation preserves original workspace unknown history and residual while using a clean native target', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT); assert.equal(process.platform, 'darwin');
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'partial-unknown-successor-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const source = join(projectKey, 'original.txt'); await writeFile(source, 'Original public source\n');
  await writeFile(join(projectKey, 'removed-before-retry.txt'), 'Residual partial source\n');
  const original = { bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs };
  const native = createNativeAlwaysOnProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-25T03:00:00Z');
  const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', '# Original public plan\nSteps');
  await storage.planStore.upsert({ id: 'original-plan', title: 'Original public plan', createdAt: now.toISOString(), status: 'ready',
    summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
  const config = parseAlwaysOnConfig({ projects: { [projectKey]: { enabled: true } } }, [])!;
  const managers: ReturnType<typeof createAlwaysOnManager>[] = [], requests: string[] = [], closes: string[] = [];
  const failedTarget = join(storage.paths.snapshotsDir, 'unknown-parent');
  const freshTarget = join(storage.paths.snapshotsDir, 'fresh-parent');
  const entered = gate(), release = gate(), nativeCp = fs.promises.cp, nativeSpawn = childProcess.spawn;
  const refusal = Object.assign(new Error('original partial workspace iterator disconnected'), { code: 'EIO' });
  let fastCopies = 0, partialCopies = 0, storageCreates = 0;
  childProcess.spawn = ((...args: Parameters<typeof childProcess.spawn>) => {
    if (args[0] === 'cp') {
      fastCopies++;
      const child = Object.assign(new EventEmitter(), { stdout: null, stderr: null });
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
  const make = (generation: 'unknown' | 'fresh') => {
    let ids = 0;
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now,
      uuid: () => ++ids === 1 ? generation + '-parent' : 'fresh-cycle',
      logger: { info() {}, warn() {} }, alwaysOnStorageProvider: { create(input) {
        storageCreates++; return native.create(input);
      } } });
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
          await tool.execute({ content: '# Fresh explicit report\n\n## Notes\nClean new destination.' }, { sessionId: input.sessionKey } as never);
        }
      }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    return manager;
  };
  const first = make('unknown');
  const running = first.rerunPlan({ projectKey, planId: 'original-plan' });
  const observed = Promise.allSettled([running]);
  let stopping: Promise<void> | undefined;
  try {
    await entered.promise;
    assert.deepEqual(requests, ['unknown-parent.workspace']); assert.equal(closes.length, 0);
    assert.equal((await new WorkCycleStore(storage.paths).readIndex()).cycles.length, 0);
    let stopped = false; stopping = first.stop().then(() => { stopped = true; });
    await new Promise(done => setImmediate(done)); assert.equal(stopped, false);
    assert.equal((await first.rerunPlan({ projectKey, planId: 'original-plan' })).error?.code, 'not_ready');
    release.resolve();
    const unknown = await running; await stopping;
    assert.equal(unknown.runId, 'unknown-parent'); assert.equal(unknown.error?.code, 'result_unknown');
    assert.equal(unknown.error?.message, refusal.message); assert.equal(closes.length, 1);
    assert.equal(first.getSessionOverrides().get(closes[0]!), undefined);
    assert.equal((await storage.planStore.getRecord('original-plan'))?.status, 'ready');
    assert.equal((await new WorkCycleStore(storage.paths).readIndex()).cycles.length, 0);
    const originalState = await native.create({ pilotHome: home, projectKey }).stateStore.read(now);
    assert.equal(originalState.lastRunId, 'unknown-parent'); assert.equal(originalState.lastFireOutcome, 'result_unknown');
    assert.equal(originalState.activeWorkCycleId, undefined);
    const historyBytes = await readFile(storage.paths.runHistoryFile);
    const history = historyBytes.toString().trimEnd().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].outcome, 'result_unknown');
    assert.equal(history[0].runId, 'unknown-parent'); assert.equal(history[0].error.code, 'result_unknown');
    assert.equal(history[0].error.message, refusal.message);
    const eventsBytes = await readFile(storage.paths.eventsFile);
    const originalEvents = eventsBytes.toString().trimEnd().split('\n').map(line => JSON.parse(line));
    assert.ok(originalEvents.some(event => event.runId === 'unknown-parent' && event.phase === 'run_failed'
      && event.outcome === 'result_unknown' && event.error.code === 'result_unknown'));
    assert.deepEqual(await readdir(failedTarget), ['removed-before-retry.txt']);
    const residualFile = join(failedTarget, 'removed-before-retry.txt');
    const residual = { bytes: await readFile(residualFile), mtime: (await stat(residualFile, { bigint: true })).mtimeNs };
    assert.equal(existsSync(join(storage.paths.reportsDir, 'unknown-parent.md')), false);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);

    // An explicit new command is observed only after reading the original unknown records.
    await rm(join(projectKey, 'removed-before-retry.txt'));
    await writeFile(join(projectKey, 'added-before-retry.txt'), 'Fresh source\n');
    fs.promises.cp = nativeCp; syncBuiltinESMExports();
    const fresh = make('fresh');
    const result = await fresh.rerunPlan({ projectKey, planId: 'original-plan' }); await fresh.stop();
    assert.equal(storageCreates, 2); assert.equal(result.error, undefined); assert.equal(result.runId, 'fresh-parent');
    assert.deepEqual(requests, ['unknown-parent.workspace', 'fresh-parent.workspace', 'fresh-parent.execute', 'fresh-parent.report']);
    assert.equal(closes.length, 4); assert.equal(new Set(closes).size, 4);
    for (const manager of managers) for (const key of closes) assert.equal(manager.getSessionOverrides().get(key), undefined);
    assert.deepEqual(await readdir(freshTarget), ['added-before-retry.txt', 'original.txt']);
    assert.deepEqual({ bytes: await readFile(residualFile), mtime: (await stat(residualFile, { bigint: true })).mtimeNs }, residual);
    const finalHistoryBytes = await readFile(storage.paths.runHistoryFile);
    assert.ok(finalHistoryBytes.subarray(0, historyBytes.length).equals(historyBytes));
    const finalHistory = finalHistoryBytes.toString().trimEnd().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(finalHistory.map(row => [row.runId, row.outcome]), [['unknown-parent', 'result_unknown'], ['fresh-parent', 'executed']]);
    assert.deepEqual(finalHistory[0], history[0]);
    const finalEventsBytes = await readFile(storage.paths.eventsFile);
    assert.ok(finalEventsBytes.subarray(0, eventsBytes.length).equals(eventsBytes));
    const finalEvents = finalEventsBytes.toString().trimEnd().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(finalEvents.filter(event => event.runId === 'unknown-parent'), originalEvents);
    const cold = native.create({ pilotHome: home, projectKey });
    const plan = await cold.planStore.getRecord('original-plan');
    assert.equal(plan?.status, 'completed'); assert.equal(plan?.workCycleId, 'fresh-cycle');
    assert.equal(plan?.reportFilePath, 'reports/fresh-parent.md');
    assert.equal((await cold.cycleStore.getRecord('fresh-cycle'))?.workspace.cwd, freshTarget);
    const finalState = await cold.stateStore.read(now);
    assert.equal(finalState.activeWorkCycleId, 'fresh-cycle'); assert.equal(finalState.lastRunId, 'fresh-parent');
    assert.equal(finalState.lastFireOutcome, 'executed');
    assert.match(await readFile(join(storage.paths.reportsDir, 'fresh-parent.md'), 'utf8'), /Clean new destination/);
    assert.deepEqual({ bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs }, original);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(fastCopies, 2); assert.equal(partialCopies, 1);
    t.diagnostic(JSON.stringify({ originalUnknownPreserved: true, originalResidualPreserved: true, latestStateAdvancedOnly: true,
      explicitNewRun: result.runId, freshCycle: 'fresh-cycle', cleanTarget: freshTarget, submits: requests, closes: closes.length,
      storageCreates, coldScope: 'new-manager-and-native-stores-same-process', automaticRecovery: false, originalEffectReconciled: false }));
  } finally {
    release.resolve(); await observed; await stopping;
    fs.promises.cp = nativeCp; childProcess.spawn = nativeSpawn; syncBuiltinESMExports();
    for (const manager of managers) await manager.stop();
  }
});
