import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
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

test('W5 2070 public Always-On native snapshot budget refusal prevents copy and execution while retaining cold failure history', async () => {
  const home = await mkdtemp(join(root, 'ao-workspace-budget-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const source = join(projectKey, 'original.txt'); await writeFile(source, 'original over-budget source\n');
  const sourceMtime = (await stat(source)).mtimeMs;
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original ready plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Budget', status: 'ready', createdAt: now.toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'budget', sourceRunId: 'original', planFilePath });
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides(), registry = new WorkspaceProviderRegistry();
  registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1 }));
  const submits: string[] = [], closes: string[] = []; let ids = 0;
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => ++ids === 1 ? 'budget-parent' : 'unused-cycle', workspaceRegistry: registry,
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!); assert.equal(input.runId, 'budget-parent.workspace');
    assert.equal(contexts.get(input.sessionKey)?.kind, 'workspace');
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No admitted execution'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    const result = await runtime.rerunPlan({ projectKey, planId: 'plan' });
    assert.equal(result.runId, 'budget-parent'); assert.equal(result.error?.code, 'workspace_prepare_failed');
    assert.match(result.error!.message, /exceeds maxBytes 1/);
  } finally { await runtime.stop(); }
  assert.deepEqual(submits, ['budget-parent.workspace']); assert.equal(closes.length, 1);
  assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  assert.equal(existsSync(storage.paths.snapshotsDir), false); assert.equal(existsSync(storage.paths.cycleIndexFile), false);
  assert.deepEqual((await new WorkCycleStore(storage.paths).readIndex()).cycles, []);
  const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
  assert.equal(plan?.status, 'ready'); assert.equal(plan?.workCycleId, undefined);
  const state = await new DiscoveryStateStore(storage.paths).read(now);
  assert.equal(state.lastFireOutcome, 'failed'); assert.equal(state.activeWorkCycleId, undefined);
  const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.equal(history.length, 1); assert.equal(history[0].runId, 'budget-parent'); assert.equal(history[0].outcome, 'failed');
  assert.equal(history[0].error.code, 'workspace_prepare_failed');
  assert.equal(await readFile(source, 'utf8'), 'original over-budget source\n'); assert.equal((await stat(source)).mtimeMs, sourceMtime);
  assert.equal(await readFile(planFilePath, 'utf8'), '# Original ready plan');
});
