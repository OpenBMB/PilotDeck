import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2110 public Always-On native snapshot copy obstruction retains exact source target and cold failure without execution', async () => {
  const home = await mkdtemp(join(root, 'ao-copy-obstruction-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const source = join(projectKey, 'original.txt'); await writeFile(source, 'original source\n');
  const sourceMtime = (await stat(source)).mtimeMs;
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original obstruction plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Obstruction', status: 'ready', createdAt: now.toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'obstruction', sourceRunId: 'original', planFilePath });
  await mkdir(storage.paths.snapshotsDir, { recursive: true });
  const target = join(storage.paths.snapshotsDir, 'obstructed-parent'); await writeFile(target, 'original target obstruction\n');
  const targetMtime = (await stat(target)).mtimeMs;
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides(), registry = new WorkspaceProviderRegistry();
  const native = new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 });
  let refusal: Error | undefined;
  const prepare = native.prepare.bind(native);
  native.prepare = async input => { try { return await prepare(input); } catch (error) { assert.ok(error instanceof Error); refusal = error; throw error; } };
  registry.add(native);
  const submits: string[] = [], closes: string[] = []; let ids = 0;
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => ++ids === 1 ? 'obstructed-parent' : 'unused-cycle', workspaceRegistry: registry,
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!); assert.equal(input.runId, 'obstructed-parent.workspace');
    assert.equal(contexts.get(input.sessionKey)?.kind, 'workspace');
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No admitted execution'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    const result = await runtime.rerunPlan({ projectKey, planId: 'plan' });
    assert.ok(refusal); assert.equal(result.runId, 'obstructed-parent');
    assert.equal(result.error?.code, 'workspace_prepare_failed'); assert.equal(result.error.message, refusal.message);
    assert.match(refusal.message, /directory|EISDIR|ENOTDIR/i);
  } finally { await runtime.stop(); }
  assert.deepEqual(submits, ['obstructed-parent.workspace']); assert.equal(closes.length, 1);
  assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  assert.deepEqual(await readdir(storage.paths.snapshotsDir), ['obstructed-parent']);
  assert.equal(await readFile(target, 'utf8'), 'original target obstruction\n'); assert.equal((await stat(target)).mtimeMs, targetMtime);
  assert.equal(await readFile(source, 'utf8'), 'original source\n'); assert.equal((await stat(source)).mtimeMs, sourceMtime);
  assert.equal(existsSync(storage.paths.cycleIndexFile), false); assert.deepEqual((await new WorkCycleStore(storage.paths).readIndex()).cycles, []);
  const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
  assert.equal(plan?.status, 'ready'); assert.equal(plan?.workCycleId, undefined);
  assert.equal(await readFile(planFilePath, 'utf8'), '# Original obstruction plan');
  const state = await new DiscoveryStateStore(storage.paths).read(now);
  assert.equal(state.lastFireOutcome, 'failed'); assert.equal(state.activeWorkCycleId, undefined);
  const history = JSON.parse((await readFile(storage.paths.runHistoryFile, 'utf8')).trim());
  assert.equal(history.runId, 'obstructed-parent'); assert.equal(history.outcome, 'failed');
  assert.equal(history.error.code, 'workspace_prepare_failed'); assert.equal(history.error.message, refusal!.message);
});

test('W5 2110 native snapshot publish keep and repeated remove preserve original project and sibling workspace', async () => {
  const home = await mkdtemp(join(root, 'snapshot-controls-')), projectRoot = join(home, 'project'), baseDir = join(home, 'snapshots');
  await mkdir(projectRoot); const source = join(projectRoot, 'original.txt'); await writeFile(source, 'original project\n');
  const sourceMtime = (await stat(source)).mtimeMs;
  const provider = new SnapshotCopyProvider({ baseDir, maxBytes: 1024 * 1024 });
  assert.equal(await provider.isApplicable(source), false); assert.equal(await provider.isApplicable(join(home, 'missing')), false);
  assert.equal(await provider.isApplicable(projectRoot), true);
  const handle = await provider.prepare({ projectRoot, runId: 'controlled', planTitle: 'Controls' });
  const sibling = await provider.prepare({ projectRoot, runId: 'sibling', planTitle: 'Sibling' });
  await writeFile(join(handle.cwd, 'result.txt'), 'isolated output\n');
  assert.deepEqual(await provider.publish(handle), { diff: `snapshot at ${handle.cwd}` });
  await provider.dispose(handle, { keep: true });
  assert.equal(await readFile(join(handle.cwd, 'result.txt'), 'utf8'), 'isolated output\n');
  await provider.dispose(handle, { keep: false }); await provider.dispose(handle, { keep: false });
  assert.equal(existsSync(handle.cwd), false); assert.deepEqual(await readdir(baseDir), ['sibling']);
  assert.equal(await readFile(join(sibling.cwd, 'original.txt'), 'utf8'), 'original project\n');
  assert.equal(await readFile(source, 'utf8'), 'original project\n'); assert.equal((await stat(source)).mtimeMs, sourceMtime);
  assert.deepEqual(await readdir(projectRoot), ['original.txt']);
});
