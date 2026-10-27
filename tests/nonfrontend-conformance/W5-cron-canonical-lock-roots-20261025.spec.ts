import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { withCronStoreLock } from '../../src/cron/storage/CronStoreLock.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 native Cron canonical root aliases share original pending queue while distinct roots progress', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-canonical-roots-'));
  const originalRoot = join(home, 'original'), aliasRoot = join(home, 'alias'), otherRoot = join(home, 'other');
  await mkdir(originalRoot); await symlink(originalRoot, aliasRoot, 'dir');
  const entered = deferred(), release = deferred(), order: string[] = [];
  const refusal = new Error('exact alias callback refusal');
  const first = withCronStoreLock(originalRoot, async () => {
    order.push('original-enter'); entered.resolve(); await release.promise;
    await writeFile(join(originalRoot, 'record.txt'), 'original-commit'); order.push('original-commit');
  });
  await entered.promise;
  let aliasEntered = false, aliasSettled = false;
  const alias = withCronStoreLock(aliasRoot, async () => {
    aliasEntered = true; order.push('alias-enter');
    assert.equal(await readFile(join(aliasRoot, 'record.txt'), 'utf8'), 'original-commit'); throw refusal;
  });
  const observedAlias = alias.then(() => { aliasSettled = true; return undefined; }, error => { aliasSettled = true; return error; });
  try {
    await withCronStoreLock(otherRoot, async () => {
      order.push('other-enter'); await writeFile(join(otherRoot, 'record.txt'), 'independent-commit');
      assert.equal(aliasEntered, false); assert.equal(aliasSettled, false);
    });
    assert.equal(await readFile(join(otherRoot, 'record.txt'), 'utf8'), 'independent-commit');
    release.resolve(); await first; assert.equal(await observedAlias, refusal);
    await withCronStoreLock(aliasRoot, async () => {
      order.push('alias-successor'); await writeFile(join(aliasRoot, 'record.txt'), 'successor-commit');
    });
    assert.equal(await readFile(join(originalRoot, 'record.txt'), 'utf8'), 'successor-commit');
    assert.deepEqual(order, ['original-enter', 'other-enter', 'original-commit', 'alias-enter', 'alias-successor']);
    t.diagnostic(JSON.stringify({ canonicalAliasSerialized: true, distinctRootProgressWhileHeld: true, exactCallbackError: true,
      aliasSuccessorAfterRefusal: true, nativeWrites: 3, order,
      boundary: 'Same-process symlink canonicalization/local SQLite roots only;not cross-host/network FS,crash or another CAS rerun' }));
  } finally { release.resolve(); await first; await observedAlias; }
});
