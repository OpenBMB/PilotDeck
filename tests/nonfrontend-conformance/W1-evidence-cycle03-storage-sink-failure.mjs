import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import test from 'node:test';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.js';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.ts';

test('W1 cycle03 selected storage preserves original append refusal when its observation sink also refuses', async t => {
  const original = new Error('cycle03 original backend append refused');
  const observed = [];
  const calls = {create: 0, append: 0, close: 0, load: 0, checkpointSave: 0};
  const attempted = [];
  let enterAppend;
  let refuseAppend;
  const appendEntered = new Promise(resolve => { enterAppend = resolve; });
  const appendRelease = new Promise(resolve => { refuseAppend = resolve; });
  const observation = new RuntimeObservation({projectId: 'cycle03-trusted-project',
    actorId: 'cycle03-trusted-actor', traceId: 'cycle03-storage-root'}, {
    emit(record) {
      observed.push(structuredClone(record));
      throw new Error('cycle03 observation sink refused');
    },
  });
  const storage = createAgentProjectSessionStorage({
    projectRoot: '/cycle03-controlled-project', pilotHome: '/cycle03-controlled-home',
    sessionId: 'cycle03-storage-session', observation,
    storageProvider: {create(input) {
      calls.create++;
      assert.equal(input.sessionId, 'cycle03-storage-session');
      return {persistence: {
        async load() { calls.load++; return {entries: [], diagnostics: []}; },
        async append(entry) {
          calls.append++;
          attempted.push(structuredClone(entry));
          enterAppend();
          await appendRelease;
          throw original;
        },
        async flush() {},
        async close() { calls.close++; },
      }, projectionCheckpointStore: {
        async load() { return undefined; },
        async save() { calls.checkpointSave++; },
      }};
    }},
  });
  const operation = new RuntimeObservation({traceId: 'cycle03-original-trace', spanId: 'cycle03-original-span',
    projectId: 'untrusted-current-project', actorId: 'untrusted-current-actor',
    operationId: 'cycle03-original-operation', requestId: 'cycle03-original-request'});
  const append = operation.run(() => storage.transcript.recordSessionMetadata(
    'cycle03-storage-session', 'cycle03-original-turn', {title: 'cycle03 original input'}));
  const appendRejected = assert.rejects(append, error => error === original);
  await appendEntered;
  const firstDispose = storage.dispose();
  const secondDispose = storage.dispose();
  assert.equal(firstDispose, secondDispose);
  const disposalRejected = assert.rejects(firstDispose,
    error => error instanceof AggregateError && error.errors.includes(original));
  assert.equal(calls.close, 0);
  refuseAppend();
  await appendRejected;
  await disposalRejected;
  const afterFailure = await storage.transcript.queryCommitEntries('cycle03-original-operation');
  assert.deepEqual(afterFailure, []);
  assert.deepEqual(storage.events.snapshotState(), {sequence: 0, lastEntryId: null});
  assert.equal(calls.append, 1);
  assert.equal(calls.checkpointSave, 0);
  const appendRecord = observed.find(record => record.data.entityChange.action === 'append');
  assert.ok(appendRecord);
  assert.equal(appendRecord.data.entityChange.phase, 'result_unknown');
  assert.equal(appendRecord.data.entityChange.reason, 'append_unconfirmed');
  assert.equal(appendRecord.correlation.traceId, 'cycle03-original-trace');
  assert.equal(appendRecord.correlation.operationId, 'cycle03-original-operation');
  assert.equal(appendRecord.correlation.requestId, 'cycle03-original-request');
  assert.equal(appendRecord.correlation.sessionId, 'cycle03-storage-session');
  assert.equal(appendRecord.correlation.projectId, 'cycle03-trusted-project');
  assert.equal(appendRecord.correlation.actorId, 'cycle03-trusted-actor');
  assert.equal(attempted[0].sessionId, 'cycle03-storage-session');
  assert.equal(attempted[0].turnId, 'cycle03-original-turn');
  assert.equal(calls.close, 1);
  assert.equal(calls.append, 1);
  assert.equal(calls.create, 1);
  assert.equal(observed.some(record => record.data.entityChange.action === 'dispose'
    && record.data.entityChange.phase === 'confirmed'), false);
  assert.equal(new Set(observed.map(record => record.producerId)).size, 1);
  assert.deepEqual(observed.map(record => record.producerSequence), observed.map((_, index) => index + 1));
  assert.equal(observation.droppedRecords, observed.length);
  if (process.env.W1_CYCLE03_FACTS) await writeFile(process.env.W1_CYCLE03_FACTS, JSON.stringify({
    assertion: t.name, calls, attempted, observed, droppedRecords: observation.droppedRecords,
    originalFailurePreserved: true, repeatedDisposeShared: true, afterFailure,
    scope: 'Controlled selected backend through actual ProjectSessionStorage; refusing best-effort sink only',
  }, null, 2) + '\n');
});
