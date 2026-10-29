import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createNodeExecutionWorldBundle} from '../../src/tool/execution-world/ExecutionWorldBundle.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.js';
import {nodeProjectSessionForkPort} from '../../src/session/fork/NodeProjectSessionForkPort.js';

test('W5 native session fork leaves the project task owner live and target task identities independent', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-fork-boundary-'));
  const stateDir = join(root, '.pilotdeck', 'background-tasks');
  const stateFile = join(stateDir, 'state.json');
  const sourceId = 'task-source-session', targetId = 'task-target-session';
  const sourceStorage = createAgentProjectSessionStorage({
    projectRoot: root, pilotHome: root, sessionId: sourceId,
  });
  let targetStorage, world;
  const completions = [];
  try {
    await sourceStorage.restore();
    await sourceStorage.transcript.recordSessionMetadata(sourceId, 'source-cut', {title: 'source'});
    const entries = (await sourceStorage.events.read()).entries;
    const sourcePosition = {entryId: entries[0].entryId, sequence: entries[0].sequence};
    world = createNodeExecutionWorldBundle({projectRoot: root, projectId: root,
      sandboxMode: 'danger-full-access',
      onBackgroundTaskCompletion(event) { completions.push(structuredClone(event)); }});
    const tasks = world.backgroundTasks;
    const source = await tasks.start({command: 'exec sleep 60', cwd: root,
      sessionId: sourceId, agentId: 'source-agent'});
    assert.equal(source.status, 'running');
    assert.ok(Number.isInteger(source.pid));
    process.kill(source.pid, 0);
    process.kill(-source.pid, 0);
    const stateBytes = await readFile(stateFile);
    const stateMtime = (await stat(stateFile, {bigint: true})).mtimeNs;
    const transcriptBytes = await readFile(sourceStorage.transcriptPath);
    const before = new JsonFileBackgroundTaskSnapshotStore({filePath: stateFile}).readPublished();
    assert.equal(before.tasks.length, 1);
    assert.equal(before.tasks[0].task.taskId, source.taskId);
    assert.equal(before.tasks[0].task.sessionId, sourceId);
    await writeFile(join(root, 'source-state-before-fork.json'), stateBytes);

    const result = await nodeProjectSessionForkPort.fork({projectRoot: root, pilotHome: root,
      sourceSessionId: sourceId, targetSessionId: targetId, sourcePosition,
      entries: entries.map(entry => ({...entry, sessionId: targetId}))});
    assert.deepEqual(result.recovery.world,
      {status: 'unavailable', reason: 'execution_state_unavailable'});
    assert.deepEqual(result.recovery.history, {status: 'restored', ...sourcePosition});
    assert.ok((await readFile(stateFile)).equals(stateBytes));
    assert.equal((await stat(stateFile, {bigint: true})).mtimeNs, stateMtime);
    assert.ok((await readFile(sourceStorage.transcriptPath)).equals(transcriptBytes));
    assert.deepEqual(await readdir(join(sourceStorage.chatDir, targetId)), []);
    assert.equal(new JsonFileBackgroundTaskSnapshotStore({filePath: stateFile}).readPublished().snapshotId,
      before.snapshotId);
    assert.equal(tasks.get(source.taskId, {sessionId: sourceId}).status, 'running');
    assert.equal(tasks.get(source.taskId, {sessionId: targetId}), undefined);
    assert.deepEqual(tasks.list(undefined, {sessionId: targetId}), []);
    assert.equal(await tasks.wait(source.taskId, {}, {sessionId: targetId}), undefined);
    assert.throws(() => tasks.getOutput(source.taskId, 0, 10, {sessionId: targetId}), /Unknown taskId/);
    await assert.rejects(tasks.stop(source.taskId, {graceMs: 50}, {sessionId: targetId}), /Unknown taskId/);
    process.kill(source.pid, 0);
    process.kill(-source.pid, 0);
    assert.deepEqual(completions, []);

    targetStorage = createAgentProjectSessionStorage({
      projectRoot: root, pilotHome: root, sessionId: targetId,
    });
    await targetStorage.restore();
    await targetStorage.transcript.recordSessionMetadata(targetId, 'target-write', {title: 'independent'});
    assert.ok((await readFile(sourceStorage.transcriptPath)).equals(transcriptBytes));
    const targetEntries = (await targetStorage.events.read()).entries;
    assert.ok(targetEntries.length > entries.length);
    assert.ok(targetEntries.every(entry => entry.sessionId === targetId));
    const target = await tasks.start({command: 'printf target-output', cwd: root,
      sessionId: targetId, agentId: 'target-agent'});
    assert.notEqual(target.taskId, source.taskId);
    const waited = await tasks.wait(target.taskId, {timeoutMs: 5000}, {sessionId: targetId});
    assert.equal(waited.outcome, 'completed');
    assert.equal(waited.task.status, 'completed');
    assert.equal(tasks.getOutput(target.taskId, 0, 100, {sessionId: targetId}).content, 'target-output');
    assert.equal(tasks.get(target.taskId, {sessionId: sourceId}), undefined);
    assert.equal(tasks.get(source.taskId, {sessionId: sourceId}).status, 'running');
    process.kill(source.pid, 0);
    const afterTarget = new JsonFileBackgroundTaskSnapshotStore({filePath: stateFile}).readPublished();
    assert.equal(afterTarget.tasks.length, 2);
    assert.equal(afterTarget.tasks.find(entry => entry.task.taskId === source.taskId).task.status, 'running');
    assert.equal(afterTarget.tasks.find(entry => entry.task.taskId === target.taskId).task.sessionId, targetId);
    assert.equal(completions.filter(event => event.taskId === target.taskId).length, 1);
    assert.equal(completions.filter(event => event.taskId === source.taskId).length, 0);

    await tasks.stop(source.taskId, {graceMs: 50}, {sessionId: sourceId});
    await world.dispose();
    assert.throws(() => process.kill(source.pid, 0), {code: 'ESRCH'});
    assert.throws(() => process.kill(-source.pid, 0), {code: 'ESRCH'});
    assert.equal(completions.filter(event => event.taskId === source.taskId).length, 1);
    const final = new JsonFileBackgroundTaskSnapshotStore({filePath: stateFile}).readPublished();
    assert.equal(final.tasks.length, 2);
    assert.equal(final.tasks.find(entry => entry.task.taskId === source.taskId).task.sessionId, sourceId);
    assert.equal(final.tasks.find(entry => entry.task.taskId === source.taskId).task.status, 'cancelled');
    assert.equal(final.tasks.find(entry => entry.task.taskId === target.taskId).task.status, 'completed');
    await writeFile(join(root, 'observations.json'), JSON.stringify({root, processId: process.pid,
      source, target, sourcePosition, forkResult: result, before, afterTarget, final,
      taskStateBytesAndMtimePreservedAcrossFork: true, sourceTranscriptPreserved: true,
      targetAuxiliaryNames: [], targetCannotControlSourceTask: true,
      sourceLiveUntilExplicitOwnerStop: true, completions,
      noLiveLeaseCopy: true, noWorldRecoveryClaim: true, noTaskExportImplemented: true}, null, 2));
    console.log(JSON.stringify({root, sourceTaskId: source.taskId, targetTaskId: target.taskId,
      sourcePid: source.pid, forkWorld: result.recovery.world, taskMetadataUntouchedByFork: true}));
  } finally {
    await world?.dispose();
    await targetStorage?.dispose();
    await sourceStorage.dispose();
  }
});
