import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-scheduler-service-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const state = new DiscoveryStateStore(storage.paths), cleanupState = new DiscoveryStateStore(storage.paths);
  const now = new Date('2026-10-25T04:00:00Z');
  await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'target', lastRunId: 'previous-run' });
  const workspace = { runId: 'target-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await storage.cycleStore.create(workspace, 'target-run', 'target', now);
  await storage.cycleStore.addPlan('target', 'target-plan');
  await storage.planStore.upsert({ id: 'target-plan', title: 'Original plan', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'target-plan', sourceRunId: 'target-run', planFilePath: 'plans/target-plan.md', workCycleId: 'target' });
  const disposals: unknown[][] = [], clears: string[] = [], events: unknown[] = [];
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => storage.paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(...args) { events.push(args); }, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply'); }, async disposeWorkspace(...args) { disposals.push(args); } },
    state: { async clearActiveWorkCycleId(root) { assert.equal(root, projectKey); clears.push(root); await cleanupState.clearActiveWorkCycleId(now); } } });
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
  const leases = new ChannelLeaseRegistry(() => now);
  let busy = false;
  let fires = 0, identities = 0;
  let fireHook: () => Promise<void> = async () => {};
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases, now: () => now,
    uuid: () => 'admitted-' + ++identities, isSessionInFlight: () => busy, logger: { info() {}, warn() {} },
    fire: { async run(input: { runId: string; startedAt: Date }) {
      fires++; assert.equal(existsSync(storage.paths.discoveryLockFile), true);
      await fireHook();
      await state.markFireCompleted({ outcome: 'executed', runId: input.runId, now });
      return { outcome: 'executed' };
    } } as unknown as DiscoveryFire });
  return { storage, state, cleanupState, now, service, scheduler, disposals, clears, events, leases,
    setBusy() { busy = true; },
    fires: () => fires, setFireHook(hook: typeof fireHook) { fireHook = hook; } };
}

for (const gate of ['session_busy', 'lease_busy', 'recent_user_msg'] as const) {
  test('W5 AO32 held native locked read observes late ' + gate + ' before budget admission', async () => {
    const f = await fixture(), entered = deferred(), release = deferred();
    const read = f.storage.stateStore.read.bind(f.storage.stateStore);
    let reads = 0;
    f.storage.stateStore.read = async at => {
      if (++reads === 2) {
        assert.equal(existsSync(f.storage.paths.discoveryLockFile), true);
        entered.resolve(); await release.promise;
      }
      return read(at);
    };
    const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
    try {
      await entered.promise;
      if (gate === 'session_busy') f.setBusy();
      else f.leases.set({ projectKey: f.storage.paths.projectKey, channelKey: 'original-local',
        writerId: 'original-writer', sessionKey: 'original-session', agentBusy: gate === 'lease_busy',
        lastUserMsgAt: gate === 'recent_user_msg' ? f.now.toISOString() : null });
      release.resolve();
      assert.deepEqual(await tick, { outcome: 'blocked', reason: gate === 'recent_user_msg' ? gate : 'agent_busy' });
      assert.equal(f.fires(), 0); assert.equal((await f.state.read(f.now)).todayRunCount, 0);
    } finally { release.resolve(); await observed; await f.scheduler.stop(); }
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
  });
}

