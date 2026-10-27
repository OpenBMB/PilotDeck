import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

for (const boundary of ['cycle', 'link'] as const) {
  for (const mode of ['undefined', 'error']) {
    test('W5 1500 public Always-On stop drains original workspace ' + boundary + ' persistence refusal and retains exact snapshot partial state' + (mode === 'error' ? ' with Error' : ''), async t => {
      const original = mode === 'error' ? new Error('original workspace ' + boundary + ' refusal') : undefined;
      const home = await mkdtemp(join(root!, 'ao-workspace-persist-')), projectKey = join(home, 'project');
      await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'original fixture\n');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original workspace persistence plan');
      await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
        summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
      const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
      const registry = new WorkspaceProviderRegistry(); registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
      const tool = createAlwaysOnWorkspaceTool({ runContexts: contexts });
      const entered = deferred(), release = deferred(); let writes = 0, workspace = '';
      const create = storage.cycleStore.create.bind(storage.cycleStore), link = storage.stateStore.setActiveWorkCycleId.bind(storage.stateStore);
      if (boundary === 'cycle') storage.cycleStore.create = async () => { writes++; entered.resolve(); await release.promise; throw original; };
      else storage.stateStore.setActiveWorkCycleId = async () => { writes++; entered.resolve(); await release.promise; throw original; };
      const submits: string[] = [], closes: string[] = []; let serial = 0;
      const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
        now: () => now, uuid: () => 'workspace-parent-' + ++serial, alwaysOnStorageProvider: { create: () => storage },
        runContexts: contexts, sessionOverrides: overrides, workspaceRegistry: registry, skipToolCreation: true, logger: { info() {}, warn() {} } });
      runtime.bindAgentGateway({ async *submitTurn(input) {
        submits.push(input.runId!); assert.ok(input.runId?.endsWith('.workspace'));
        workspace = (await tool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never)).data!.cwd;
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() { assert.fail('No execution admitted'); }, async closeSession(input) { closes.push(input.sessionKey); } });
      const pending = runtime.rerunPlan({ projectKey, planId: 'plan' });
      const observed = pending.then(value => ({ value }), error => ({ error }));
      try {
        await entered.promise; assert.equal(writes, 1); assert.deepEqual(contexts.list(), []); assert.equal(closes.length, 1);
        assert.ok(closes.every(key => overrides.get(key) === undefined));
        assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original fixture\n');
        const cycles = (await new WorkCycleStore(storage.paths).readIndex()).cycles;
        assert.equal(cycles.length, boundary === 'cycle' ? 0 : 1);
        assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).activeWorkCycleId, undefined);
        let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
        await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
        assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
        release.resolve(); const completion = await observed; await stopping;
        t.diagnostic(JSON.stringify({ boundary, mode, completion, cycles, submits, closes }));
        assert.ok('value' in completion, 'Original workspace refusal must be classified without replacement TypeError');
        const result = completion.value;
        assert.equal(result.error?.code, 'workspace_prepare_failed');
        assert.equal(result.error?.message, original instanceof Error ? original.message : 'undefined');
        assert.deepEqual(submits, ['workspace-parent-1.workspace']); assert.equal(closes.length, 1);
        assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'ready');
        assert.deepEqual((await new WorkCycleStore(storage.paths).readIndex()).cycles, cycles);
        const state = await new DiscoveryStateStore(storage.paths).read(now);
        assert.equal(state.activeWorkCycleId, undefined); assert.equal(state.lastFireOutcome, 'failed'); assert.equal(state.lastRunId, 'workspace-parent-1');
        const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
        assert.equal(history.length, 1); assert.equal(history[0].outcome, 'failed'); assert.equal(history[0].planId, 'plan');
        assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original fixture\n');
        assert.equal(await readFile(join(projectKey, 'original.txt'), 'utf8'), 'original fixture\n');
      } finally { release.resolve(); await observed; await runtime.stop(); storage.cycleStore.create = create; storage.stateStore.setActiveWorkCycleId = link; }
    });
  }
}
