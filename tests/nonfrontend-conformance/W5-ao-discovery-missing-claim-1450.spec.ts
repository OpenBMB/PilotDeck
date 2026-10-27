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
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

for (const missing of ['plan', 'cycle'] as const) {
  test('W5 1450 full discovery refuses execution when original native ' + missing + ' disappears before execution claim', async t => {
    const home = await mkdtemp(join(root!, 'ao-missing-claim-')), projectKey = join(home, 'project');
    await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'original fixture\n');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
    const registry = new WorkspaceProviderRegistry(); registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
    const planTool = createAlwaysOnDiscoveryPlanTool({ runContexts: contexts, now: () => now });
    const workspaceTool = createAlwaysOnWorkspaceTool({ runContexts: contexts });
    const planNative = new DiscoveryPlanStore(storage.paths), cycleNative = new WorkCycleStore(storage.paths);
    const update = storage.planStore.updateStatus.bind(storage.planStore), add = storage.cycleStore.addPlan.bind(storage.cycleStore);
    let removed = 0, originalMissingReturn = 0, workspace = '';
    if (missing === 'plan') storage.planStore.updateStatus = async (...args) => {
      if (args[1].status === 'executing') {
        const index = await planNative.readIndex(); assert.equal(index.plans.filter(p => p.id === 'claim-plan').length, 1);
        await planNative.writeIndex({ ...index, plans: index.plans.filter(p => p.id !== 'claim-plan') }); removed++;
      }
      const result = await update(...args); if (!result) originalMissingReturn++; return result;
    };
    if (missing === 'cycle') storage.cycleStore.addPlan = async (...args) => {
      const index = await cycleNative.readIndex(); assert.equal(index.cycles.filter(c => c.id === args[0]).length, 1);
      await cycleNative.writeIndex({ ...index, cycles: index.cycles.filter(c => c.id !== args[0]) }); removed++;
      await add(...args); assert.equal(await cycleNative.getRecord(args[0]), undefined); originalMissingReturn++;
    };
    const submits: string[] = [], closes: string[] = [];
    const content = `# Claim plan\n> Always-On Discovery Plan\n> id: claim-plan\n> sourceRunId: discovery-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: local\n\n## Summary\nLocal action.\n\n## Rationale\nCheck claim.\n\n## Context Signals\n- Local.\n\n## Proposed Change\nLocal file.\n\n## Execution Steps\n1. Local check.\n\n## Verification\n- Read file.\n`;
    const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts: contexts,
      workspaceRegistry: registry, sessionOverrides: overrides, now: () => now, uuid: () => 'discovery-cycle',
      logger: { info() {}, warn() {} }, sessionCatalog: { async list() { return []; } }, gateway: { async *submitTurn(input) {
        submits.push(input.runId!);
        if (input.runId === 'discovery-parent.discovery') {
          await planTool.execute({ title: 'Claim plan', summary: 'Local', rationale: 'Local', dedupeKey: 'local', content }, { sessionId: input.sessionKey } as never);
        } else if (input.runId === 'discovery-parent.workspace') {
          workspace = (await workspaceTool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never)).data!.cwd;
        }
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() { assert.fail('No abort requested'); }, async closeSession(input) { closes.push(input.sessionKey); } } });
    let result: unknown, rejection: unknown;
    try { result = await fire.run({ runId: 'discovery-parent', startedAt: now }); } catch (error) { rejection = error; }
    await fire.drainEvents();
    assert.equal(removed, 1); assert.ok(originalMissingReturn >= 1);
    assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
    assert.equal(await readFile(join(projectKey, 'original.txt'), 'utf8'), 'original fixture\n');
    assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original fixture\n');
    if (missing === 'plan') assert.equal(await planNative.getRecord('claim-plan'), undefined);
    else assert.deepEqual((await cycleNative.readIndex()).cycles, []);
    const history = existsSync(storage.paths.runHistoryFile) ? await readFile(storage.paths.runHistoryFile, 'utf8') : '';
    t.diagnostic(JSON.stringify({ missing, submits, closes, originalMissingReturn, result, rejection, history }));
    assert.deepEqual(submits, ['discovery-parent.discovery', 'discovery-parent.workspace'], 'Missing original native claim must prevent execution dispatch');
  });
}
