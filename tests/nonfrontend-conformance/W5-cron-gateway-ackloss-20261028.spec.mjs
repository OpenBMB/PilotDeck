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
import { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.js';
import { RemoteGateway } from '../../src/gateway/client/RemoteGateway.js';

function launch(home, mode) {
  const file = fileURLToPath(new URL('./fixtures/W5-cron-gateway-ackloss-worker-20261028.mjs', import.meta.url));
  const child = spawn(process.execPath, [file, home, mode], { env: process.env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const messages = [];
  let stdout = '', stderr = '';
  child.on('message', message => messages.push(message));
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

test('W5 independent WebSocket Gateways retain committed Cron CAS after response loss and owner SIGKILL', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-gateway-ackloss-'));
  const projectKey = join(home, 'project');
  await mkdir(projectKey);
  await mkdir(join(home, 'projects', 'original'), { recursive: true });
  await writeFile(join(home, 'projects', 'original', '.cwd'), projectKey);
  await writeFile(join(home, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1,
    agent: { model: 'test/test', interactionProfile: 'headless' }, modules: { skills: { enabled: false } },
    extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const schedule = { type: 'once', runAt: '2099-01-01T00:00:00Z' };
  const seed = createCronManager({ pilotHome: home, config: defaultCronConfig(), uuid: () => 'original',
    logger: { info() {}, warn() {} } });
  let original;
  try { original = (await seed.createTask({ projectKey, message: 'seed', schedule })).task; }
  finally { await seed.stop(); }
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const store = new CronTaskStore(paths);
  const owner = launch(home, 'owner');
  let stale, ownerClient, staleClient, observed;
  try {
    const one = await owner.phase('ready');
    stale = launch(home, 'stale');
    const two = await stale.phase('ready');
    assert.notEqual(one.pid, two.pid);
    assert.deepEqual([one.revision, two.revision], [0, 0]);
    ownerClient = new GatewayWsClient({ url: one.wsUrl, token: one.token });
    staleClient = new GatewayWsClient({ url: two.wsUrl, token: two.token });
    await Promise.all([ownerClient.connect(), staleClient.connect()]);
    const ownerGateway = new RemoteGateway(ownerClient), staleGateway = new RemoteGateway(staleClient);
    let settled = false;
    observed = ownerGateway.cronUpdate({ projectKey, taskId: 'original', expectedRevision: 0,
      message: 'owner', schedule }).then(result => { settled = true; return { result }; },
      error => { settled = true; return { error }; });
    const suppressed = await owner.phase('response-suppressed');
    assert.equal(suppressed.frame.result.task.revision, 1);
    assert.equal(settled, false);
    const committed = JSON.parse(JSON.stringify(await store.getTask('original')));
    assert.deepEqual(committed, suppressed.frame.result.task);
    assert.equal(committed.taskId, original.taskId);
    assert.equal(committed.sessionKey, original.sessionKey);
    await withCronStoreLock(paths.rootDir, async () => undefined, 100);
    assert.equal(owner.child.kill('SIGKILL'), true);
    const ownerExit = await owner.exit;
    assert.deepEqual(ownerExit, { code: null, signal: 'SIGKILL' });
    const disconnected = await observed;
    assert.ok(disconnected.error instanceof Error);
    assert.match(disconnected.error.message, /WebSocket closed/);
    assert.equal(disconnected.result, undefined);
    const beforeRetry = await readFile(paths.tasksFile, 'utf8');
    const conflict = await staleGateway.cronUpdate({ projectKey, taskId: 'original', expectedRevision: 0,
      message: 'stale retry', schedule });
    assert.deepEqual(conflict, { updated: false, reason: 'conflict' });
    assert.equal(await readFile(paths.tasksFile, 'utf8'), beforeRetry);
    const listed = await staleGateway.cronList({ projectKey, includeHistory: true });
    assert.deepEqual(listed.tasks, [committed]);
    const successor = await staleGateway.cronUpdate({ projectKey, taskId: 'original', expectedRevision: 1,
      message: 'successor', schedule });
    assert.equal(successor.updated, true);
    assert.equal(successor.task.revision, 2);
    assert.equal(successor.task.sessionKey, original.sessionKey);
    staleClient.close();
    stale.child.send('stop');
    const done = await stale.phase('done');
    const staleExit = await stale.exit;
    assert.deepEqual(staleExit, { code: 0, signal: null });
    assert.deepEqual(done.final.tasks, [successor.task]);
    assert.deepEqual(done.final.recentRuns, []);
    assert.equal(done.dispatches, 0);
    const cold = JSON.parse(JSON.stringify(await new CronTaskStore(paths).getTask('original')));
    assert.deepEqual(cold, successor.task);
    assert.deepEqual(await new CronTaskStore(paths).listRuns(), []);
    await writeFile(join(home, 'gateway-ackloss-observation.json'), JSON.stringify({
      parentPid: process.pid, writerPids: [one.pid, two.pid], ownerExit, staleExit,
      suppressed, clientOutcome: { successObserved: false, error: disconnected.error.message },
      conflict, committed, successor, cold, staleShutdown: done,
      limits: 'Actual loopback WebSocket transport; controlled server sendText suppression after native update returns. No automatic retry, network partition, power-loss/fsync or mixed-version guarantee.',
    }, null, 2) + '\n');
  } finally {
    ownerClient?.close(); staleClient?.close();
    await owner.cleanup(); await stale?.cleanup();
    await observed;
  }
});
