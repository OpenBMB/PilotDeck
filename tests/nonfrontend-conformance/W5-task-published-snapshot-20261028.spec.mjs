import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {BackgroundTaskSnapshotRecoveryError, JsonFileBackgroundTaskSnapshotStore}
  from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

test('W5 native published task metadata separates admitted writes and stable publication identity', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-published-'));
  const filePath = path.join(root, 'state.json');
  const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
  const original = {task: {taskId: 'original-task', type: 'local_bash', kind: 'bash',
    command: 'not-executed', cwd: root, sessionId: 'original-session', agentId: 'original-agent',
    status: 'completed', exitCode: 0, startedAt: '2026-10-28T00:00:00.000Z',
    endedAt: '2026-10-28T00:00:01.000Z', completionStatusSentInAttachment: false,
    lastReportedTotalLines: 0, isBackgrounded: true, interrupted: false, outputBytes: 0},
  output: {totalBytes: 0, persisted: true}};
  const observations = {root, legacy: [], nativeRefusal: null};
  let release;
  const writeCurrent = store.writeCurrent.bind(store);
  try {
    assert.equal(store.readPublished(), undefined);
    assert.equal(fs.existsSync(filePath), false);
    await store.write(original);
    const first = store.readPublished();
    assert.match(first.snapshotId, /^[0-9a-f-]{36}$/);
    assert.deepEqual(first.tasks, [original]);
    const firstBytes = fs.readFileSync(filePath);
    const firstMtime = fs.statSync(filePath, {bigint: true}).mtimeNs;
    const callerCopy = store.readPublished();
    callerCopy.tasks[0].task.command = 'caller mutation'; callerCopy.snapshotId = 'caller mutation';
    assert.deepEqual(store.readPublished(), first);
    assert.deepEqual(fs.readFileSync(filePath), firstBytes);
    assert.equal(fs.statSync(filePath, {bigint: true}).mtimeNs, firstMtime);
    const changed = structuredClone(original); changed.task.lastReportedTotalLines = 1;
    const gate = new Promise(resolve => {release = resolve;});
    store.writeCurrent = async () => {await gate; return writeCurrent();};
    const pending = store.write(changed);
    assert.equal(store.load()[0].task.lastReportedTotalLines, 1);
    assert.deepEqual(store.readPublished(), first);
    release(); await pending; store.writeCurrent = writeCurrent;
    const second = store.readPublished();
    assert.notEqual(second.snapshotId, first.snapshotId);
    assert.equal(second.tasks[0].task.status, first.tasks[0].task.status);
    assert.equal(second.tasks[0].task.lastReportedTotalLines, 1);
    const fresh = new JsonFileBackgroundTaskSnapshotStore({filePath});
    assert.deepEqual(fresh.readPublished(), second);

    // Refuse the native rename while retaining the original published inode.
    const backup = path.join(root, 'original-published.json');
    fs.renameSync(filePath, backup); fs.mkdirSync(filePath);
    const refused = structuredClone(changed); refused.task.lastReportedTotalLines = 2;
    await assert.rejects(store.write(refused), error => {
      observations.nativeRefusal = {code: error.code, message: error.message};
      return ['EISDIR', 'EPERM', 'EEXIST'].includes(error.code);
    });
    await assert.rejects(store.flush());
    assert.throws(() => store.readPublished(), BackgroundTaskSnapshotRecoveryError);
    fs.rmdirSync(filePath); fs.renameSync(backup, filePath);
    assert.equal(store.load()[0].task.lastReportedTotalLines, 2);
    assert.deepEqual(store.readPublished(), second);
    assert.deepEqual(fresh.readPublished(), second);
    await store.write(refused); await store.flush();
    const third = fresh.readPublished();
    assert.notEqual(third.snapshotId, second.snapshotId);
    assert.equal(third.tasks[0].task.lastReportedTotalLines, 2);

    const legacyPath = path.join(root, 'legacy.json');
    const legacyBytes = JSON.stringify({version: 1, tasks: [original]});
    fs.writeFileSync(legacyPath, legacyBytes);
    const legacyMtime = fs.statSync(legacyPath, {bigint: true}).mtimeNs;
    const legacy = new JsonFileBackgroundTaskSnapshotStore({filePath: legacyPath});
    assert.deepEqual(legacy.load(), [original]);
    assert.deepEqual(legacy.readPublished(), {version: 1, tasks: [original]});
    assert.equal(fs.readFileSync(legacyPath, 'utf8'), legacyBytes);
    assert.equal(fs.statSync(legacyPath, {bigint: true}).mtimeNs, legacyMtime);
    for (const snapshotId of [null, 0, '', ' ']) {
      fs.writeFileSync(legacyPath, JSON.stringify({version: 1, snapshotId, tasks: [original]}));
      assert.throws(() => legacy.readPublished(), /invalid snapshotId/);
      assert.throws(() => new JsonFileBackgroundTaskSnapshotStore({filePath: legacyPath}), /invalid snapshotId/);
      observations.legacy.push({snapshotId, rejected: true});
    }
    Object.assign(observations, {first, second, third, sameStatusChangedPublication: true,
      admittedReadDistinct: true, failedPublicationNotExposed: true, freshReaderSeesLaterPublication: true,
      readOnlyBytesAndMtimePreserved: true, legacyUnchangedAndIdentityAbsent: true,
      boundary: 'Native metadata publication identity only. No task event history, output joint snapshot, task CAS/multiwriter, Gateway mapping, retention SLA or durable process receipt.'});
  } finally {
    release?.(); store.writeCurrent = writeCurrent;
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
  }
});
