import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';

const mode = process.env.W5_AO_EVENT_WRITER_MODE;
if (mode) {
  const home = process.env.W5_AO_EVENT_WRITER_HOME!;
  const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const store = new AlwaysOnEventStore(paths);
  const eventId = mode === 'first' ? 'event-first' : 'event-second';
  await store.appendEvent({ schemaVersion: 1, eventId, runId: `run-${mode}`, projectKey, phase: 'execution_started', timestamp: `2026-10-25T06:00:0${mode === 'first' ? '1' : '2'}.000Z` });
  process.send?.({ phase: 'done', eventId });
  process.disconnect?.();
} else {
  test('W5 independent AO processes retain both append-only phase events in cold read', async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-event-writer-'));
    await mkdir(join(home, 'project'), { recursive: true });
    const projectKey = join(home, 'project');
    const launch = (writer: string) => {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_AO_EVENT_WRITER_MODE: writer, W5_AO_EVENT_WRITER_HOME: home, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const messages: any[] = []; let output = '';
      child.stdout?.on('data', data => { output += data; }); child.stderr?.on('data', data => { output += data; });
      child.on('message', message => messages.push(message));
      const exited = once(child, 'exit');
      async function phase(): Promise<any> {
        if (messages.length > 0) return messages.shift();
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('worker timeout')), 10000);
          child.once('message', value => { clearTimeout(timer); resolve(value); });
        });
      }
      return { child, messages, output, exited, phase };
    };
    const first = launch('first'), second = launch('second');
    try {
      for (const worker of [first, second]) {
        const message = await worker.phase();
        assert.equal(message.phase, 'done');
      }
      assert.deepEqual(await first.exited, [0, null], first.output);
      assert.deepEqual(await second.exited, [0, null], second.output);
      const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
      const events = await new AlwaysOnEventStore(paths).readEvents({ limit: 10 });
      assert.deepEqual(new Set(events.map(event => event.eventId)), new Set(['event-first', 'event-second']));
      assert.equal(events.length, 2);
    } finally {
      for (const worker of [first, second]) { if (worker.child.exitCode === null) worker.child.kill('SIGKILL'); await worker.exited.catch(() => undefined); }
    }
  });
}
