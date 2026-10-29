import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import {TaskOutputStore} from '../../src/task/storage/TaskOutputStore.js';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise, release};
}

for (const refusesFlush of [false, true]) {
  test(`W5 task dispose continues independent cleanup after provider refusal with flush ${refusesFlush ? 'refused' : 'confirmed'}`, async t => {
    const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-dispose-phases-'));
    const filePath = path.join(root, 'tasks.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
    const originalClose = TaskOutputStore.prototype.close;
    const originalFlush = store.flush.bind(store);
    const heldClose = gate(), liveExit = gate();
    const providerError = new Error('original live group disposal refusal');
    const closeError = new Error('independent output close refusal');
    const events = [], closed = [], requests = new Map();
    const taskIds = new Map();
    let settled = false, observed, flushCalls = 0, flushError;
    const runtime = new BackgroundTaskRuntime({snapshotStore: store, diskSpillDir: path.join(root, 'output'), shell: {async start(request) {
      requests.set(request.command, request);
      return {exit: request.command === 'live' ? liveExit.promise : Promise.resolve({exitCode: 0, exitSignal: null}),
        async dispose() {
          events.push(`provider:${request.command}`);
          if (request.command === 'live') throw providerError;
        }, terminate() { assert.fail('Provider owns group cleanup'); }};
    }}});
    const subscription = runtime.subscribeCompletionEvents(() => undefined);
    try {
      for (const command of ['live', 'close-refusal', 'close-held']) {
        const task = await runtime.start({command, cwd: process.cwd()});
        taskIds.set(command, task.taskId);
        if (command !== 'live') await runtime.wait(task.taskId);
      }
      const closeNames = new Map([...taskIds].map(([name, id]) => [id, name]));
      t.mock.method(TaskOutputStore.prototype, 'close', async function() {
        const name = closeNames.get(this.options.taskId);
        closed.push(name); events.push(`close:${name}:started`);
        if (name === 'close-refusal') throw closeError;
        if (name === 'close-held') await heldClose.promise;
        await originalClose.call(this);
        events.push(`close:${name}:confirmed`);
      });
      t.mock.method(store, 'flush', async () => {
        flushCalls++; events.push('snapshot:flush');
        await originalFlush();
      });
      if (refusesFlush) {
        fs.renameSync(filePath, path.join(root, 'prior-published.json'));
        fs.mkdirSync(filePath);
        await assert.rejects(store.write(store.load()[0]), error => { flushError = error; return true; });
      }
      const disposal = runtime.dispose();
      observed = disposal.then(() => { settled = true; return {rejected: false}; },
        reason => { settled = true; return {rejected: true, reason}; });
      await new Promise(resolve => setImmediate(resolve));
      const held = {settled, closed: [...closed], flushCalls, subscriptionActive: subscription.active};
      heldClose.release();
      const result = await observed;
      requests.get('live').onStdout(Buffer.from('still owned'));
      const retained = runtime.getOutput(taskIds.get('live'), 0);
      fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({refusesFlush, held, events, closed,
        flushCalls, rejected: result.rejected, errorMessage: result.reason?.message,
        errorOrder: result.reason instanceof AggregateError ? result.reason.errors.map(error =>
          error === providerError ? 'provider' : error === closeError ? 'output' : error === flushError ? 'snapshot' : 'other') : [],
        liveStatus: runtime.get(taskIds.get('live')).status, retained, subscriptionActive: subscription.active,
        boundary: 'Native runtime and native JSON snapshot store; controlled provider refusal and output-close gates. No physical process or Gateway claim.'}, null, 2));
      assert.equal(held.settled, false, 'Dispose must wait for independently owned output cleanup after provider refusal');
      assert.deepEqual(held.closed, ['close-refusal', 'close-held']);
      assert.equal(held.flushCalls, 0, 'Final flush must follow independent pending closes');
      assert.equal(held.subscriptionActive, true);
      assert.ok(result.reason instanceof AggregateError);
      assert.deepEqual(result.reason.errors, refusesFlush ? [providerError, closeError, flushError] : [providerError, closeError]);
      assert.equal(flushCalls, 1);
      assert.equal(events.indexOf('snapshot:flush') > events.indexOf('close:close-held:confirmed'), true);
      assert.equal(closed.includes('live'), false, 'A refused group drain cannot close an output producer still owned by that group');
      assert.equal(retained.content, 'still owned');
      assert.equal(subscription.active, true, 'Cleanup refusal must retain unresolved subscriber ownership');
      assert.equal(runtime.dispose(), disposal);
      assert.equal(await disposal.catch(error => error), result.reason);
      await assert.rejects(runtime.start({command: 'late', cwd: process.cwd()}), /draining/);
    } finally {
      heldClose.release();
      await observed;
      liveExit.release({exitCode: 0, exitSignal: null});
      await runtime.wait(taskIds.get('live'));
      await runtime.dispose().catch(() => undefined);
      subscription.dispose();
    }
  });
}

test('W5 task dispose preserves the exact lone refusal while finishing later cleanup', async t => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-dispose-lone-'));
  const expected = new Error('single original output close refusal');
  const events = [];
  const store = {load: () => [], async write() {}, async flush() { events.push('snapshot:flush'); }};
  const runtime = new BackgroundTaskRuntime({snapshotStore: store, diskSpillDir: path.join(root, 'output'), shell: {async start() {
    return {exit: Promise.resolve({exitCode: 0, exitSignal: null}), terminate() {}};
  }}});
  const task = await runtime.start({command: 'done', cwd: process.cwd()});
  await runtime.wait(task.taskId);
  t.mock.method(TaskOutputStore.prototype, 'close', async () => { events.push('output:refused'); throw expected; });
  const subscription = runtime.subscribeCompletionEvents(() => undefined);
  const disposal = runtime.dispose();
  assert.equal(await disposal.catch(error => error), expected);
  assert.deepEqual(events, ['output:refused', 'snapshot:flush']);
  assert.equal(subscription.active, true);
  assert.equal(runtime.dispose(), disposal);
  subscription.dispose();
});
