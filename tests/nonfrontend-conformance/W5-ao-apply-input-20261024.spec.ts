import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { AlwaysOnControlPort } from '../../src/always-on/protocol/AlwaysOnControlPort.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 published standalone AO apply retains admitted project and cycle before deferred acquisition', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'standalone-input-'));
  const projects = [join(home, 'original'), join(home, 'later')];
  const native = createNativeAlwaysOnProjectStorageProvider();
  const stores = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
  for (const [index, storage] of stores.entries()) {
    await storage.cycleStore.create({ projectKey: projects[index], runId: 'seed', strategy: 'snapshot-copy',
      cwd: '', metadata: {} }, 'seed', `cycle-${index}`, new Date());
  }
  const before = await Promise.all(stores.map(storage => readFile(storage.paths.cycleIndexFile)));
  const acquisitions: string[] = [], reads: string[] = [];
  let control: AlwaysOnControlPort | undefined;
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: {}, alwaysOnStorageProvider: {
    create(input) {
      acquisitions.push(input.projectKey);
      const index = projects.indexOf(input.projectKey); assert.notEqual(index, -1);
      const storage = stores[index];
      const read = storage.cycleStore.getRecord.bind(storage.cycleStore);
      return { ...storage, cycleStore: { ...storage.cycleStore,
        getRecord(id: string) { reads.push(id); return read(id); } } as typeof storage.cycleStore };
    },
  } });
  bundle.attach({ updateSubsystems(update) { control = update.alwaysOnControl; }, agentGateway: {
    async *submitTurn() { assert.fail('Missing workspace must not dispatch'); },
    async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No session'); },
  } });
  try {
    await bundle.start(); assert.ok(control);
    const input = { projectKey: projects[0], projectName: 'Original', workCycleId: 'cycle-0' };
    const applying = control.applyCycle(input);
    input.projectKey = projects[1]; input.workCycleId = 'cycle-1'; input.projectName = 'Later';
    assert.equal((await applying).error?.code, 'missing_workspace');
    await bundle.stop();
    for (const [index, storage] of stores.entries()) assert.deepEqual(await readFile(storage.paths.cycleIndexFile), before[index]);
    t.diagnostic(JSON.stringify({ admitted: { projectKey: projects[0], workCycleId: 'cycle-0' }, acquisitions, reads, writes: 0 }));
    assert.deepEqual({ acquisitions, reads }, { acquisitions: [projects[0]], reads: ['cycle-0'] },
      'One admitted apply must retain project storage and cycle selection before its deferred execution');
  } finally { await bundle.stop(); }
});

test('W5 enabled AO apply retains original project root after held native cycle acquisition', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'runtime-apply-input-'));
  const projectKey = join(home, 'original'), later = join(home, 'later');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original');
  for (const dir of [projectKey, later, workspace]) await mkdir(dir, { recursive: true });
  for (const dir of [projectKey, later]) await writeFile(join(dir, 'file.txt'), 'before\n');
  await writeFile(join(workspace, 'file.txt'), 'after\n');
  await storage.cycleStore.create({ projectKey, runId: 'seed', strategy: 'snapshot-copy', cwd: workspace,
    metadata: {} }, 'seed', 'cycle', new Date());
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', status: 'ready', createdAt: new Date().toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
  await storage.cycleStore.addPlan('cycle', 'plan');
  const planBefore = await readFile(storage.paths.planIndexFile);
  const entered = gate(), release = gate();
  const originalRead = storage.cycleStore.getRecord.bind(storage.cycleStore);
  let first = true;
  storage.cycleStore.getRecord = async id => {
    const cycle = await originalRead(id);
    if (first) { first = false; entered.resolve(); await release.promise; }
    return cycle;
  };
  const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config: defaultAlwaysOnConfig(),
    uuid: () => 'parent', alwaysOnStorageProvider: { create: () => storage }, skipToolCreation: true,
    logger: { info() {}, warn() {} } });
  const observed: { sessionKey: string; cwd?: string; runId: string }[] = [];
  const closes: string[] = [];
  runtime.bindAgentGateway({ async *submitTurn(input) {
    observed.push({ sessionKey: input.sessionKey, runId: input.runId,
      cwd: runtime.getSessionOverrides().get(input.sessionKey)?.cwd });
    yield { type: 'error', code: 'result_unknown', recoverable: false, message: 'Controlled unknown; no business effect' };
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  const input = { projectKey, projectName: 'Original', workCycleId: 'cycle' };
  const applying = runtime.applyCycle(input);
  try {
    await entered.promise;
    input.projectKey = later; input.projectName = 'Later'; input.workCycleId = 'later-cycle';
    release.resolve();
    assert.equal((await applying).error?.code, 'result_unknown');
    await runtime.stop();
    const sessionKey = DiscoveryFire.deriveApplySessionKey(projectKey, 'parent');
    assert.deepEqual(closes, [sessionKey]); assert.equal(runtime.getSessionOverrides().get(sessionKey), undefined);
    assert.equal((await originalRead('cycle'))?.status, 'result_unknown');
    assert.deepEqual(await readFile(storage.paths.planIndexFile), planBefore);
    for (const dir of [projectKey, later]) assert.equal(await readFile(join(dir, 'file.txt'), 'utf8'), 'before\n');
    t.diagnostic(JSON.stringify({ admitted: { projectKey, workCycleId: 'cycle' }, observed, closes, sourceFilesUnchanged: true }));
    assert.deepEqual(observed, [{ sessionKey, runId: 'parent.apply', cwd: projectKey }],
      'Original cycle/session ownership must retain the admitted project cwd across acquisition');
  } finally { release.resolve(); await Promise.allSettled([applying]); await runtime.stop(); }
});

test('W5 native AO manager snapshots apply identity before held missing-cycle lookup', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'manager-apply-input-'));
  const projectKey = join(home, 'original'), later = join(home, 'later');
  const config = defaultAlwaysOnConfig(); config.projects = { [projectKey]: { enabled: true } };
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const entered = gate(), release = gate(), read = storage.cycleStore.getRecord.bind(storage.cycleStore);
  const reads: string[] = [];
  storage.cycleStore.getRecord = async id => { reads.push(id); entered.resolve(); await release.promise; return read(id); };
  const manager = createAlwaysOnManager({ pilotHome: home, config,
    alwaysOnStorageProvider: { create: () => storage } });
  manager.bindAgentGateway({ async *submitTurn() { assert.fail('No cycle'); },
    async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No session'); } });
  const input = { projectKey, projectName: 'Original', workCycleId: 'original-cycle' };
  const applying = manager.applyCycle(input);
  try {
    await entered.promise;
    input.projectKey = later; input.projectName = 'Later'; input.workCycleId = 'later-cycle';
    release.resolve();
    assert.deepEqual(await applying, { sessionKey: '', error: { code: 'cycle_not_found', message: 'Work cycle original-cycle not found' } });
    assert.deepEqual(reads, ['original-cycle']);
  } finally { release.resolve(); await Promise.allSettled([applying]); await manager.stop(); }
});
