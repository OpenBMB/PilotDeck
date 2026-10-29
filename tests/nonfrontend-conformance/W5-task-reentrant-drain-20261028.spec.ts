import assert from 'node:assert/strict';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

function observe(promise: Promise<void>) {
  return promise.then(
    () => ({ rejected: false, reason: undefined as unknown }),
    (reason: unknown) => ({ rejected: true, reason }),
  );
}

for (const [label, reason] of [
  ['success', undefined], ['error', new Error('original provider refusal')], ['falsy', false],
] as const) {
  test(`W5 task synchronous stop reentry shares original ${label} drain`, async () => {
    const entered = deferred();
    const release = deferred();
    const graceValues: Array<number | undefined> = [];
    let taskId = '';
    let nested: ReturnType<typeof observe> | undefined;
    let completions = 0;
    const runtime = new BackgroundTaskRuntime({
      onCompletion() { completions++; },
      shell: { async start() {
        return {
          exit: Promise.resolve({ exitCode: 0, exitSignal: null }),
          dispose(options) {
            graceValues.push(options?.graceMs);
            if (graceValues.length === 1) nested = observe(runtime.stop(taskId, { graceMs: 99 }));
            entered.resolve();
            return release.promise.then(() => { if (label !== 'success') throw reason; });
          },
          terminate() { assert.fail('The original provider owns group cleanup'); },
        };
      } },
    });
    try {
      const task = await runtime.start({ command: 'controlled', cwd: process.cwd() });
      taskId = task.taskId;
      await runtime.wait(taskId);
      const outer = observe(runtime.stop(taskId, { graceMs: 17 }));
      await entered.promise;
      let ownerSettled = false;
      const disposal = runtime.dispose();
      const owner = observe(disposal).then(result => { ownerSettled = true; return result; });
      assert.equal(runtime.dispose(), disposal);
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(ownerSettled, false);
      assert.deepEqual(graceValues, [17], 'Synchronous reentry invoked the provider twice');
      assert.ok(nested);
      release.resolve();
      const expected = { rejected: label !== 'success', reason };
      for (const result of await Promise.all([outer, nested, owner])) {
        assert.equal(result.rejected, expected.rejected);
        assert.equal(result.reason, expected.reason);
      }
      assert.deepEqual(await observe(runtime.stop(taskId)), expected);
      assert.deepEqual(graceValues, [17]);
      assert.equal(runtime.get(taskId)?.status, 'completed');
      assert.equal(completions, 1);
    } finally {
      release.resolve();
      await runtime.dispose().catch(() => undefined);
    }
  });
}
