import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

const mode = process.env.W5_AO_MULTI_CYCLE_MODE;
if (mode) {
  const home = process.env.W5_AO_MULTI_CYCLE_HOME!;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const store = new WorkCycleStore(paths);
  process.send!({ phase: 'ready', pid: process.pid });
  await once(process, 'message');
  if (mode === 'hold') {
    const original = (store as any).writeIndexUnlocked.bind(store);
    const internal = store as unknown as { writeIndexUnlocked(index: Awaited<ReturnType<WorkCycleStore['readIndex']>>): Promise<void> };
    internal.writeIndexUnlocked = async index => {
      process.send!({ phase: 'held', pid: process.pid, plans: index.cycles[0]?.planIds ?? [] });
      await once(process, 'message');
      await original(index);
    };
  }
  await store.addPlan('cycle', mode);
  process.send!({ phase: 'done', pid: process.pid });
  process.disconnect!();
} else {
  test('W5 independent Always-On cycle-index writers retain both plan links', async t => {
    const artifactRoot = process.env.W5_ARTIFACT_ROOT;
    assert.ok(artifactRoot, 'W5_ARTIFACT_ROOT must point to isolated test storage');
    const home = await mkdtemp(join(artifactRoot, 'ao-cross-process-cycle-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey, { recursive: true });
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const initial = new WorkCycleStore(paths);
    await initial.create({ runId: 'cycle-run', projectKey, strategy: 'snapshot-copy', cwd: projectKey, metadata: {} }, 'cycle-run', 'cycle', new Date('2026-10-25T00:00:00Z'));
    function launch(workerMode: 'hold' | 'plain') {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_AO_MULTI_CYCLE_MODE: workerMode, W5_AO_MULTI_CYCLE_HOME: home, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const messages: any[] = []; let output = '';
      child.stdout!.on('data', data => { output += data; }); child.stderr!.on('data', data => { output += data; }); child.on('message', message => messages.push(message));
      const exited = once(child, 'exit');
      async function phase(name: string) { for (let attempt = 0; attempt < 1000; attempt++) { const found = messages.find(message => message.phase === name); if (found) return found; if (child.exitCode !== null || child.signalCode !== null) throw new Error(`worker exited before ${name}: ${output}`); await delay(10); } throw new Error(`worker timed out at ${name}: ${output}`); }
      return { child, phase, exited, async finish() { const [code, signal] = await exited; assert.equal(code, 0, output); assert.equal(signal, null, output); }, async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited; } };
    }
    const held = launch('hold'), plain = launch('plain');
    try {
      const ready = await Promise.all([held.phase('ready'), plain.phase('ready')]); assert.notEqual(ready[0].pid, ready[1].pid);
      held.child.send('go'); assert.deepEqual((await held.phase('held')).plans, ['hold']);
      plain.child.send('go'); held.child.send('release'); await held.phase('done'); await plain.phase('done'); await held.finish(); await plain.finish();
      const cold = await new WorkCycleStore(paths).getRecord('cycle');
      t.diagnostic(JSON.stringify({ pids: ready.map(item => item.pid), coldPlans: cold?.planIds }));
      assert.deepEqual(cold?.planIds.sort(), ['hold', 'plain']);
    } finally { await held.cleanup(); await plain.cleanup(); }
  });
}
