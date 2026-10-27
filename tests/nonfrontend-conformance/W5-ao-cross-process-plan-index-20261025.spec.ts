import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import type { DiscoveryPlanRecord } from '../../src/always-on/protocol/types.js';

const mode = process.env.W5_AO_MULTI_PLAN_MODE;
function record(id: string): DiscoveryPlanRecord {
  return { id, title: id, createdAt: '2026-10-25T00:00:00.000Z', status: 'ready', summary: id,
    rationale: id, dedupeKey: id, sourceRunId: id, planFilePath: join(process.env.W5_AO_MULTI_PLAN_HOME!, 'plan.md') };
}

if (mode) {
  const home = process.env.W5_AO_MULTI_PLAN_HOME!;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const store = new DiscoveryPlanStore(paths);
  process.send!({ phase: 'ready', pid: process.pid });
  await once(process, 'message');
  if (mode === 'hold') {
    const original = (store as any).writeIndexUnlocked.bind(store);
    const internal = store as unknown as { writeIndexUnlocked(index: Awaited<ReturnType<DiscoveryPlanStore['readIndex']>>): Promise<void> };
    internal.writeIndexUnlocked = async index => {
      process.send!({ phase: 'held', pid: process.pid, plans: index.plans.map(item => item.id) });
      await once(process, 'message');
      await original(index);
    };
  }
  await store.upsert(record(mode));
  process.send!({ phase: 'done', pid: process.pid });
  process.disconnect!();
} else {
  test('W5 independent Always-On plan-index writers retain both plans', async t => {
    const artifactRoot = process.env.W5_ARTIFACT_ROOT;
    assert.ok(artifactRoot, 'W5_ARTIFACT_ROOT must point to isolated test storage');
    const home = await mkdtemp(join(artifactRoot, 'ao-cross-process-plan-'));
    const projectKey = join(home, 'project');
    await mkdir(projectKey, { recursive: true });
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const initial = new DiscoveryPlanStore(paths);
    await initial.writeIndex({ schemaVersion: 1, plans: [] });

    function launch(workerMode: 'hold' | 'plain') {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_AO_MULTI_PLAN_MODE: workerMode,
        W5_AO_MULTI_PLAN_HOME: home, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const messages: any[] = []; let output = '';
      child.stdout!.on('data', data => { output += data; }); child.stderr!.on('data', data => { output += data; });
      child.on('message', message => messages.push(message)); const exited = once(child, 'exit');
      async function phase(name: string) {
        for (let attempt = 0; attempt < 1000; attempt++) {
          const found = messages.find(message => message.phase === name); if (found) return found;
          if (child.exitCode !== null || child.signalCode !== null) throw new Error(`worker exited before ${name}: ${output}`);
          await delay(10);
        }
        throw new Error(`worker timed out at ${name}: ${output}`);
      }
      return { child, phase, exited,
        async finish() { const [code, signal] = await exited; assert.equal(code, 0, output); assert.equal(signal, null, output); },
        async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited; } };
    }

    const held = launch('hold'), plain = launch('plain');
    try {
      const ready = await Promise.all([held.phase('ready'), plain.phase('ready')]);
      assert.notEqual(ready[0].pid, ready[1].pid);
      held.child.send('go'); assert.deepEqual((await held.phase('held')).plans, ['hold']);
      plain.child.send('go');
      held.child.send('release'); await held.phase('done'); await plain.phase('done');
      await held.finish(); await plain.finish();
      const cold = await new DiscoveryPlanStore(paths).readIndex();
      t.diagnostic(JSON.stringify({ pids: ready.map(item => item.pid), coldPlans: cold.plans.map(item => item.id) }));
      assert.deepEqual(cold.plans.map(item => item.id).sort(), ['hold', 'plain']);
    } finally { await held.cleanup(); await plain.cleanup(); }
  });
}
