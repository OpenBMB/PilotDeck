import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {RuntimeObservation, isRuntimeRecord} from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import {InMemorySessionEventStore} from '../../src/session/events/InMemorySessionEventStore.ts';
import {createSessionEntitySource} from '../../src/session/events/SessionEntitySource.ts';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';

const evidence = [];
test('W8 original identity producer emits causal fields but controlled Gateway extension is not transported', async () => {
  const records = [];
  const observation = new RuntimeObservation({projectId: 'original-project', sessionId: 'original-session',
    operationId: 'original-parent-operation', attempt: 1}, {emit: record => records.push(record)});
  observation.record('request', 'original.parent.started');
  const child = observation.child({operationId: 'original-child-operation',
    parentOperationId: observation.correlation.operationId, attempt: 2});
  child.record('request', 'original.child.retry');
  assert.equal(records.length, 2);
  assert(records.every(isRuntimeRecord));
  assert.equal(records[0].producerId, records[1].producerId);
  assert.deepEqual(records.map(record => record.producerSequence), [1, 2]);
  assert.notEqual(records[0].eventId, records[1].eventId);
  assert.equal(records[1].correlation.parentOperationId, records[0].correlation.operationId);
  assert.equal(records[1].correlation.parentSpanId, records[0].correlation.spanId);
  assert.equal(records[1].correlation.attempt, 2);
  const record = records[1];
  const extension = Object.fromEntries(['eventId', 'producerId', 'producerSequence'].map(key => [key, record[key]]));
  Object.assign(extension, record.correlation);
  const source = {type: 'turn_started', sessionId: 'original-session', turnId: 'original-turn', ...extension};
  const before = structuredClone(source);
  const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('no tool artifact expected');}}});
  const projected = projector.project({event: source, runId: 'original-run'});
  const frames = projected.flatMap(event => gatewayEventToFrames(event, 'web:original-session', 'pilotdeck'));
  assert.equal(projected.length, 1); assert.equal(frames.length, 1);
  for (const value of [projected[0], frames[0]]) {
    for (const key of ['eventId', 'producerId', 'producerSequence', 'operationId', 'parentOperationId', 'attempt']) {
      assert.equal(Object.hasOwn(value, key), false, key);
    }
  }
  assert.equal(frames[0].runId, 'original-run');
  assert.notEqual(frames[0].id, record.eventId);
  const direct = gatewayEventToFrames({...projected[0], ...extension}, 'web:original-session', 'pilotdeck');
  assert.equal(Object.hasOwn(direct[0], 'eventId'), false);
  assert.deepEqual(source, before);
  await projector.close();
  evidence.push({assertion: 'Native observation identities exist; selected Gateway/mapper controlled extension is omitted',
    records, source, projected, frames, direct,
    limits: 'Controlled turn_started input enriched with actual original observation fields. GatewayEvent does not promise these extension fields. No real agent emission or universal transport contract inferred.'});
});

test('W8 original identity session question source keeps stable anchored identities and explicit recovery limits', async () => {
  let nextId = 0;
  const events = new InMemorySessionEventStore({uuid: () => `native-entry-${++nextId}`,
    now: () => new Date('2026-10-28T00:00:00.000Z')});
  const scope = {projectId: 'original-project', sessionId: 'original-session', actorId: 'original-actor'};
  const operationId = 'native-question-operation';
  await events.append(scope.sessionId, 'original-turn', {type: 'turn_started'});
  await events.append(scope.sessionId, 'original-turn', {type: 'question_started', operationId,
    toolCallId: 'native-question-tool', toolName: 'request_user_input', questionCount: 1});
  await events.append(scope.sessionId, 'original-turn', {type: 'question_completed', operationId,
    status: 'cancelled', questionCount: 1, reason: 'aborted'});
  const source = createSessionEntitySource({scope, reader: events, durability: 'memory'});
  const query = {scope, limit: 1, entityType: 'interaction.question', operationId};
  const first = await source.read(query);
  assert(first.nextCursor);
  const pageQuery = {...query, cursor: first.nextCursor};
  const second = await source.read(pageQuery);
  await events.append(scope.sessionId, 'original-turn', {type: 'session_metadata', metadata: {title: 'later fact'}});
  assert.deepEqual(await source.read(pageQuery), second);
  const entries = (await events.read()).entries;
  const records = [first.records[0], second.records[0]];
  for (const [index, record] of records.entries()) {
    assert(isRuntimeRecord(record));
    assert.equal(record.producerId, source.id);
    assert.equal(record.eventId, `${source.id}:entry:${entries[index + 1].entryId}`);
    assert.equal(record.producerSequence, entries[index + 1].sequence);
    assert.equal(record.correlation.operationId, operationId);
    assert.equal(record.correlation.logicalCallId, 'native-question-tool');
    assert.equal(Object.hasOwn(record.correlation, 'parentOperationId'), false);
    assert.equal(Object.hasOwn(record.correlation, 'attempt'), false);
  }
  assert.equal(first.completeness, 'incomplete');
  assert(first.reasons.includes('interaction_live_recovery_unavailable'));
  assert(first.reasons.includes('question_cancelled_not_answered'));
  assert.equal(second.records[0].data.entityChange.phase, 'result_unknown');
  assert.equal(entries.length, 4, 'source reads do not append business facts');
  await events.flush();
  evidence.push({assertion: 'Native question source event/producer/sequence/operation identities survive anchored reread after append',
    entries, first, second, limits: 'Original in-memory event store/entity source, controlled question drafts. No cold disk reopen, real question execution, Gateway forwarding, native UI or parent-operation/attempt authority proof.'});
});

test.after(() => {
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'original-event-identity.json'), JSON.stringify(evidence, null, 2));
});
