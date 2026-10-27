import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryStateStore, defaultDiscoveryState } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2060 public Always-On rerun reuses legacy native workspace and cold owner retains original cycle identity', async () => {
  const home = await mkdtemp(join(root, 'ao-legacy-workspace-')), projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'legacy'); await mkdir(workspace, { recursive: true });
  const originalFile = join(workspace, 'original.txt'); await writeFile(originalFile, 'original legacy workspace\n');
  const originalMtime = (await stat(originalFile)).mtimeMs;
  await mkdir(dirname(storage.paths.stateFile), { recursive: true });
  await writeFile(storage.paths.stateFile, JSON.stringify({ ...defaultDiscoveryState(now), currentWorkspace: {
    runId: 'legacy-parent', cwd: workspace, strategy: 'snapshot-copy', metadata: { original: 'legacy' },
  } }));
  const planFilePath = await storage.planStore.writePlanMarkdown('legacy-plan', '# Original ready legacy plan');
  await storage.planStore.upsert({ id: 'legacy-plan', title: 'Legacy', status: 'ready', createdAt: now.toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'legacy', sourceRunId: 'legacy-parent', planFilePath });
  let originalCycleId = '';
  for (const parent of ['first-parent', 'cold-parent']) {
    const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
    const submits: string[] = [], closes: string[] = []; let ids = 0;
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
      now: () => now, uuid: () => ++ids === 1 ? parent : 'original-cycle', runContexts: contexts,
      sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn(input) {
      submits.push(input.runId!);
      const context = contexts.get(input.sessionKey); assert.equal(context?.runId, parent);
      if (input.runId!.endsWith('.workspace')) {
        assert.equal(parent, 'first-parent'); assert.equal(context?.kind, 'workspace');
      } else {
        assert.equal(overrides.get(input.sessionKey)?.cwd, workspace);
        const state = await new DiscoveryStateStore(storage.paths).read(now);
        const cycle = await new WorkCycleStore(storage.paths).getRecord(state.activeWorkCycleId!); assert.ok(cycle);
        if (!originalCycleId) originalCycleId = cycle.id;
        assert.equal(cycle.id, originalCycleId); assert.equal(cycle.createdByRunId, 'legacy-parent');
        assert.equal(cycle.workspace.cwd, workspace); assert.deepEqual(cycle.workspace.metadata, { original: 'legacy' });
        assert.deepEqual(cycle.planIds, ['legacy-plan']);
        if (input.runId!.endsWith('.execute')) assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('legacy-plan'))?.status, 'executing');
      }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      assert.equal((await runtime.rerunPlan({ projectKey, planId: 'legacy-plan' })).error, undefined);
    } finally { await runtime.stop(); }
    assert.deepEqual(submits, (parent === 'first-parent' ? ['workspace', 'execute', 'report'] : ['execute', 'report']).map(phase => parent + '.' + phase));
    assert.equal(closes.length, submits.length); assert.deepEqual(contexts.list(), []);
    assert.ok(closes.every(key => overrides.get(key) === undefined));
    const state = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(state.activeWorkCycleId, originalCycleId); assert.equal(state.currentWorkspace, undefined);
    const cycles = (await new WorkCycleStore(storage.paths).readIndex()).cycles;
    assert.equal(cycles.length, 1); assert.equal(cycles[0]?.id, originalCycleId);
    const plan = await new DiscoveryPlanStore(storage.paths).getRecord('legacy-plan');
    assert.equal(plan?.workCycleId, originalCycleId); assert.equal(plan?.status, 'completed_no_report');
    assert.equal(await readFile(originalFile, 'utf8'), 'original legacy workspace\n'); assert.equal((await stat(originalFile)).mtimeMs, originalMtime);
  }
  const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(history.map(row => ({ runId: row.runId, workCycleId: row.workCycleId, workspace: row.workspace.handle })),
    ['first-parent', 'cold-parent'].map(runId => ({ runId, workCycleId: originalCycleId, workspace })));
});
