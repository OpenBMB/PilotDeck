import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { withCronTaskExecutionLock } from '../../src/cron/storage/CronTaskExecutionLock.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 native Cron execution lock isolates project and encoded task keys and releases exact callback refusal', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-execution-keys-'));
  const project = join(home, 'one'), otherProject = join(home, 'two');
  const taskId = 'folder/task%id', encodedLiteralId = encodeURIComponent(taskId);
  const entered = deferred(), release = deferred(), refusal = new Error('exact execution callback refusal');
  let sameKeyEntries = 0, independentEntries = 0, successorEntries = 0;
  const owner = withCronTaskExecutionLock(project, taskId, async () => {
    entered.resolve(); await release.promise; throw refusal;
  });
  const observedOwner = owner.then(value => ({ value }), error => ({ error }));
  await entered.promise;
  try {
    assert.equal(await withCronTaskExecutionLock(project, taskId, async () => { sameKeyEntries++; }), undefined);
    assert.equal(sameKeyEntries, 0);
    assert.equal(await withCronTaskExecutionLock(project, encodedLiteralId, async () => { independentEntries++; return 'literal-key'; }), 'literal-key');
    assert.equal(await withCronTaskExecutionLock(otherProject, taskId, async () => { independentEntries++; return 'other-project'; }), 'other-project');
    assert.equal(independentEntries, 2);
    const names = (await readdir(join(project, '.task-execution-locks'))).filter(name => name.endsWith('.sqlite')).sort();
    assert.deepEqual(names, [`${encodeURIComponent(taskId)}.sqlite`, `${encodeURIComponent(encodedLiteralId)}.sqlite`].sort());
    release.resolve();
    const outcome = await observedOwner;
    assert.ok('error' in outcome); assert.equal(outcome.error, refusal);
    const value = { committed: true };
    assert.equal(await withCronTaskExecutionLock(project, taskId, async () => { successorEntries++; return value; }), value);
    assert.equal(successorEntries, 1);
    t.diagnostic(JSON.stringify({ sameKeyEntries, independentEntries, successorEntries, names,
      exactCallbackError: true, exactSuccessorValue: true,
      boundary: 'Direct native lock/local SQLite only;not another process-CAS run,Runtime admission,physical disposal or arbitrary invalid task ID policy' }));
  } finally { release.resolve(); await observedOwner; }
});
