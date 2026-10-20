import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const unregister = process.argv.includes('--unregister-prepared');
const basename = unregister ? 'prepared-session-stdio-generation-unregister' : 'prepared-session-stdio-generation-replace';
const source = new URL('./artifacts/' + basename + '.json', import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8')), item = report.cases[0], generation = item.generation;
assert.equal(report.passed, true);
assert.equal(generation.oldGeneration, 1); assert.equal(generation.newGeneration, 2);
assert.deepEqual(generation.used, unregister ? [{tag: 'new', generation: 2}] : [{tag: 'new', generation: 2}, {tag: 'new', generation: 2}]);
assert.deepEqual(generation.disposed, ['old', 'new']);
assert.equal(generation.preparations.length, 2);
assert.deepEqual(generation.preparations.map(row => row.generation), [1, 2]);
assert.deepEqual(generation.preparations[0].afterRetired, {disposed: ['old'], http: 0, used: [], ...(unregister ? {} : {generation: 2})});
if (unregister) assert.equal(generation.preparations[0].unregistered, true);
for (const preparation of generation.preparations) assert.deepEqual(preparation.before, preparation.after);
const transcript = report.disk.transcripts[0], entries = transcript.entries;
assert.deepEqual(transcript.diagnostics, []); assert.equal(entries.length, unregister ? 36 : 43);
new SessionRuntime().restore(entries);
const replay = replayTranscriptEntries(entries);
new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started');
assert.equal(starts.length, 2); assert.notEqual(starts[0].runId, starts[1].runId);
const ledger = new SessionAgentLoopOperationLedger({sessionId: starts[0].sessionId, transcript: {}, restoredEntries: entries});
if (unregister) {
  const before = generation.beforeReregister;
  assert.equal(before.http, 0); assert.equal(before.transcript.entries.length, 14);
  assert.deepEqual(entries.slice(0, 14), before.transcript.entries);
  new SessionRuntime().restore(before.transcript.entries);
  const oldLedger = new SessionAgentLoopOperationLedger({sessionId: starts[0].sessionId, transcript: {}, restoredEntries: before.transcript.entries});
  assert.deepEqual(oldLedger.recover(starts[0]), ledger.recover(starts[0]));
}
const summaries = [];
for (const [index, start] of starts.entries()) {
  const wire = item.wire.map(row => row.message).filter(message => message.runId === start.runId);
  const prepare = wire.find(message => message.payload?.operation === 'prepare');
  const reply = item.wire.find(row => row.message.inReplyTo === prepare.messageId).message;
  assert.equal(reply.ok, true);
  const {opaque, ...projection} = generation.preparations[index].before;
  assert.deepEqual(reply.payload.prepared, projection);
  const stream = wire.find(message => message.payload?.operation === 'stream_next');
  assert.equal(stream.payload.preparationId, prepare.payload.preparationId);
  const settle = wire.find(message => message.payload?.operation === 'settle_invocation');
  assert.equal(settle.payload.preparationId, prepare.payload.preparationId);
  assert.equal(settle.payload.context.invocationId, start.runId + ':model:1');
  const settlement = item.wire.find(row => row.message.inReplyTo === settle.messageId).message;
  assert.equal(settlement.ok, true); assert.deepEqual(settlement.payload.accounting, item.settlements[index]);
  const final = wire.find(message => message.final);
  for (const field of ['runId', 'operationId', 'requestId']) assert.equal(final[field], start[field]);
  const recovery = ledger.recover(start);
  const failed = unregister && index === 0;
  assert.equal(recovery.state, 'terminal'); assert.equal(recovery.resolution.outcome, failed ? 'failed' : 'completed');
  assert.equal(final.outcome, failed ? 'failed' : 'completed');
  if (failed) assert.equal(final.payload.result.errors[0].details.code, 'provider_not_found');
  const projected = structuredClone(final.payload.result);
  projected.finalMessage.metadata = {...projected.finalMessage.metadata, moduleId: 'pilotdeck-agent-loop'};
  assert.deepEqual(projected, recovery.resolution.result);
  const assistant = entries.filter(entry => entry.turnId === start.turnId && entry.type === 'assistant_message');
  assert.equal(assistant.length, 1); assert.ok(assistant[0].runtimeCommit.receiptId);
  assert.deepEqual(assistant[0].message, final.payload.result.finalMessage);
  const resultEvents = (index ? item.replacementFollowup.events : item.events).filter(event => event.type === 'turn_completed');
  assert.equal(resultEvents.length, 1); assert.deepEqual(resultEvents[0].result, recovery.resolution.result);
  const logs = report.disk.records.filter(log => log.logicalCallId === start.runId + ':model:1');
  assert.equal(logs.length, failed ? 0 : 1);
  if (!failed) {
    const http = item.http[unregister ? 0 : index];
    assert.equal(logs[0].outcome, 'success'); assert.equal(logs[0].responseComplete, true);
    assert.equal(logs[0].httpStatus, 200); assert.deepEqual(JSON.parse(logs[0].requestBody), http.body);
    assert.equal(http.tag, 'new'); assert.equal(http.status, 200);
  }
  const trace = report.disk.traces.find(row => row.scope.turnId === start.turnId);
  for (const query of [trace.turnQuery, trace.modelQuery, trace.messageQuery]) {
    assert.equal(query.completeness, failed ? 'incomplete' : 'complete'); assert.equal(query.reconstructable, !failed);
    assert.deepEqual(query.reasons, failed ? ['provider_attempt_missing', 'provider_log_reference_missing'] : []);
    assert.equal(new Set(query.records.map(row => row.producerId)).size, 2);
  }
  const mutation = trace.turnQuery.records.find(row => row.name === 'operation.applied');
  assert.equal(mutation.data.receipt.commitReceiptId, assistant[0].runtimeCommit.receiptId);
  const markers = item.consumerMarkers.filter(row => row.pid === item.sidecarPids[index].pid);
  assert.deepEqual(markers.filter(row => row.operation === 'prepare').map(row => row.kind), ['call.start', 'call.return']);
  const settled = markers.filter(row => row.operation === 'settle_invocation');
  assert.deepEqual(settled.map(row => row.kind), ['call.start', 'call.return']);
  assert.deepEqual(settled[1].result.payload.accounting, item.settlements[index]);
  assert.equal(item.settlements[index].attempts[0].status, failed ? 'failed' : 'completed');
  if (failed) {
    assert.deepEqual(assistant[0].message.content, []);
    assert.deepEqual(item.settlements[index].attempts[0].usage, {inputTokens: 11, outputTokens: 0, totalTokens: 11});
    assert.equal(item.settlements[index].attempts[0].costSource, 'built_in_estimate');
    assert.equal(item.settlements[index].knownCostUsd, 0.0000055);
  }
  assert.deepEqual(markers.find(row => row.kind === 'loop.return').result.result, final.payload.result);
  assert.equal(markers.filter(row => row.kind === 'loop.finally').length, 1);
  summaries.push({turnId: start.turnId, runId: start.runId, preparationId: prepare.payload.preparationId,
    prepareGeneration: generation.preparations[index].generation, streamGeneration: failed ? 'no provider acquired' : 2,
    assistantReceipt: assistant[0].runtimeCommit.receiptId, traceRecords: [trace.turnQuery.records.length, trace.modelQuery.records.length, trace.messageQuery.records.length]});
}
assert.equal(report.disk.pending.length, 0); assert.equal(report.disk.records.length, unregister ? 1 : 2);
assert.equal(item.wire.filter(row => row.message.method === 'execute').length, 2);
assert.equal(item.wire.filter(row => row.message.method === 'cancel').length, 0);
assert.equal(item.sidecarPids.length, 2);
for (const pid of [report.pid, ...report.children.map(child => child.pid), ...item.sidecarPids.map(child => child.pid)]) {
  assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
}
await assert.rejects(access(report.root), {code: 'ENOENT'});
const result = {readerPid: process.pid, source: source.pathname, verificationPassed: true, summaries,
  interpretation: unregister
    ? 'Unregistered prepared invocation failed explicitly with zero HTTP and failed accounting; re-registration allowed a fresh successful turn while preserving the old failed terminal and trace gaps.'
    : 'Old generation prepared invocation silently executed on replacement generation through original Session/stdio/Loop; fresh follow-up also used the new generation.',
  entries: entries.length, providerLogs: report.disk.records.length, pending: 0,
  limits: `Explicit host prepare wrapper and ${unregister ? 'registry.unregister/re-register' : 'registry.replace'}, observation factory, same native endpoint/config; not automatic project reload, generation encoded on wire, cold settlement or whole-resource teardown acceptance.`,
  cleanup: 'all original owned processes and temporary directory absent'};
await writeFile(new URL('./artifacts/' + (process.env.B_PREPARED_VERIFICATION_ARTIFACT ?? basename + '-verification.json'), import.meta.url), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
