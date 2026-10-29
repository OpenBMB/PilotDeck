import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import test from 'node:test';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.ts';

function barrier() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise, release};
}

test('W1 cycle04 interleaved child scopes retain identity after await and restore nonempty outer scope after rejection', async t => {
  const records = [];
  const root = new RuntimeObservation({traceId: 'cycle04-trace', spanId: 'cycle04-root',
    projectId: 'cycle04-project', sessionId: 'cycle04-session'}, {
    emit(record) { records.push(structuredClone(record)); },
  });
  const a = root.child({operationId: 'operation-a', requestId: 'request-a'});
  const b = root.child({operationId: 'operation-b', requestId: 'request-b'});
  const aEntered = barrier();
  const bEntered = barrier();
  const aFinished = barrier();
  const original = new Error('cycle04 original branch failure');
  const resultB = {receiptId: 'controlled-result-b'};
  const scopeChecks = [];
  const check = (label, expected) => {
    assert.equal(RuntimeObservation.current(), expected);
    scopeChecks.push({label, operationId: expected.correlation.operationId ?? null,
      spanId: expected.correlation.spanId});
  };
  const emit = (observation, branch, stage) => observation.record('request', `cycle04.${branch}.${stage}`, {
    inputSnapshotId: `input-${branch}`, sourceId: `source-${branch}`,
  });
  const outcomes = await root.run(async () => {
    check('outer-before-children', root);
    const first = a.run(async () => {
      check('a-before-await', a);
      emit(a, 'a', 'before');
      aEntered.release();
      await bEntered.promise;
      check('a-after-await-while-b-suspended', a);
      const nested = a.child({operationId: 'operation-a-nested'});
      await nested.run(async () => {
        await Promise.resolve();
        check('nested-after-await', nested);
      });
      check('a-after-nested', a);
      emit(a, 'a', 'after');
      aFinished.release();
      throw original;
    });
    const second = b.run(async () => {
      await aEntered.promise;
      check('b-after-await-while-a-suspended', b);
      emit(b, 'b', 'before');
      bEntered.release();
      await aFinished.promise;
      check('b-after-a-failure', b);
      emit(b, 'b', 'after');
      return resultB;
    });
    check('outer-after-launch', root);
    const settled = await Promise.allSettled([first, second]);
    check('outer-after-both-settle', root);
    return settled;
  });
  assert.equal(RuntimeObservation.current(), undefined);
  assert.equal(outcomes[0].status, 'rejected');
  assert.equal(outcomes[0].reason, original);
  assert.equal(outcomes[1].status, 'fulfilled');
  assert.equal(outcomes[1].value, resultB);
  assert.equal(root.droppedRecords, 0);
  assert.equal(new Set(records.map(record => record.producerId)).size, 1);
  assert.deepEqual(records.map(record => record.producerSequence), [1, 2, 3, 4]);
  assert.deepEqual(records.map(record => record.name), [
    'cycle04.a.before', 'cycle04.b.before', 'cycle04.a.after', 'cycle04.b.after',
  ]);
  for (const record of records) {
    const branch = record.name.split('.')[1];
    assert.equal(record.correlation.operationId, `operation-${branch}`);
    assert.equal(record.correlation.requestId, `request-${branch}`);
    assert.equal(record.correlation.traceId, 'cycle04-trace');
    assert.equal(record.correlation.sessionId, 'cycle04-session');
    assert.equal(record.correlation.parentSpanId, 'cycle04-root');
    assert.equal(record.data.inputSnapshotId, `input-${branch}`);
    assert.equal(record.data.sourceId, `source-${branch}`);
  }
  if (process.env.W1_CYCLE03_FACTS) await writeFile(process.env.W1_CYCLE03_FACTS, JSON.stringify({
    assertion: t.name, records, scopeChecks, originalErrorIdentityPreserved: true,
    successfulResultIdentityPreserved: true, afterOuterCurrentIsUndefined: true,
    scope: 'Exact RuntimeObservation TS in-process concurrency; local input/source labels and local result only',
  }, null, 2) + '\n');
});
