import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNodeDetachedShellPort } from '../../src/tool/execution-world/DetachedShellPort.js';

test('W5 native task replacement retires old subscriptions and restores terminal output without completion replay', async () => {
  const root = process.env.W5_ARTIFACT_ROOT;
  assert.ok(root);
  const home = await mkdtemp(join(root, 'task-replacement-'));
  const filePath = join(home, 'tasks.json');
  const diskSpillDir = join(home, 'output');
  const nativeShell = createNodeDetachedShellPort();
  let starts = 0;
  const shell = { async start(input: Parameters<typeof nativeShell.start>[0]) {
    starts++;
    return nativeShell.start(input);
  } };
  const originalEvents: string[] = [];
  const retiredEvents: string[] = [];
  const original = new BackgroundTaskRuntime({ projectId: home, diskSpillDir, shell,
    snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath }),
    onCompletion(event) { originalEvents.push(event.taskId); } });
  const retired = original.subscribeCompletionEvents(event => retiredEvents.push(event.taskId));
  let replacement: BackgroundTaskRuntime | undefined;
  try {
    const first = await original.start({ command: 'printf original-output; sleep 0.1', cwd: home,
      sessionId: 'original-session', agentId: 'original-agent' });
    const settled = await original.waitFor(first.taskId);
    assert.equal(settled.status, 'completed');
    assert.deepEqual(originalEvents, [first.taskId]);
    assert.deepEqual(retiredEvents, [first.taskId]);
    assert.equal(retired.active, true);
    const disposal = original.dispose();
    assert.equal(original.dispose(), disposal);
    await disposal;
    assert.equal(retired.active, false);
    assert.throws(() => original.subscribeCompletionEvents(() => assert.fail('Disposed subscription')), /disposed/);
    await assert.rejects(original.start({ command: 'unexpected', cwd: home }), /disposed/);

    const before = await readFile(filePath);
    const beforeTime = (await stat(filePath, { bigint: true })).mtimeNs;
    const replacementEvents: string[] = [];
    replacement = new BackgroundTaskRuntime({ projectId: home, diskSpillDir, shell,
      snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath }) });
    const live = replacement.subscribeCompletionEvents(event => replacementEvents.push(event.taskId));
    assert.deepEqual(replacement.get(first.taskId), settled);
    assert.equal(replacement.getOutput(first.taskId, 0, 100).content, 'original-output');
    assert.equal((await replacement.wait(first.taskId))?.outcome, 'completed');
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(starts, 1);
    assert.deepEqual(replacementEvents, []);
    assert.ok((await readFile(filePath)).equals(before));
    assert.equal((await stat(filePath, { bigint: true })).mtimeNs, beforeTime);

    const second = await replacement.start({ command: 'printf replacement-output; sleep 0.1', cwd: home,
      sessionId: 'replacement-session', agentId: 'replacement-agent' });
    await replacement.waitFor(second.taskId);
    assert.notEqual(second.taskId, first.taskId);
    assert.equal(replacement.getOutput(second.taskId, 0, 100).content, 'replacement-output');
    assert.deepEqual(replacementEvents, [second.taskId]);
    assert.deepEqual(originalEvents, [first.taskId]);
    assert.deepEqual(retiredEvents, [first.taskId]);
    await replacement.dispose();
    assert.equal(live.active, false);
    assert.equal(starts, 2);
    const cold = new JsonFileBackgroundTaskSnapshotStore({ filePath }).load();
    assert.deepEqual(cold.map(item => [item.task.taskId, item.task.sessionId, item.task.status]),
      [[first.taskId, 'original-session', 'completed'], [second.taskId, 'replacement-session', 'completed']]);
    await writeFile(join(home, 'observations.json'), JSON.stringify({ starts, originalEvents, retiredEvents,
      replacementEvents, oldSubscriptionActive: retired.active, newSubscriptionActive: live.active,
      originalTaskId: first.taskId, replacementTaskId: second.taskId, cold, restoreReplayed: false,
      readOnlyRestoreBytesAndMtimePreserved: true }, null, 2) + '\n');
  } finally {
    await original.dispose();
    await replacement?.dispose();
  }
});
