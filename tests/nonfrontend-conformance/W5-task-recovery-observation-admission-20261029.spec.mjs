import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.js';

const snapshot = (taskId, status, cwd) => ({
  task: {taskId, type: 'local_bash', kind: 'bash', command: 'never-replay', cwd,
    sessionId: 'original-session', agentId: 'original-agent', status, pid: 12345,
    startedAt: '2026-10-28T00:00:00.000Z', completionStatusSentInAttachment: false,
    lastReportedTotalLines: 2, isBackgrounded: true, interrupted: false, outputBytes: 4},
  output: {totalBytes: 4, confirmedBytes: 4, persisted: true},
});

for (const mode of ['observation', 'fallback']) {
  test(`W5 recovery ${mode} sink publishes restored tasks only after complete output admission`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `task-recovery-sink-${mode}-`));
    const cases = [];
    for (const status of ['pending', 'running']) {
      for (const invalid of ['missing', 'short', 'deficit']) {
        cases.push({name: `${status}-${invalid}`, statuses: [status, 'completed'], invalid});
      }
    }
    cases.push({name: 'all-valid', statuses: ['pending', 'running', 'completed']});
    const observations = [];
    for (const entry of cases) {
      const home = path.join(root, entry.name), output = path.join(home, 'output');
      fs.mkdirSync(output, {recursive: true});
      const filePath = path.join(home, 'tasks.json');
      const originals = entry.statuses.map((status, index) => snapshot(`task-${index}`, status, home));
      if (entry.invalid === 'deficit') originals[1].output.confirmedBytes = 2;
      fs.writeFileSync(filePath, JSON.stringify({version: 1, snapshotId: 'original-publication', tasks: originals}));
      for (const [index, value] of originals.entries()) {
        if (index === 1 && entry.invalid === 'missing') continue;
        fs.writeFileSync(path.join(output, `${value.task.taskId}.log`),
          index === 1 && entry.invalid === 'short' ? 'bad' : 'good');
      }
      const before = fs.readFileSync(filePath), mtime = fs.statSync(filePath, {bigint: true}).mtimeNs;
      const store = new JsonFileBackgroundTaskSnapshotStore({filePath}), writes = [], records = [];
      const nativeWrite = store.write.bind(store);
      store.write = async value => { writes.push(structuredClone(value)); await nativeWrite(value); };
      const sink = {emit(record) { records.push(structuredClone(record)); }};
      const configured = mode === 'observation'
        ? {observation: new RuntimeObservation({projectId: home, operationId: 'recovery-operation'}, sink)}
        : {entityObservationSink: sink};
      let starts = 0, completions = 0, runtime, failure;
      try {
        runtime = new BackgroundTaskRuntime({projectId: home, snapshotStore: store, diskSpillDir: output,
          ...configured,
          shell: {async start() { starts++; assert.fail('Recovery cannot start a child'); }},
          onCompletion() { completions++; }});
      } catch (error) { failure = error; }
      try {
        await store.flush();
        if (entry.invalid) {
          assert.ok(failure);
          assert.match(failure.message, entry.invalid === 'missing' ? /Could not restore task output/ :
            entry.invalid === 'short' ? /has 3 bytes; expected 4/ : /does not confirm the complete spill prefix/);
          assert.equal(runtime, undefined);
          assert.deepEqual(records, [], 'Refused constructor must not publish an earlier restored task');
          assert.deepEqual(writes, []);
          assert.ok(fs.readFileSync(filePath).equals(before));
          assert.equal(fs.statSync(filePath, {bigint: true}).mtimeNs, mtime);
          assert.deepEqual(store.load().map(value => value.task.status), entry.statuses);
          assert.deepEqual(store.readPublished().tasks.map(value => value.task.status), entry.statuses);
        } else {
          assert.equal(failure, undefined);
          assert.deepEqual(runtime.list().map(value => value.status), ['unknown', 'unknown', 'completed']);
          assert.deepEqual(records.map(record => record.data.entityChange.entity.id), ['task-0', 'task-1', 'task-2']);
          assert.deepEqual(records.map(record => record.data.entityChange.action), ['restored', 'restored', 'restored']);
          assert.deepEqual(records.map(record => record.data.entityChange.phase), ['result_unknown', 'result_unknown', 'confirmed']);
          assert.equal(new Set(records.map(record => record.eventId)).size, 3);
          for (const record of records) {
            assert.equal(record.kind, 'lifecycle'); assert.equal(record.name, 'task.changed');
            assert.equal(record.correlation.projectId, home);
            assert.equal(record.correlation.sessionId, 'original-session');
            assert.deepEqual(record.data.entityChange.entity,
              {type: 'task', id: record.data.entityChange.entity.id, owner: 'background-task', scope: 'session'});
            assert.equal(record.data.entityChange.receiptId, undefined);
            assert.equal(record.data.entityChange.afterRevision, undefined);
            assert.equal(record.correlation.operationId, mode === 'observation' ? 'recovery-operation' : undefined);
          }
          assert.deepEqual(writes.map(value => value.task.taskId), ['task-0', 'task-1']);
          assert.deepEqual(store.readPublished().tasks.map(value => value.task.status), ['unknown', 'unknown', 'completed']);
          for (const value of originals) {
            assert.equal(runtime.get(value.task.taskId).agentId, 'original-agent');
            assert.equal(runtime.getOutput(value.task.taskId, 0).content, 'good');
          }
        }
        assert.deepEqual({starts, completions}, {starts: 0, completions: 0});
        observations.push({mode, name: entry.name, filePath, inputStatuses: entry.statuses,
          error: failure?.message ?? null, records, writes, starts, completions,
          refusedBytesPreserved: entry.invalid ? fs.readFileSync(filePath).equals(before) : null,
          refusedMtimePreserved: entry.invalid ? fs.statSync(filePath, {bigint: true}).mtimeNs === mtime : null});
        fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      } finally { await runtime?.dispose(); }
    }
    assert.equal(observations.length, 7);
    console.log(JSON.stringify({mode, root, refusalScenes: 6, refusedEmissions: 0, validRestoredRecords: 3}));
  });
}
