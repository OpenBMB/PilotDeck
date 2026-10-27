import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

for (const outcome of ['no-plan', 'executed'] as const) {
  test('W5 1460 full discovery ' + outcome + ' terminal refusal holds scheduler stop and original lock until settlement', async () => {
    for (const boundary of ['state', 'history'] as const) for (const original of [new Error('original discovery terminal refusal'), undefined]) {
      const home = await mkdtemp(join(root!, 'ao-discovery-terminal-')), projectKey = join(home, 'project');
      await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'original fixture\n');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
      const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
      const registry = new WorkspaceProviderRegistry(); registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
      const planTool = createAlwaysOnDiscoveryPlanTool({ runContexts: contexts, now: () => now });
      const workspaceTool = createAlwaysOnWorkspaceTool({ runContexts: contexts });
      const entered = deferred(), release = deferred(); let histories = 0;
      const complete = storage.stateStore.markFireCompleted.bind(storage.stateStore), append = storage.reportStore.appendHistory.bind(storage.reportStore);
      storage.reportStore.appendHistory = async event => {
        histories++; if (boundary === 'history') { entered.resolve(); await release.promise; throw original; }
        return append(event);
      };
      if (boundary === 'state') storage.stateStore.markFireCompleted = async () => { entered.resolve(); await release.promise; throw original; };
      const submits: string[] = [], closes: string[] = [];
      const content = `# Terminal plan\n> Always-On Discovery Plan\n> id: terminal-plan\n> sourceRunId: terminal-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: local\n\n## Summary\nLocal.\n\n## Rationale\nLocal.\n\n## Context Signals\n- Local.\n\n## Proposed Change\nLocal.\n\n## Execution Steps\n1. Local.\n\n## Verification\n- Read file.\n`;
      const fire = new DiscoveryFire({ ...storage, config, projectKey, runContexts: contexts, sessionOverrides: overrides,
        workspaceRegistry: registry, now: () => now, uuid: () => 'terminal-cycle', logger: { info() {}, warn() {} },
        sessionCatalog: { async list() { return []; } }, gateway: { async *submitTurn(input) {
          submits.push(input.runId!);
          if (outcome === 'executed' && input.runId === 'terminal-parent.discovery') {
            await planTool.execute({ title: 'Terminal plan', summary: 'Local', rationale: 'Local', dedupeKey: 'local', content }, { sessionId: input.sessionKey } as never);
          } else if (input.runId === 'terminal-parent.workspace') {
            await workspaceTool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never);
          }
          yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
        }, async abortTurn() { assert.fail('No abort after terminal turns'); }, async closeSession(input) { closes.push(input.sessionKey); } } });
      const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, fire, leases: new ChannelLeaseRegistry(() => now),
        now: () => now, uuid: () => 'terminal-parent', logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
      const pending = scheduler.runTickOnce(), observed = pending.then(value => ({ value }), error => ({ error }));
      try {
        await entered.promise;
        assert.equal(existsSync(storage.paths.discoveryLockFile), true); assert.deepEqual(contexts.list(), []);
        assert.equal(closes.length, outcome === 'no-plan' ? 1 : 4); assert.ok(closes.every(key => overrides.get(key) === undefined));
        assert.equal(existsSync(storage.paths.runHistoryFile), false);
        const stateBefore = await readFile(storage.paths.stateFile, 'utf8'), native = await new DiscoveryStateStore(storage.paths).read(now);
        assert.equal(native.todayRunCount, 1);
        assert.equal(native.lastFireOutcome, boundary === 'history' ? (outcome === 'no-plan' ? 'no_plan' : 'executed') : undefined);
        if (outcome === 'executed') {
          assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('terminal-plan'))?.status, 'completed_no_report');
          assert.equal(existsSync(join(storage.paths.reportsDir, 'terminal-parent.md')), true);
        } else if (boundary === 'history') assert.equal(native.dormant?.since, now.toISOString());
        else assert.equal(native.dormant, undefined);
        let stopped = false; const stopping = scheduler.stop().then(() => { stopped = true; });
        await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
        assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
        release.resolve(); const result = await observed; assert.ok('error' in result);
        assert.equal(result.error.code, 'internal'); assert.equal(result.error.message, original instanceof Error ? original.message : 'undefined');
        await stopping; await fire.drainEvents(); assert.equal(stopped, true);
        assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(existsSync(storage.paths.runHistoryFile), false);
        assert.equal(await readFile(storage.paths.stateFile, 'utf8'), stateBefore); assert.equal(histories, boundary === 'history' ? 1 : 0);
        assert.deepEqual(submits, outcome === 'no-plan' ? ['terminal-parent.discovery'] : ['terminal-parent.discovery', 'terminal-parent.workspace', 'terminal-parent.execute', 'terminal-parent.report']);
      } finally { release.resolve(); await observed; await scheduler.stop(); await fire.drainEvents(); storage.stateStore.markFireCompleted = complete; }
    }
  });
}
