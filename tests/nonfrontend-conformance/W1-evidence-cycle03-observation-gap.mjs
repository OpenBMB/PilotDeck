import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import test from 'node:test';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import {RuntimeEntityStore} from '../../src/agent/runtime/observation/EntityTracking.ts';

test('W1 cycle03 one producer reports a dropped mutation without inventing confirmation after scope reentry', async t => {
  const store = new RuntimeEntityStore();
  const emitted = [];
  let rejectFirst = true;
  const originalFailure = new Error('cycle03 original sink refusal');
  const sink = {emit(record) {
    emitted.push(structuredClone(record));
    if (rejectFirst) { rejectFirst = false; throw originalFailure; }
    store.emit(record);
  }};
  const observation = new RuntimeObservation({traceId: 'cycle03-trace', spanId: 'cycle03-root',
    projectId: 'cycle03-project', sessionId: 'cycle03-session', operationId: 'cycle03-owner'}, sink);
  const change = phase => ({entityChange: {entity: {type: 'cycle03.item', id: 'original-item',
    owner: 'cycle03-owner', scope: 'operation'}, action: 'change', phase}});
  const child = observation.child({operationId: 'cycle03-original-operation'});
  let effects = 0;
  const businessResult = {receiptId: 'cycle03-original-receipt'};
  const result = await child.run(async () => {
    assert.equal(RuntimeObservation.current(), child);
    child.record('mutation', 'cycle03.original.started', change('started'));
    await Promise.resolve();
    effects++;
    child.record('mutation', 'cycle03.original.failed-observation', change('result_unknown'));
    return businessResult;
  });
  assert.equal(result, businessResult);
  assert.equal(RuntimeObservation.current(), undefined);
  assert.equal(effects, 1);
  assert.equal(observation.droppedRecords, 1);
  assert.equal(child.droppedRecords, 1);
  assert.equal(emitted.length, 2);
  assert.equal(emitted[0].producerId, emitted[1].producerId);
  assert.deepEqual(emitted.map(record => record.producerSequence), [1, 2]);
  for (const record of emitted) {
    assert.equal(record.correlation.traceId, 'cycle03-trace');
    assert.equal(record.correlation.parentSpanId, 'cycle03-root');
    assert.equal(record.correlation.operationId, 'cycle03-original-operation');
    assert.equal(record.correlation.sessionId, 'cycle03-session');
  }
  const query = {projectId: 'cycle03-project', sessionId: 'cycle03-session'};
  const first = store.query(query);
  assert.equal(first.completeness, 'incomplete');
  assert.ok(first.reasons.includes('sequence_gap'));
  assert.equal(first.records.length, 1);
  assert.equal(first.records[0].data.entityChange.phase, 'result_unknown');
  first.records[0].correlation.operationId = 'forged-by-query-consumer';
  const second = store.query(query);
  assert.equal(second.records[0].correlation.operationId, 'cycle03-original-operation');
  assert.equal(second.records.some(record => record.data.entityChange.phase === 'confirmed'), false);
  assert.equal(effects, 1);
  if (process.env.W1_CYCLE03_FACTS) await writeFile(process.env.W1_CYCLE03_FACTS, JSON.stringify({
    assertion: t.name, emitted, result, effects, droppedRecords: observation.droppedRecords,
    queryResult: second, scope: 'RuntimeObservation and shared RuntimeEntityStore only; no transcript/storage producer integration',
  }, null, 2) + '\n');
});
