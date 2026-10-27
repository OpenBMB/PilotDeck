import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

for (const mode of ['error', 'undefined'] as const) {
  test('W5 1760 full discovery link persistence ' + mode + ' refusal retains original failure classification without replacement TypeError', async t => {
    for (const boundary of ['link'] as const) {
      const home = await mkdtemp(join(root!, 'ao-discovery-workspace-')), projectKey = join(home, 'project');
      await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'original fixture\n');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
      const registry = new WorkspaceProviderRegistry(); registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
      const planTool = createAlwaysOnDiscoveryPlanTool({ runContexts: contexts, now: () => now }), workspaceTool = createAlwaysOnWorkspaceTool({ runContexts: contexts });
      const original = mode === 'error' ? new Error('original full discovery workspace refusal') : undefined;
      storage.stateStore.setActiveWorkCycleId = async () => { throw original; };
      const submits: string[] = [], closes: string[] = []; let workspace = '';
      const content = `# Workspace plan\n> Always-On Discovery Plan\n> id: workspace-plan\n> sourceRunId: discovery-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: local\n\n## Summary\nLocal.\n\n## Rationale\nLocal.\n\n## Context Signals\n- Local.\n\n## Proposed Change\nLocal.\n\n## Execution Steps\n1. Local.\n\n## Verification\n- Local.\n`;
      const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts: contexts, sessionOverrides: overrides,
        workspaceRegistry: registry, now: () => now, uuid: () => 'workspace-cycle', logger: { info() {}, warn() {} },
        sessionCatalog: { async list() { return []; } }, gateway: { async *submitTurn(input) {
          submits.push(input.runId!);
          if (input.runId === 'discovery-parent.discovery') await planTool.execute({ title: 'Workspace plan', summary: 'Local', rationale: 'Local', dedupeKey: 'local', content }, { sessionId: input.sessionKey } as never);
          else {
            assert.equal(input.runId, 'discovery-parent.workspace');
            workspace = (await workspaceTool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never)).data!.cwd;
          }
          yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
        }, async abortTurn() { assert.fail('No execution admitted'); }, async closeSession(input) { closes.push(input.sessionKey); } } });
      const completion = await fire.run({ runId: 'discovery-parent', startedAt: now }).then(value => ({ value }), error => ({ error }));
      await fire.drainEvents();
      assert.deepEqual(submits, ['discovery-parent.discovery', 'discovery-parent.workspace']); assert.equal(closes.length, 2);
      assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
      assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original fixture\n');
      assert.equal(await readFile(join(projectKey, 'original.txt'), 'utf8'), 'original fixture\n');
      assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('workspace-plan'))?.status, 'ready');
      assert.equal((await new WorkCycleStore(storage.paths).readIndex()).cycles.length, 1);
      t.diagnostic(JSON.stringify({ mode, boundary, completion, failure: 'error' in completion && completion.error instanceof Error
        ? { name: completion.error.name, message: completion.error.message } : undefined, historyExists: existsSync(storage.paths.runHistoryFile) }));
      assert.ok('value' in completion, 'Original workspace refusal must be classified without replacement TypeError');
      assert.ok('error' in completion.value); assert.equal(completion.value.error?.code, 'workspace_prepare_failed');
      assert.equal(completion.value.outcome, 'failed');
      const state = await new DiscoveryStateStore(storage.paths).read(now); assert.equal(state.lastFireOutcome, 'failed');
      const history = JSON.parse((await readFile(storage.paths.runHistoryFile, 'utf8')).trim()); assert.equal(history.outcome, 'failed');
    }
  });
}
