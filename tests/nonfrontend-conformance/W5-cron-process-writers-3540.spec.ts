import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const workerName = process.env.W5_CRON_WRITER;
if (workerName) {
  const home = process.env.W5_WRITER_HOME!, projectKey = process.env.W5_WRITER_PROJECT!;
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const writer = store as unknown as { writeTaskFile(file: unknown): Promise<void> }, write = writer.writeTaskFile.bind(writer);
  writer.writeTaskFile = async file => {
    const release = once(process, 'message'); process.send!({ phase: 'held', pid: process.pid });
    await release; await write(file);
  };
  const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), store, skipToolCreation: true });
  try {
    const result = await runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: 0, message: workerName,
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    process.send!({ phase: 'committed', result, pid: process.pid });
  } finally { await runtime.stop(); process.disconnect!(); }
} else {
  const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
  test('W5 3540 independent Cron processes expose process local write serialization without distributed CAS', async t => {
    const home = await mkdtemp(join(root!, 'cron-process-writers-')), projectKey = join(home, 'project');
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), uuid: () => 'original', skipToolCreation: true });
    const { task } = await runtime.createTask({ message: 'before', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } }); await runtime.stop();
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), before = await readFile(paths.tasksFile, 'utf8');
    function launch(name: string) {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_CRON_WRITER: name, W5_WRITER_HOME: home, W5_WRITER_PROJECT: projectKey, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        env });
      let output = ''; child.stdout!.on('data', b => { output += b; }); child.stderr!.on('data', b => { output += b; });
      const exited = once(child, 'exit');
      const held = Promise.race([once(child, 'message'), exited.then(([code, signal]) => { throw new Error(`Writer exited before hold: ${code}/${signal} ${output}`); })]);
      return { child, exited, held, output: () => output };
    }
    const one = launch('first-process'), two = launch('second-process');
    try {
      const [[heldOne], [heldTwo]] = await Promise.all([one.held, two.held]);
      assert.equal(heldOne.phase, 'held'); assert.equal(heldTwo.phase, 'held'); assert.notEqual(heldOne.pid, heldTwo.pid);
      assert.equal(await readFile(paths.tasksFile, 'utf8'), before);
      const committedTwo = once(two.child, 'message'); two.child.send('release');
      const [second] = await committedTwo; assert.equal(second.phase, 'committed'); assert.equal(second.result.updated, true);
      assert.equal(second.result.task.revision, 1); assert.equal((await new CronTaskStore(paths).getTask('original'))?.message, 'second-process');
      const committedOne = once(one.child, 'message'); one.child.send('release');
      const [first] = await committedOne; assert.equal(first.phase, 'committed'); assert.equal(first.result.updated, true); assert.equal(first.result.task.revision, 1);
      for (const worker of [one, two]) { const [code, signal] = await worker.exited; assert.equal(code, 0, worker.output()); assert.equal(signal, null); }
      const final = await new CronTaskStore(paths).getTask('original');
      assert.equal(final?.revision, 1); assert.equal(final?.message, 'first-process'); assert.equal(final?.sessionKey, task.sessionKey);
      assert.equal(final?.taskId, task.taskId); assert.equal(final?.status, task.status);
      assert.deepEqual((await new CronTaskStore(paths).listTasks()).map(v => v.taskId), ['original']);
      t.diagnostic(JSON.stringify({ separatePids: [heldOne.pid, heldTwo.pid], bothUpdated: true, bothRevision: 1,
        lastReleasedWriter: final?.message, distributedCAS: 'NOT_PROVIDED', turnDispatches: 0 }));
    } finally {
      for (const worker of [one, two]) if (worker.child.exitCode === null && worker.child.signalCode === null) worker.child.kill('SIGTERM');
      await Promise.allSettled([one.exited, two.exited]);
    }
  });
}
