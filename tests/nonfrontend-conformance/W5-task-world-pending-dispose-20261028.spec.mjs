import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createNodeExecutionWorldBundle} from '../../src/tool/execution-world/ExecutionWorldBundle.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const gate = () => {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise, release};
};

for (const cut of ['pending', 'running']) {
  test(`W5 native world dispose drains task held at ${cut} snapshot receipt and cold reopen never replays`, async () => {
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, `task-world-${cut}-`));
    const stateDir = join(root, 'state');
    const filePath = join(stateDir, 'state.json');
    const entered = gate(), release = gate();
    const sessionId = `world-session-${cut}`;
    const spec = {command: 'exec sleep 60', cwd: root, sessionId, agentId: 'world-agent'};
    const snapshots = [];
    const signalCalls = [];
    const originalKill = process.kill;
    process.kill = function(pid, signal) {
      try {
        const result = Reflect.apply(originalKill, process, [pid, signal]);
        signalCalls.push({pid, signal: signal ?? 'SIGTERM', result, time: process.hrtime.bigint().toString()});
        return result;
      } catch (error) {
        signalCalls.push({pid, signal: signal ?? 'SIGTERM', code: error.code, time: process.hrtime.bigint().toString()});
        throw error;
      }
    };
    const originalWrite = JsonFileBackgroundTaskSnapshotStore.prototype.write;
    let held;
    let completed = 0;
    let closed = false;
    JsonFileBackgroundTaskSnapshotStore.prototype.write = async function(snapshot) {
      const result = await originalWrite.call(this, snapshot);
      if (snapshot.task.sessionId === sessionId) {
        snapshots.push(structuredClone(snapshot));
        if (!held && snapshot.task.status === cut) {
          held = structuredClone(snapshot);
          await writeFile(join(root, 'held-input.json'), JSON.stringify(held, null, 2) + '\n');
          entered.release();
          await release.promise;
        }
      }
      return result;
    };
    const world = createNodeExecutionWorldBundle({projectRoot: root, backgroundTaskStateDir: stateDir,
      sandboxMode: 'danger-full-access', onBackgroundTaskCompletion() { completed++; }});
    const starting = world.backgroundTasks.start(spec);
    let disposal;
    let primaryFailure;
    try {
      await entered.promise;
      assert.equal(held.task.status, cut);
      assert.equal(held.task.sessionId, sessionId);
      assert.equal(held.task.agentId, 'world-agent');
      if (cut === 'pending') assert.equal(held.task.pid, undefined);
      else {
        assert.ok(Number.isInteger(held.task.pid));
        process.kill(held.task.pid, 0);
        process.kill(-held.task.pid, 0);
      }
      const beforeDisk = await readFile(filePath).then(bytes => bytes, error => {
        assert.equal(error.code, 'ENOENT');
        return null;
      });
      if (beforeDisk) await writeFile(join(root, 'before-state.json'), beforeDisk);
      else await writeFile(join(root, 'before-state-absent.json'), JSON.stringify({absent: true}) + '\n');
      disposal = world.dispose();
      assert.equal(world.dispose(), disposal);
      const observed = disposal.then(() => { closed = true; });
      await assert.rejects(world.backgroundTasks.start({...spec, command: 'touch forbidden-late-child'}), /closed/);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(closed, false, 'World confirmation must wait the original held task receipt');
      assert.equal(completed, 0);
      const duringDisk = await readFile(filePath).catch(error => {
        assert.equal(error.code, 'ENOENT'); return null;
      });
      assert.equal(beforeDisk === null, duringDisk === null);
      if (beforeDisk) assert.ok(duringDisk.equals(beforeDisk));
      release.release();
      const admitted = await starting;
      await observed;
      assert.equal(closed, true);
      assert.equal(completed, 1);
      assert.equal(admitted.taskId, held.task.taskId);
      const disk = JSON.parse(await readFile(filePath, 'utf8'));
      assert.equal(disk.tasks.length, 1);
      const task = disk.tasks[0].task;
      assert.equal(task.taskId, held.task.taskId);
      assert.equal(task.sessionId, sessionId);
      assert.equal(task.agentId, 'world-agent');
      assert.equal(task.status, 'cancelled');
      const pids = [...new Set(snapshots.map(item => item.task.pid).filter(Number.isInteger))];
      assert.equal(pids.length, 1);
      for (const pid of pids) {
        assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
        assert.throws(() => process.kill(-pid, 0), {code: 'ESRCH'});
      }
      await assert.rejects(world.backgroundTasks.start(spec), /closed/);
      const worker = new URL('./W5-task-world-cold-worker-20261028.mjs', import.meta.url);
      const resultPath = join(root, 'cold.json');
      const child = spawn(process.execPath, [worker.pathname, stateDir, task.taskId, sessionId, resultPath],
        {env: {...process.env, NODE_OPTIONS: ''}, stdio: ['ignore', 'pipe', 'pipe']});
      let stdout = '', stderr = '';
      child.stdout.on('data', bytes => { stdout += bytes; });
      child.stderr.on('data', bytes => { stderr += bytes; });
      const exit = await new Promise(resolve => child.once('close', (exitCode, signal) => resolve({exitCode, signal})));
      await writeFile(join(root, 'cold-receipt.json'), JSON.stringify({pid: child.pid, ...exit, stdout, stderr}, null, 2) + '\n');
      assert.deepEqual(exit, {exitCode: 0, signal: null}, stderr);
      const cold = JSON.parse(await readFile(resultPath, 'utf8'));
      assert.notEqual(cold.pid, process.pid);
      assert.deepEqual([cold.starts, cold.completions, cold.writes, cold.bytesPreserved, cold.mtimePreserved], [0, 0, 0, true, true]);
      await writeFile(join(root, 'observations.json'), JSON.stringify({cut, root, spec, parentPid: process.pid,
        held, snapshots, admitted, finalTask: task, nativePids: pids, completed,
        originalReceiptHeldWorldConfirmation: true, lateStartsRefused: 2, signalCalls, cold}, null, 2) + '\n');
      console.log(JSON.stringify({cut, root, originalTaskId: task.taskId, nativePids: pids,
        completed, finalStatus: task.status, coldPid: child.pid, exit, wholeItemPassed: false}));
    } catch (error) {
      primaryFailure = error;
      const nativePids = [...new Set(snapshots.map(item => item.task.pid).filter(Number.isInteger))];
      const liveness = nativePids.map(pid => {
        const check = target => {
          try { process.kill(target, 0); return 'live'; }
          catch (caught) { return caught.code; }
        };
        return {pid, leader: check(pid), group: check(-pid)};
      });
      await writeFile(join(root, 'failure-observations.json'), JSON.stringify({cut, root, spec,
        parentPid: process.pid, held, snapshots, completed, worldConfirmed: closed,
        failure: {name: error.name, code: error.code, message: error.message, stack: error.stack}, liveness, signalCalls}, null, 2) + '\n');
      throw error;
    } finally {
      release.release();
      await starting.catch(() => undefined);
      try { await (disposal ?? world.dispose()); }
      catch (error) { if (!primaryFailure) throw error; }
      finally {
        JsonFileBackgroundTaskSnapshotStore.prototype.write = originalWrite;
        process.kill = originalKill;
        await writeFile(join(root, 'final-cleanup.json'), JSON.stringify({closed, completed, signalCalls,
          disk: JSON.parse(await readFile(filePath, 'utf8'))}, null, 2) + '\n');
      }
    }
  });
}
