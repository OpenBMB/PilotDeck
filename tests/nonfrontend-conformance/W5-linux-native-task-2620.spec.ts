import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNodeExecutionWorldBundle } from '../../src/tool/execution-world/ExecutionWorldBundle.js';

assert.equal(process.platform, 'linux');
const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
const command = (script: string) => 'exec ' + quote(process.execPath) + ' -e ' + quote(script);
const worldOptions = (projectRoot: string) => ({ projectRoot, projectId: projectRoot, sandboxMode: 'danger-full-access' as const });
const live = (pid: number) => {
  try { const stat = readFileSync('/proc/' + pid + '/stat', 'utf8'); return !stat.slice(stat.lastIndexOf(')') + 2).startsWith('Z '); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
};

test('W5 2620 Linux native execution world task completes and cold snapshot preserves output without replay', async () => {
  const home = await mkdtemp(join(root!, 'native-task-complete-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const completions: unknown[] = [];
  const world = createNodeExecutionWorldBundle({ ...worldOptions(projectRoot), onBackgroundTaskCompletion: event => { completions.push(event); } });
  let taskId = '', pid = 0;
  try {
    const started = await world.backgroundTasks.start({ command: command('process.stdout.write("W5_LINUX_TASK_OK\\n")'),
      cwd: projectRoot, sessionId: 'linux-session', agentId: 'linux-agent' });
    taskId = started.taskId; pid = started.pid!; assert.ok(pid > 1);
    const result = await world.backgroundTasks.wait(taskId);
    assert.equal(result?.task.status, 'completed'); assert.equal(result?.task.exitCode, 0);
    assert.equal(result?.task.sessionId, 'linux-session'); assert.equal(result?.task.agentId, 'linux-agent');
    assert.equal(world.backgroundTasks.getOutput(taskId, 0).content, 'W5_LINUX_TASK_OK\n');
    assert.equal(live(pid), false); assert.equal(completions.length, 1);
    const stopping = world.dispose(); assert.equal(world.dispose(), stopping); await stopping;
  } finally { await world.dispose(); }
  const snapshotPath = join(projectRoot, '.pilotdeck/background-tasks/state.json'), before = await readFile(snapshotPath);
  const cold = createNodeExecutionWorldBundle({ ...worldOptions(projectRoot), onBackgroundTaskCompletion() { assert.fail('Cold completed task must not emit'); } });
  try {
    assert.equal(cold.backgroundTasks.get(taskId)?.status, 'completed');
    assert.equal(cold.backgroundTasks.getOutput(taskId, 0).content, 'W5_LINUX_TASK_OK\n');
    assert.equal((await cold.backgroundTasks.wait(taskId))?.outcome, 'completed');
    assert.equal(live(pid), false); assert.equal(completions.length, 1);
    assert.ok((await readFile(snapshotPath)).equals(before));
  } finally { await cold.dispose(); }
  assert.ok((await readFile(snapshotPath)).equals(before));
});

test('W5 2620 Linux native public task selection and stop escalate resistant child while owner disposal drains sibling', async () => {
  const home = await mkdtemp(join(root!, 'native-task-stop-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const world = createNodeExecutionWorldBundle(worldOptions(projectRoot));
  const ready = async (id: string) => {
    const deadline = Date.now() + 4000;
    while (!world.backgroundTasks.getOutput(id, 0).content.includes('READY')) {
      assert.ok(Date.now() < deadline, 'Native child readiness deadline');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  };
  let stoppedId = '', siblingId = '', stoppedPid = 0, siblingPid = 0;
  try {
    const stopped = await world.backgroundTasks.start({ command: command('process.on("SIGTERM",()=>{});console.log("READY");setInterval(()=>{},1000)'),
      cwd: projectRoot, sessionId: 'owned-session', agentId: 'target' });
    const sibling = await world.backgroundTasks.start({ command: command('console.log("READY");setInterval(()=>{},1000)'),
      cwd: projectRoot, sessionId: 'sibling-session', agentId: 'other' });
    stoppedId = stopped.taskId; siblingId = sibling.taskId; stoppedPid = stopped.pid!; siblingPid = sibling.pid!;
    await ready(stoppedId); await ready(siblingId); assert.equal(live(stoppedPid), true); assert.equal(live(siblingPid), true);
    const selected = world.backgroundTasks.list({ agentId: 'target' });
    assert.deepEqual(selected.map(task => task.taskId), [stoppedId]);
    await Promise.all(selected.map(task => world.backgroundTasks.stop(task.taskId, { graceMs: 30 })));
    const result = await world.backgroundTasks.wait(stoppedId);
    assert.equal(result?.task.status, 'cancelled'); assert.equal(result?.task.interrupted, true);
    assert.equal(live(stoppedPid), false); assert.equal(live(siblingPid), true);
    assert.equal(world.backgroundTasks.get(siblingId)?.status, 'running');
    const stopping = world.dispose(); assert.equal(world.dispose(), stopping); await stopping;
    assert.equal(live(siblingPid), false);
    await assert.rejects(world.backgroundTasks.start({ command: 'never-run', cwd: projectRoot }), /closed/);
    const snapshotPath = join(projectRoot, '.pilotdeck/background-tasks/state.json'); assert.equal(existsSync(snapshotPath), true);
    const records = JSON.parse(await readFile(snapshotPath, 'utf8')).tasks;
    assert.deepEqual(records.map((row: { task: { status: string } }) => row.task.status), ['cancelled', 'cancelled']);
    assert.deepEqual(records.map((row: { task: { taskId: string } }) => row.task.taskId), [stoppedId, siblingId]);
  } finally { await world.dispose(); }
});
