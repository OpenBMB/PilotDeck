import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const mode of ['native-success', 'refusal'] as const) {
  test(`W5 current AO Runtime rerun returns before ${mode} phase events settle while stop joins their drain`, async () => {
    const home = await mkdtemp(join(root!, 'runtime-event-drain-')), projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original');
    await mkdir(workspace, { recursive: true });
    const now = new Date('2026-10-23T00:00:00Z');
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const entered = deferred(), release = deferred(), native = new AlwaysOnEventStore(storage.paths);
    const failure = new Error('original phase-event append refusal');
    const phases: string[] = [], writes: Promise<void>[] = [];
    let settledWrites = 0;
    storage.eventStore = { appendEvent(event) {
      phases.push(event.phase); entered.resolve();
      const pending = release.promise.then(async () => {
        try {
          if (mode === 'refusal') throw failure;
          await native.appendEvent(event);
        } finally { settledWrites++; }
      });
      writes.push(pending); return pending;
    } };
    const overrides = new SessionConfigOverrides(), submits: string[] = [], closes: string[] = [];
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
      now: () => now, uuid: () => 'original-run', alwaysOnStorageProvider: { create: () => storage },
      sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn(input) {
      submits.push(input.runId);
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No active effect to abort'); },
    async closeSession(input) { closes.push(input.sessionKey); } });
    let stopping: Promise<void> | undefined;
    try {
      const running = runtime.rerunPlan({ projectKey, planId: 'plan' });
      await entered.promise;
      const result = await running;
      assert.deepEqual(result, { runId: 'original-run', error: undefined });
      assert.equal(settledWrites, 0); assert.ok(phases.length > 0);
      assert.ok(phases.includes('run_completed'));
      assert.equal(existsSync(storage.paths.eventsFile), false); assert.deepEqual(await native.readEvents(), []);
      const history = await readFile(storage.paths.runHistoryFile);
      const rows = history.toString().trim().split('\n').map(line => JSON.parse(line));
      assert.equal(rows.length, 1); assert.equal(rows[0].runId, 'original-run'); assert.equal(rows[0].outcome, 'executed');
      assert.equal((await storage.stateStore.read(now)).lastRunId, 'original-run');
      assert.equal((await storage.planStore.getRecord('plan'))?.status, 'completed_no_report');
      const report = await readFile(join(storage.paths.reportsDir, 'original-run.md'));
      assert.match(report.toString(), /report_tool_not_invoked/);
      assert.deepEqual(submits, ['original-run.execute', 'original-run.report']);
      assert.equal(closes.length, 2); assert.equal(new Set(closes).size, 2);
      for (const key of closes) assert.equal(overrides.get(key), undefined);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      let stopped = false;
      stopping = runtime.stop().then(() => { stopped = true; });
      await new Promise(done => setImmediate(done));
      assert.equal(stopped, false); assert.equal(settledWrites, 0);
      assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
      release.resolve(); await stopping;
      const outcomes = await Promise.allSettled(writes);
      assert.equal(settledWrites, phases.length);
      if (mode === 'refusal') {
        assert.ok(outcomes.every(row => row.status === 'rejected' && row.reason === failure));
        assert.deepEqual(await native.readEvents(), []); assert.equal(existsSync(storage.paths.eventsFile), false);
      } else {
        assert.ok(outcomes.every(row => row.status === 'fulfilled'));
        const events = await native.readEvents();
        assert.deepEqual(events.map(event => event.phase).sort(), [...phases].sort());
        assert.ok(events.every(event => event.runId === 'original-run'));
      }
      assert.ok((await readFile(storage.paths.runHistoryFile)).equals(history));
      assert.ok((await readFile(join(storage.paths.reportsDir, 'original-run.md'))).equals(report));
      console.log(JSON.stringify({ mode, home, publicRerunBeforePhaseSettlement: true, stopHeldBeforeRelease: true,
        phases, settledWrites, stopFulfilled: stopped, nativeEvents: (await native.readEvents()).length,
        historyOutcome: rows[0].outcome, planStatus: 'completed_no_report', effects: submits.length }));
    } finally {
      release.resolve(); await Promise.allSettled(writes); await stopping; await runtime.stop();
    }
  });
}
