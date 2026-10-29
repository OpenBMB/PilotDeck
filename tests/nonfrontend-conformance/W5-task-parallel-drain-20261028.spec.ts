import assert from 'node:assert/strict';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

const operations = ['killAll', 'killForAgent', 'dispose'] as const;

for (const operation of operations) {
  for (const [label, reason] of [['error', new Error('original group refusal')], ['falsy', false]] as const) {
    test(`W5 task ${operation} waits for every admitted group after ${label} refusal`, async () => {
      const entered = deferred();
      const release = deferred();
      const calls: string[] = [];
      const runtime = new BackgroundTaskRuntime({ shell: { async start(request) {
        return {
          exit: Promise.resolve({ exitCode: 0, exitSignal: null }),
          async dispose() {
            calls.push(request.command);
            if (request.command === 'refused') throw reason;
            entered.resolve();
            await release.promise;
          },
          terminate() { assert.fail('The original provider owns group cleanup'); },
        };
      } } });
      const taskIds: string[] = [];
      try {
        for (const command of ['refused', 'held']) {
          const task = await runtime.start({ command, cwd: process.cwd(), agentId: 'owner' });
          taskIds.push(task.taskId);
          await runtime.wait(task.taskId);
        }
        let settled = false;
        const draining = operation === 'killForAgent' ? runtime.killForAgent('owner') : runtime[operation]();
        const observed = draining.then(
          () => { settled = true; return { rejected: false, reason: undefined as unknown }; },
          error => { settled = true; return { rejected: true, reason: error as unknown }; },
        );
        await entered.promise;
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(settled, false, 'Owner settled while an admitted group was still draining');
        assert.deepEqual(calls, ['refused', 'held']);
        if (operation === 'dispose') {
          assert.equal(runtime.dispose(), draining);
          await assert.rejects(runtime.start({ command: 'late', cwd: process.cwd() }), /draining/);
        }
        release.resolve();
        assert.deepEqual(await observed, { rejected: true, reason });
        const disposal = runtime.dispose();
        assert.equal(runtime.dispose(), disposal);
        const retained = await disposal.then(() => ({ rejected: false, reason: undefined as unknown }),
          error => ({ rejected: true, reason: error as unknown }));
        assert.deepEqual(retained, { rejected: true, reason });
        assert.deepEqual(calls, ['refused', 'held']);
        assert.deepEqual(taskIds.map(id => runtime.get(id)?.status), ['completed', 'completed']);
      } finally {
        release.resolve();
        await runtime.dispose().catch(() => undefined);
      }
    });
  }
}

test('W5 task parallel drain retains multiple original failures in task order', async () => {
  const release = deferred();
  const first = new Error('first task refusal');
  const runtime = new BackgroundTaskRuntime({ shell: { async start(request) {
    return {
      exit: Promise.resolve({ exitCode: 0, exitSignal: null }),
      async dispose() {
        if (request.command === 'first') { await release.promise; throw first; }
        release.resolve();
        throw false;
      },
      terminate() { assert.fail('No legacy cleanup'); },
    };
  } } });
  try {
    for (const command of ['first', 'second']) {
      const task = await runtime.start({ command, cwd: process.cwd() });
      await runtime.wait(task.taskId);
    }
    await assert.rejects(runtime.dispose(), error => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, [first, false]);
      return true;
    });
  } finally {
    release.resolve();
    await runtime.dispose().catch(() => undefined);
  }
});
