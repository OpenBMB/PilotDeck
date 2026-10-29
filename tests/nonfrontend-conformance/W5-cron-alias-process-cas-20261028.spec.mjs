import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fork} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {createCronRuntime} from '../../src/cron/runtime/CronRuntime.ts';
import {defaultCronConfig} from '../../src/cron/config/parseCronConfig.ts';
import {resolveCronPaths} from '../../src/cron/storage/CronPaths.ts';
import {withCronStoreLock} from '../../src/cron/storage/CronStoreLock.ts';

function launch(home, projectKey, mode) {
  const env = {...process.env, NODE_OPTIONS: '', TSX_DISABLE_CACHE: '1'};
  delete env.NODE_TEST_CONTEXT;
  const worker = 'tests/nonfrontend-conformance/W5-cron-alias-process-cas-worker-20261028.mjs';
  const child = fork(worker, [home, projectKey, mode], {execArgv: ['--import', 'tsx'], env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
  const messages = [];
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  child.on('message', message => messages.push(message));
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({code, signal}));
  });
  return {child, messages, exit,
    async phase(name) {
      for (let n = 0; n < 1500; n++) {
        const message = messages.find(value => value.phase === name);
        if (message) return message;
        assert.equal(child.exitCode, null, `${name}: ${stdout}${stderr}`);
        assert.equal(child.signalCode, null, `${name}: ${stdout}${stderr}`);
        await delay(10);
      }
      throw new Error(`Worker timeout at ${name}: ${stdout}${stderr}`);
    },
    async finish() { assert.deepEqual(await exit, {code: 0, signal: null}, stdout + stderr); },
    receipt() { return {pid: child.pid, mode, home, projectKey, messages, stdout, stderr,
      code: child.exitCode, signal: child.signalCode}; },
    async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exit; }};
}

test('W5 separate Cron writers through real and aliased pilotHome serialize CAS while an independent store advances', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const scene = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'cron-alias-process-'));
  const home = path.join(scene, 'home'), aliasHome = path.join(scene, 'alias'), otherHome = path.join(scene, 'other');
  const projectKey = path.join(scene, 'project');
  fs.mkdirSync(projectKey);
  for (const pilotHome of [home, otherHome]) {
    const runtime = createCronRuntime({pilotHome, projectKey, config: defaultCronConfig(), uuid: () => 'original', skipToolCreation: true});
    try { await runtime.createTask({message: 'before', schedule: {type: 'once', runAt: '2099-01-01T00:00:00Z'}}); }
    finally { await runtime.stop(); }
  }
  fs.symlinkSync(home, aliasHome, 'dir');
  const paths = resolveCronPaths({pilotHome: home, projectKey});
  const aliasPaths = resolveCronPaths({pilotHome: aliasHome, projectKey});
  assert.notEqual(paths.rootDir, aliasPaths.rootDir);
  assert.equal(fs.realpathSync(paths.rootDir), fs.realpathSync(aliasPaths.rootDir));
  const workers = [launch(home, projectKey, 'owner'), launch(aliasHome, projectKey, 'alias'), launch(otherHome, projectKey, 'independent')];
  const [owner, alias, independent] = workers;
  let observations;
  try {
    const ready = await Promise.all(workers.map(worker => worker.phase('ready')));
    assert.equal(new Set(ready.map(value => value.pid)).size, 3);
    owner.child.send('go');
    await owner.phase('held');
    alias.child.send('go');
    await alias.phase('attempting');
    await assert.rejects(withCronStoreLock(aliasPaths.rootDir, async () => assert.fail('Alias stole live lock'), 100), /Timed out waiting/);
    independent.child.send('go');
    const independentDone = await independent.phase('done');
    await independent.finish();
    assert.equal(independentDone.final.revision, 1);
    assert.equal(alias.messages.some(value => value.phase === 'done'), false);
    const held = JSON.parse(fs.readFileSync(paths.tasksFile, 'utf8')).tasks[0];
    assert.equal(held.revision, 0);
    assert.equal(held.message, 'before');
    owner.child.send('release');
    const ownerDone = await owner.phase('done');
    const aliasDone = await alias.phase('done');
    await owner.finish();
    await alias.finish();
    assert.equal(ownerDone.result.task.revision, 1);
    assert.deepEqual(aliasDone.result, {updated: false, reason: 'conflict'});
    assert.equal(aliasDone.final.revision, 2);
    const before = {bytes: fs.readFileSync(paths.tasksFile).toString('base64'),
      mtimeNs: String(fs.statSync(paths.tasksFile, {bigint: true}).mtimeNs)};
    const cold = launch(aliasHome, projectKey, 'cold');
    workers.push(cold);
    const reopened = await cold.phase('cold');
    await cold.finish();
    assert.equal(new Set(workers.map(worker => worker.child.pid)).size, 4);
    assert.deepEqual({bytes: fs.readFileSync(paths.tasksFile).toString('base64'),
      mtimeNs: String(fs.statSync(paths.tasksFile, {bigint: true}).mtimeNs)}, before);
    observations = {pid: process.pid, home, aliasHome, otherHome, projectKey, paths, aliasPaths, ready, held,
      ownerDone, aliasDone, independentDone, reopened, coldBytesAndMtimeUnchanged: true,
      boundary: 'Four separate processes; same local filesystem; alias pilotHome and unchanged canonical projectKey. Native Runtime/Store/SQLite lock; owner write ACK gated before actual publication. No Gateway, network filesystem, cross-host, project-key alias or power-loss claim.'};
  } finally {
    for (const worker of workers) await worker.cleanup();
    fs.writeFileSync(path.join(scene, 'observations.json'), JSON.stringify({observations,
      workers: workers.map(worker => worker.receipt())}, null, 2));
  }
});
