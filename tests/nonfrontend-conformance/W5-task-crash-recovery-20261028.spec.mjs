import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function launch(file, args, home, name, ipc = false) {
  const child = spawn(process.execPath, [file, ...args], { env: process.env,
    stdio: ['ignore', 'pipe', 'pipe', ...(ipc ? ['ipc'] : [])] });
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
  return { child, exit };
}

for (const cut of ['before-write', 'after-write']) {
  test(`W5 task SIGKILL owner at terminal ${cut} restores original facts without replay`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-crash-'));
    const ownerFile = fileURLToPath(new URL('./fixtures/W5-task-crash-owner-20261028.mjs', import.meta.url));
    const owner = launch(ownerFile, [home, cut], home, 'owner', true);
    let cold;
    try {
      const observed = await Promise.race([
        new Promise(resolve => owner.child.once('message', resolve)),
        owner.exit.then(exit => assert.fail('Owner exited before terminal cut: ' + JSON.stringify(exit))),
      ]);
      assert.equal(observed.phase, 'terminal-cut');
      assert.equal(observed.pid, owner.child.pid);
      assert.deepEqual([observed.starts, observed.completions, observed.terminalWrites, observed.providerExited], [1, 0, 1, true]);
      const filePath = join(home, 'tasks.json');
      const before = JSON.parse(await readFile(filePath, 'utf8')).tasks;
      assert.equal(before.length, 1);
      assert.equal(before[0].task.taskId, observed.taskId);
      assert.equal(before[0].task.status, cut === 'after-write' ? 'completed' : 'running');
      assert.equal(owner.child.exitCode, null);
      assert.equal(owner.child.kill('SIGKILL'), true);
      const ownerExit = await owner.exit;
      assert.deepEqual(ownerExit, { code: null, signal: 'SIGKILL' });

      const coldFile = fileURLToPath(new URL('./fixtures/W5-task-cold-process-20261028.mjs', import.meta.url));
      cold = launch(coldFile, [home, observed.taskId, cut === 'after-write' ? 'completed' : 'unknown', String(process.pid)], home, 'cold');
      const coldExit = await cold.exit;
      assert.deepEqual(coldExit, { code: 0, signal: null });
      const restored = JSON.parse(await readFile(join(home, 'cold-observation.json'), 'utf8'));
      assert.equal(restored.pid, cold.child.pid);
      assert.notEqual(restored.pid, owner.child.pid);
      assert.deepEqual([restored.starts, restored.completions], [0, 0]);
      assert.equal(restored.output, 'task-output');
      await writeFile(join(home, 'crash-observation.json'), JSON.stringify({ cut,
        parentPid: process.pid, owner: observed, ownerExit, diskStatusBeforeCold: before[0].task.status,
        coldExit, cold: restored, gracefulOwnerDispose: false }, null, 2) + '\n');
    } finally {
      if (owner.child.exitCode === null && owner.child.signalCode === null) owner.child.kill('SIGKILL');
      await owner.exit;
      if (cold) {
        if (cold.child.exitCode === null && cold.child.signalCode === null) cold.child.kill('SIGKILL');
        await cold.exit;
      }
    }
  });
}
