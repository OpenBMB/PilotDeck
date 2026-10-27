import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { withCronStoreLock } from '../../src/cron/storage/CronStoreLock.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const schedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const mode = process.env.W5_GATEWAY_CAS_MODE;
if (mode) {
  const home = process.env.W5_GATEWAY_CAS_HOME!, projectKey = join(home, 'project');
  const native = createNativeCronProjectStorageProvider();
  let hold = false, submits = 0, created = 0;
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() },
    cronLogger: { info() {}, warn() {} }, cronStorageProvider: { ...native, create(input) {
      created++;
      const storage = native.create(input);
      const internal = storage.taskStore as unknown as { writeTaskFile(file: unknown): Promise<void> };
      const write = internal.writeTaskFile.bind(internal);
      internal.writeTaskFile = async file => {
        if (mode === 'winner' && hold) {
          hold = false;
          const release = once(process, 'message'); process.send!({ phase: 'held', pid: process.pid });
          await release;
        }
        await write(file);
      };
      return storage;
    } } });
  const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
    ...bundle.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) });
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn() { submits++; assert.fail('Future task must not execute'); },
    async abortTurn() { assert.fail('No active run'); }, async closeSession() {},
  } });
  try {
    await local.ready; await bundle.start();
    const listed = await local.gateway.cronList({ projectKey, includeHistory: true });
    assert.equal(listed.tasks.length, 1); assert.equal(listed.tasks[0].revision, 0);
    const go = once(process, 'message'); process.send!({ phase: 'ready', pid: process.pid, created });
    await go; hold = true; process.send!({ phase: 'attempting' });
    const result = await local.gateway.cronUpdate({ projectKey, taskId: 'original', expectedRevision: 0, message: mode, schedule });
    const after = await local.gateway.cronList({ projectKey, includeHistory: true });
    await bundle.stop(); await local.dispose();
    process.send!({ phase: 'done', result, tasks: after.tasks, history: after.recentRuns, submits, created });
  } finally { await bundle.stop(); await local.dispose(); process.disconnect!(); }
} else {
  test('W5 independent local Gateways preserve public Cron expectedRevision across native process writers', async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'gateway-process-cas-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey);
    await mkdir(join(home, 'projects', 'original'), { recursive: true });
    await writeFile(join(home, 'projects', 'original', '.cwd'), projectKey);
    await writeFile(join(home, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1,
      agent: { model: 'test/test', interactionProfile: 'headless' }, modules: { skills: { enabled: false } },
      extension: { builtinPluginsEnabled: { funasr: false } },
      model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
    const initial = createCronManager({ pilotHome: home, config: defaultCronConfig(), uuid: () => 'original', logger: { info() {}, warn() {} } });
    try { assert.equal((await initial.createTask({ projectKey, message: 'before', schedule })).task.taskId, 'original'); }
    finally { await initial.stop(); }
    const paths = resolveCronPaths({ pilotHome: home, projectKey });
    function launch(worker: string) {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_GATEWAY_CAS_MODE: worker, W5_GATEWAY_CAS_HOME: home, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const messages: any[] = []; let output = '';
      child.stdout!.on('data', data => { output += data; }); child.stderr!.on('data', data => { output += data; });
      child.on('message', message => messages.push(message)); const exited = once(child, 'exit');
      return { child, messages, async phase(name: string) {
        for (let i = 0; i < 1000; i++) {
          const found = messages.find(message => message.phase === name); if (found) return found;
          if (child.exitCode !== null || child.signalCode !== null) throw new Error('Worker exited: ' + output);
          await delay(10);
        }
        throw new Error('Worker phase timeout: ' + name + '\n' + output);
      }, async finish() { assert.deepEqual(await exited, [0, null], output); }, async cleanup() {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await exited; await writeFile(join(home, worker + '.log'), output);
      } };
    }
    const winner = launch('winner');
    let loser: ReturnType<typeof launch> | undefined;
    try {
      const winnerReady = await winner.phase('ready');
      loser = launch('loser');
      const ready = [winnerReady, await loser.phase('ready')];
      assert.notEqual(ready[0].pid, ready[1].pid); assert.ok(ready.every(value => value.created === 1));
      winner.child.send('go'); await winner.phase('held');
      loser.child.send('go'); await loser.phase('attempting');
      await assert.rejects(withCronStoreLock(paths.rootDir, async () => assert.fail('Live owner stolen'), 100), /Timed out waiting/);
      assert.equal(loser.messages.some(message => message.phase === 'done'), false);
      assert.equal((await new CronTaskStore(paths).getTask('original'))?.revision, 0);
      winner.child.send('release');
      const won = await winner.phase('done'), lost = await loser.phase('done');
      assert.equal(won.result.updated, true); assert.deepEqual(lost.result, { updated: false, reason: 'conflict' });
      for (const result of [won, lost]) {
        assert.equal(result.tasks[0].revision, 1); assert.equal(result.tasks[0].message, 'winner');
        assert.deepEqual(result.history, []); assert.equal(result.submits, 0); assert.equal(result.created, 1);
      }
      await winner.finish(); await loser.finish();
      const cold = await new CronTaskStore(paths).getTask('original');
      assert.equal(cold?.revision, 1); assert.equal(cold?.message, 'winner');
      assert.deepEqual(await new CronTaskStore(paths).listRuns(), []);
      t.diagnostic(JSON.stringify({ pids: ready.map(value => value.pid), publicGateway: true, winner: true,
        loser: lost.result.reason, coldRevision: cold.revision, submits: 0, workersExited: 2 }));
    } finally { await winner.cleanup(); await loser?.cleanup(); }
  });
}
