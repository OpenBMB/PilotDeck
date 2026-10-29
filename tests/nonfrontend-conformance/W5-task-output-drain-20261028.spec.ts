import assert from 'node:assert/strict';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { TaskOutputStore } from '../../src/task/storage/TaskOutputStore.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

for (const [label, reason] of [['error', new Error('original output close refusal')], ['false', false]] as const) {
  test(`W5 task output drain waits for every started close after ${label} refusal`, async t => {
    const entered = gate(), release = gate();
    let closeCalls = 0, providerStarts = 0, providerDisposals = 0;
    const runtime = new BackgroundTaskRuntime({ shell: { async start() {
      providerStarts++;
      return { exit: Promise.resolve({ exitCode: 0, exitSignal: null }),
        async dispose() { providerDisposals++; }, terminate() { assert.fail('Provider owns cleanup'); } };
    } } });
    const subscription = runtime.subscribeCompletionEvents(() => undefined);
    let observed: Promise<{ rejected: boolean; reason: unknown }> | undefined;
    try {
      for (const command of ['first', 'second']) {
        const task = await runtime.start({ command, cwd: process.cwd() });
        await runtime.wait(task.taskId);
      }
      const originalClose = TaskOutputStore.prototype.close;
      t.mock.method(TaskOutputStore.prototype, 'close', async function(this: TaskOutputStore) {
        closeCalls++;
        if (closeCalls === 1) throw reason;
        entered.release();
        await release.promise;
        await originalClose.call(this);
      });
      let settled = false;
      const disposal = runtime.dispose();
      observed = disposal.then(() => { settled = true; return { rejected: false, reason: undefined }; },
        error => { settled = true; return { rejected: true, reason: error as unknown }; });
      await entered.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false, 'Owner settled while an original output close was still pending');
      assert.equal(closeCalls, 2);
      assert.equal(subscription.active, true);
      assert.equal(runtime.dispose(), disposal);
      await assert.rejects(runtime.start({ command: 'late', cwd: process.cwd() }), /draining/);
      release.release();
      assert.deepEqual(await observed, { rejected: true, reason });
      assert.equal(runtime.dispose(), disposal);
      assert.equal(await disposal.catch(error => error), reason);
      assert.deepEqual([closeCalls, providerStarts, providerDisposals], [2, 2, 2]);
      assert.equal(subscription.active, true, 'A refused close cannot confirm subscriber-owner release');
    } finally {
      release.release();
      await observed;
      await runtime.dispose().catch(() => undefined);
      subscription.dispose();
    }
  });
}

test('W5 task output drain retains multiple close failures in task order', async t => {
  const entered = gate(), release = gate();
  const first = new Error('first output close refusal');
  let closeCalls = 0;
  const runtime = new BackgroundTaskRuntime({ shell: { async start() {
    return { exit: Promise.resolve({ exitCode: 0, exitSignal: null }), terminate() {} };
  } } });
  let observed: Promise<unknown> | undefined;
  try {
    for (const command of ['first', 'second']) {
      const task = await runtime.start({ command, cwd: process.cwd() });
      await runtime.wait(task.taskId);
    }
    t.mock.method(TaskOutputStore.prototype, 'close', async () => {
      closeCalls++;
      if (closeCalls === 1) { await release.promise; throw first; }
      entered.release();
      throw false;
    });
    let settled = false;
    const disposal = runtime.dispose();
    observed = disposal.then(() => { settled = true; return undefined; }, error => { settled = true; return error as unknown; });
    await entered.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    release.release();
    const error = await observed;
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [first, false]);
    assert.equal(runtime.dispose(), disposal);
    assert.equal(await disposal.catch(reason => reason), error);
    assert.equal(closeCalls, 2);
  } finally {
    release.release();
    await observed;
    await runtime.dispose().catch(() => undefined);
  }
});
