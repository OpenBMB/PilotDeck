import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';

const mode = process.env.W5_AO_MULTI_STATE_MODE;
if (mode) {
  const home = process.env.W5_AO_MULTI_STATE_HOME!;
  const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const store = new DiscoveryStateStore(paths);
  process.send!({ phase: 'ready', pid: process.pid });
  await once(process, 'message');

  if (mode === 'hold') {
    const originalWrite = (store as any).writeUnlocked.bind(store);
    const internal = store as unknown as { writeUnlocked(state: Awaited<ReturnType<DiscoveryStateStore['read']>>): Promise<void> };
    internal.writeUnlocked = async state => {
      process.send!({ phase: 'held', pid: process.pid, count: state.todayRunCount });
      await once(process, 'message');
      await originalWrite(state);
    };
  }

  const result = await store.markFireStarted(mode, new Date('2026-10-25T00:00:00Z'));
  process.send!({ phase: 'done', pid: process.pid, count: result.todayRunCount });
  process.disconnect!();
} else {
  test('W5 independent Always-On state writers retain both acknowledgements', async t => {
    const artifactRoot = process.env.W5_ARTIFACT_ROOT;
    assert.ok(artifactRoot, 'W5_ARTIFACT_ROOT must point to isolated test storage');
    const home = await mkdtemp(join(artifactRoot, 'ao-cross-process-state-'));
    const projectKey = join(home, 'project');
    await mkdir(projectKey, { recursive: true });
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    await new DiscoveryStateStore(paths).write(defaultDiscoveryState(new Date('2026-10-25T00:00:00Z')));

    function launch(workerMode: 'hold' | 'plain') {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        W5_AO_MULTI_STATE_MODE: workerMode,
        W5_AO_MULTI_STATE_HOME: home,
        TSX_DISABLE_CACHE: '1',
      };
      delete env.NODE_TEST_CONTEXT;
      delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], {
        execArgv: ['--import', 'tsx'],
        env,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      });
      const messages: any[] = [];
      let output = '';
      child.stdout!.on('data', data => { output += data; });
      child.stderr!.on('data', data => { output += data; });
      child.on('message', message => messages.push(message));
      const exited = once(child, 'exit');
      async function phase(name: string) {
        for (let attempt = 0; attempt < 1000; attempt++) {
          const found = messages.find(message => message.phase === name);
          if (found) return found;
          if (child.exitCode !== null || child.signalCode !== null) {
            throw new Error(`worker exited before ${name}: ${output}`);
          }
          await delay(10);
        }
        throw new Error(`worker timed out at ${name}: ${output}`);
      }
      return {
        child,
        phase,
        exited,
        async finish() {
          const [code, signal] = await exited;
          assert.equal(code, 0, output);
          assert.equal(signal, null, output);
        },
        async cleanup() {
          if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
          await exited;
        },
      };
    }

    const held = launch('hold');
    const plain = launch('plain');
    try {
      const ready = await Promise.all([held.phase('ready'), plain.phase('ready')]);
      assert.notEqual(ready[0].pid, ready[1].pid);
      held.child.send('go');
      const heldRead = await held.phase('held');
      assert.equal(heldRead.count, 1);
      plain.child.send('go');
      held.child.send('release');
      const heldDone = await held.phase('done');
      assert.equal(heldDone.count, 1);
      const plainDone = await plain.phase('done');
      assert.equal(plainDone.count, 2);
      await held.finish();
      await plain.finish();

      const cold = await new DiscoveryStateStore(paths).read(new Date('2026-10-25T00:00:00Z'));
      t.diagnostic(JSON.stringify({ pids: ready.map(item => item.pid), held: heldDone.count, plain: plainDone.count, cold: cold.todayRunCount }));
      // Two independent acknowledgements must not overwrite one another.
      assert.equal(cold.todayRunCount, 2);
    } finally {
      await held.cleanup();
      await plain.cleanup();
    }
  });
}
