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
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2080 public Always-On native snapshot fallback survives provider probe refusal and commits exact isolated workspace identity', async () => {
  const home = await mkdtemp(join(root, 'ao-workspace-fallback-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const originalFile = join(projectKey, 'original.txt'); await writeFile(originalFile, 'original project\n');
  const originalMtime = (await stat(originalFile)).mtimeMs;
  for (const name of ['.git', 'node_modules', 'dist', '.pilotdeck', '.pilotdeck-always-on']) {
    await mkdir(join(projectKey, name)); await writeFile(join(projectKey, name, 'ignored.txt'), 'ignored fixture\n');
  }
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original fallback plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Fallback', status: 'ready', createdAt: now.toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'fallback', sourceRunId: 'original', planFilePath });
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides(), registry = new WorkspaceProviderRegistry();
  const native = new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 });
  registry.add(native); let probes = 0;
  registry.add({ id: 'git-worktree', priority: 1, async isApplicable(input) { assert.equal(input, projectKey); probes++; throw new Error('original applicability refusal'); },
    async prepare() { assert.fail('Refused provider must not prepare'); }, async publish() { assert.fail('No publish'); }, async dispose() { assert.fail('No acquired handle'); } });
  const submits: string[] = [], closes: string[] = []; let ids = 0, workspace = '';
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => ++ids === 1 ? 'fallback-parent' : 'fallback-cycle', workspaceRegistry: registry,
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!);
    if (input.runId === 'fallback-parent.workspace') assert.equal(contexts.get(input.sessionKey)?.kind, 'workspace');
    else {
      workspace = overrides.get(input.sessionKey)!.cwd!; assert.equal(workspace, join(storage.paths.snapshotsDir, 'fallback-parent'));
      assert.deepEqual((await readdir(workspace)).sort(), input.runId === 'fallback-parent.execute' ? ['original.txt'] : ['original.txt', 'result.txt']);
      assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original project\n');
      if (input.runId === 'fallback-parent.execute') await writeFile(join(workspace, 'result.txt'), 'isolated result\n');
      else assert.equal(input.runId, 'fallback-parent.report');
    }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try { assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error, undefined); } finally { await runtime.stop(); }
  assert.equal(probes, 1); assert.deepEqual(submits, ['fallback-parent.workspace', 'fallback-parent.execute', 'fallback-parent.report']);
  assert.equal(closes.length, 3); assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  assert.equal(await readFile(originalFile, 'utf8'), 'original project\n'); assert.equal((await stat(originalFile)).mtimeMs, originalMtime);
  assert.equal(existsSync(join(projectKey, 'result.txt')), false); assert.equal(await readFile(join(workspace, 'result.txt'), 'utf8'), 'isolated result\n');
  const cycle = await new WorkCycleStore(storage.paths).getRecord('fallback-cycle'); assert.ok(cycle);
  assert.equal(cycle.workspace.cwd, workspace); assert.equal(cycle.createdByRunId, 'fallback-parent'); assert.deepEqual(cycle.planIds, ['plan']);
  assert.equal(cycle.workspace.strategy, 'snapshot-copy'); assert.ok(['clonefile', 'fs.cp'].includes(String(cycle.workspace.metadata.copyStrategy)));
  assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).activeWorkCycleId, cycle.id);
  const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan'); assert.equal(plan?.workCycleId, cycle.id); assert.equal(plan?.status, 'completed_no_report');
  const history = JSON.parse((await readFile(storage.paths.runHistoryFile, 'utf8')).trim());
  assert.equal(history.runId, 'fallback-parent'); assert.equal(history.workCycleId, cycle.id); assert.equal(history.workspace.handle, workspace);
});
