import assert from 'node:assert/strict';
import test from 'node:test';
import { createProjectUpdateScheduler } from '../../ui/server/projectUpdateScheduler.js';

for (const rejected of [false, true]) {
  test(`project scheduler disposal suppresses late ${rejected ? 'failure' : 'publication'} and queued scans`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let release, fail;
    const pending = new Promise((resolve, reject) => { release = resolve; fail = reject; });
    let scans = 0;
    const scheduler = createProjectUpdateScheduler({ debounceMs: 10,
      scan() { scans++; return pending; },
      publish() { assert.fail('retired scheduler must not publish'); },
      onError() { assert.fail('retired scheduler must not publish errors'); },
    });
    scheduler.schedule('first');
    t.mock.timers.tick(10);
    assert.equal(scans, 1);
    scheduler.schedule('queued');
    assert.equal(scheduler.dispose(), undefined);
    scheduler.schedule('late');
    if (rejected) fail(new Error('retired scan failed')); else release('retired snapshot');
    await Promise.resolve();
    t.mock.timers.tick(100);
    assert.equal(scans, 1);
  });
}

test('project scheduler drains the latest queued change without overlapping scans', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const published = [];
  let scans = 0;
  const scheduler = createProjectUpdateScheduler({ debounceMs: 10,
    scan() { return ++scans === 1 ? first : Promise.resolve('second'); },
    publish(snapshot, change) { published.push([snapshot, change]); },
    onError(error) { throw error; },
  });
  scheduler.schedule('first'); t.mock.timers.tick(10);
  scheduler.schedule('obsolete'); scheduler.schedule('latest'); t.mock.timers.tick(10);
  assert.equal(scans, 1);
  release('first');
  await Promise.resolve(); await Promise.resolve();
  assert.equal(scans, 2);
  assert.deepEqual(published, [['first', 'first'], ['second', 'latest']]);
  scheduler.dispose();
});
