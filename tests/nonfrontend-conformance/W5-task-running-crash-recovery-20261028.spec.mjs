import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function launch(file, args, home, name, ipc = false) {
  const child = spawn(process.execPath, [file, ...args], { env: process.env,
    stdio: ['ignore', 'pipe', 'pipe', ...(ipc ? ['ipc'] : [])] });
  const messages = [];
  child.on('message', message => { messages.push(message); });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', bytes => { stdout += bytes; });
  child.stderr.on('data', bytes => { stderr += bytes; });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', async (code, signal) => {
      try {
        await writeFile(join(home, name + '-stdout.log'), stdout);
        await writeFile(join(home, name + '-stderr.log'), stderr);
        resolve({ code, signal });
      } catch (error) { reject(error); }
    });
  });
  return { child, exit, messages };
}

function isLive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

async function until(check, message) {
  const deadline = Date.now() + 5000;
  while (!await check()) {
    assert.ok(Date.now() < deadline, message);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

test('W5 task live native child survives owner SIGKILL while cold recovery stays unknown without replay or takeover', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-running-crash-'));
  const ownerFile = fileURLToPath(new URL('./fixtures/W5-task-running-crash-owner-20261028.mjs', import.meta.url));
  const owner = launch(ownerFile, [home], home, 'owner', true);
  let cold;
  let childPid;
  try {
    await until(() => {
      assert.equal(owner.child.exitCode, null);
      assert.equal(owner.child.signalCode, null);
      return owner.messages.some(message => message.phase === 'running-cut');
    }, 'Owner did not publish the live running observation');
    const observed = owner.messages.find(message => message.phase === 'running-cut');
    childPid = observed.childPid;
    assert.equal(observed.pid, owner.child.pid);
    assert.ok(Number.isInteger(childPid) && childPid > 0);
    assert.deepEqual([observed.starts, observed.completions, observed.providerExited], [1, 0, false]);
    const disk = JSON.parse(await readFile(join(home, 'tasks.json'), 'utf8')).tasks[0];
    assert.equal(disk.task.taskId, observed.taskId);
    assert.equal(disk.task.status, 'running');
    assert.equal(disk.task.pid, childPid);
    assert.equal(disk.output.totalBytes, 11);
    assert.equal(isLive(childPid), true);
    assert.equal(owner.child.kill('SIGKILL'), true);
    const ownerExit = await owner.exit;
    assert.deepEqual(ownerExit, { code: null, signal: 'SIGKILL' });
    const liveAfterOwnerKill = isLive(childPid);
    assert.equal(liveAfterOwnerKill, true);

    const coldFile = fileURLToPath(new URL('./fixtures/W5-task-cold-process-20261028.mjs', import.meta.url));
    cold = launch(coldFile, [home, observed.taskId, 'unknown', String(process.pid)], home, 'cold');
    const coldExit = await cold.exit;
    assert.deepEqual(coldExit, { code: 0, signal: null });
    const restored = JSON.parse(await readFile(join(home, 'cold-observation.json'), 'utf8'));
    assert.equal(restored.pid, cold.child.pid);
    assert.notEqual(restored.pid, owner.child.pid);
    assert.deepEqual([restored.starts, restored.completions], [0, 0]);
    assert.equal(restored.restored.status, 'unknown');
    assert.equal(restored.restored.pid, undefined);
    const liveAfterColdDispose = isLive(childPid);
    assert.equal(liveAfterColdDispose, true);
    await writeFile(join(home, 'release-child'), '');
    await until(() => !isLive(childPid), 'Fixture-owned native child did not exit after release');
    assert.equal(await readFile(join(home, 'child-released'), 'utf8'), '');
    await writeFile(join(home, 'running-crash-observation.json'), JSON.stringify({
      parentPid: process.pid, owner: observed, ownerExit, diskStatusBeforeCold: disk.task.status,
      coldExit, cold: restored, liveAfterOwnerKill, liveAfterColdDispose,
      fixtureReleasedChild: true, childLiveAfterFixtureRelease: isLive(childPid), gracefulOwnerDispose: false,
    }, null, 2) + '\n');
  } finally {
    await writeFile(join(home, 'release-child'), '');
    if (owner.child.exitCode === null && owner.child.signalCode === null) owner.child.kill('SIGKILL');
    await owner.exit;
    if (cold) {
      if (cold.child.exitCode === null && cold.child.signalCode === null) cold.child.kill('SIGKILL');
      await cold.exit;
    }
    childPid ??= owner.messages.find(message => message.phase === 'provider-started')?.childPid;
    if (childPid) await until(() => !isLive(childPid), 'Fixture cleanup left its native child running');
  }
});
