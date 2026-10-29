import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { withCronStoreLock } from '../../src/cron/storage/CronStoreLock.js';

function launch(home, mode) {
  const file = fileURLToPath(new URL('./fixtures/W5-cron-commit-crash-worker-20261028.mjs', import.meta.url));
  const child = spawn(process.execPath, [file, home, mode], { env: process.env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const messages = [];
  let stdout = '';
  let stderr = '';
  child.on('message', message => { messages.push(message); });
  child.stdout.on('data', bytes => { stdout += bytes; });
  child.stderr.on('data', bytes => { stderr += bytes; });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', async (code, signal) => {
      try {
        await writeFile(join(home, mode + '-stdout.log'), stdout);
        await writeFile(join(home, mode + '-stderr.log'), stderr);
        resolve({ code, signal });
      } catch (error) { reject(error); }
    });
  });
  return { child, messages, exit, async phase(name) {
    const deadline = Date.now() + 10000;
    for (;;) {
      const found = messages.find(message => message.phase === name);
      if (found) return found;
      assert.ok(child.exitCode === null && child.signalCode === null, stderr);
      assert.ok(Date.now() < deadline, 'Worker did not reach ' + name + ': ' + stderr);
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }, async cleanup() {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exit;
  } };
}

test('W5 native Cron commit survives owner SIGKILL before public return and stale process cannot overwrite it', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-commit-crash-'));
  const projectKey = join(home, 'project');
  await mkdir(projectKey);
  const seed = createCronManager({ pilotHome: home, config: defaultCronConfig(), uuid: () => 'original',
    logger: { info() {}, warn() {} } });
  try {
    await seed.createTask({ projectKey, message: 'seed', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
  } finally { await seed.stop(); }
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const owner = launch(home, 'owner');
  const stale = launch(home, 'stale');
  try {
    const ready = await Promise.all([owner.phase('ready'), stale.phase('ready')]);
    assert.notEqual(ready[0].pid, ready[1].pid);
    assert.deepEqual(ready.map(item => item.revision), [0, 0]);
    owner.child.send('go');
    await owner.phase('committed-before-return');
    const committedBytes = await readFile(paths.tasksFile, 'utf8');
    const committed = JSON.parse(committedBytes).tasks[0];
    assert.equal(committed.revision, 1);
    assert.equal(committed.message, 'owner');
    stale.child.send('go');
    await stale.phase('attempting');
    await assert.rejects(withCronStoreLock(paths.rootDir, async () => assert.fail('Live owner lock stolen'), 100), /Timed out waiting/);
    assert.equal(stale.messages.some(message => message.phase === 'done'), false);
    assert.equal(owner.messages.some(message => message.phase === 'done'), false);
    assert.equal(owner.child.kill('SIGKILL'), true);
    const ownerExit = await owner.exit;
    assert.deepEqual(ownerExit, { code: null, signal: 'SIGKILL' });
    const done = await stale.phase('done');
    const staleExit = await stale.exit;
    assert.deepEqual(staleExit, { code: 0, signal: null });
    assert.deepEqual(done.result, { updated: false, reason: 'conflict' });
    assert.equal(done.afterStale[0].revision, 1);
    assert.equal(done.afterStale[0].message, 'owner');
    const cold = new CronTaskStore(paths);
    assert.equal((await cold.getTask('original')).revision, 2);
    assert.equal((await cold.getTask('original')).message, 'successor');
    assert.deepEqual(await cold.listRuns(), []);
    await writeFile(join(home, 'commit-crash-observation.json'), JSON.stringify({
      parentPid: process.pid, ready, ownerExit, staleExit, committed,
      ownerPublicReturnObserved: false, stale: done, cold: await cold.getTask('original'),
    }, null, 2) + '\n');
  } finally { await owner.cleanup(); await stale.cleanup(); }
});
