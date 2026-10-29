import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createAlwaysOnEntitySource} from '../../src/always-on/storage/AlwaysOnEntitySource.ts';

const input = JSON.parse(fs.readFileSync(process.env.W5_AO_COLD_INPUT, 'utf8'));
const files = [input.paths.eventsFile, input.paths.planIndexFile, input.paths.cycleIndexFile];
const snapshot = () => files.map(file => ({file, bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)}));
const before = snapshot();
const source = createAlwaysOnEntitySource({paths: input.paths, scope: input.scope});
const query = {scope: input.scope, entityType: 'always-on.phase', operationId: input.runId, limit: 100};
let result;
if (input.mode === 'damaged') {
  const refusals = [];
  for (let n = 0; n < 2; n++) {
    try { await source.read(query); assert.fail('Damaged authoritative index must not confirm phase query'); }
    catch (error) {
      assert.equal(error.code, 'ENTITY_SOURCE_UNAVAILABLE');
      assert.ok(error.cause instanceof Error);
      refusals.push({code: error.code, message: error.message, cause: error.cause.message});
    }
  }
  result = {refusals};
} else {
  const first = await source.read(query);
  const second = await source.read(query);
  assert.deepEqual(first, second);
  assert.equal(first.durability, 'durable');
  assert.equal(first.completeness, 'complete');
  assert.deepEqual(first.reasons, []);
  assert.equal(first.records.length, 2);
  assert.deepEqual(first.records.map(record => record.data.entityChange.action).sort(), ['apply_completed', 'apply_started']);
  for (const record of first.records) {
    assert.equal(record.correlation.projectId, input.scope.projectId);
    assert.equal(record.correlation.sessionId, input.scope.sessionId);
    assert.equal(record.correlation.operationId, input.runId);
    assert.equal(record.data.entityChange.entity.id, input.runId);
    const native = input.events.find(event => record.eventId.endsWith(`:phase:${event.eventId}`));
    assert.ok(native);
    assert.equal(record.timestamp, native.timestamp);
  }
  await assert.rejects(source.read({...query, scope: {...input.scope, sessionId: 'foreign'}}), /scope mismatch/);
  const unknown = createAlwaysOnEntitySource({paths: input.paths,
    scope: {...input.scope, sessionId: input.scope.sessionId.replace(input.runId, 'unknown-parent')}});
  const unknownPage = await unknown.read({...query, scope: unknown.scope, operationId: undefined});
  assert.equal(unknownPage.completeness, 'incomplete');
  assert.deepEqual(unknownPage.reasons, ['always_on_session_mapping_incomplete']);
  assert.deepEqual(unknownPage.records, []);
  result = {page: first, unknownPage};
}
assert.deepEqual(snapshot(), before);
fs.writeFileSync(process.env.W5_AO_COLD_OUTPUT, JSON.stringify({pid: process.pid, mode: input.mode,
  ...result, originalBytesAndMtimePreserved: true,
  boundary: 'Independent source-only process; no manager/Gateway/provider/AgentLoop construction or dispatch. Direct domain source, not public query adapter completeness.'}, null, 2));
process.stdout.write(JSON.stringify({pid: process.pid, mode: input.mode, readOnly: true}) + '\n');
