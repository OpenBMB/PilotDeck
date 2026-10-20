import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const failure = process.argv.includes('--retire-failure');
const basename = failure ? 'prepared-session-stdio-retiring-failure' : 'prepared-session-stdio-retiring-dispose';
const source = new URL('./artifacts/' + basename + '.json', import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8')), item = report.cases[0];
assert.equal(report.passed, true);
const returned = item.registryClose.returned, before = returned.transcript.entries;
assert.equal(returned.retiredDone, false); assert.deepEqual(returned.disposed, ['new']);
assert.equal(returned.events, 10); assert.equal(returned.terminalEvents, 0);
assert.deepEqual(returned.sidecarAlive, [true]); assert.equal(before.length, 10);
assert.deepEqual(returned.transcript.diagnostics, []);
assert.equal(item.registryClose.newAdmissionError.code, 'provider_not_found');
assert.equal(item.registryClose.retiredDone, !failure);
if (failure) {
  assert.deepEqual(item.registryClose.retiredError, {name: 'Error', message: 'B_OLD_PROVIDER_DISPOSE_FAILED', code: 'B_OLD_PROVIDER_DISPOSE_FAILED'});
  assert.equal(item.registryClose.secondDispose, 'fulfilled');
  assert.equal(item.registryClose.secondDisposeError, undefined);
  assert.equal(item.generation.disposed.filter(tag => tag === 'old').length, 1);
}
assert.deepEqual(item.generation.disposed, ['new', 'old']);
assert.deepEqual(item.generation.used, [{tag: 'old', generation: 1}]);
assert.equal(item.generation.newGeneration, 2);
assert.equal(item.generation.gateEntered, true); assert.equal(item.generation.gateReleased, true);
const transcript = report.disk.transcripts[0], after = transcript.entries;
assert.deepEqual(after.slice(0, before.length), before); assert.equal(after.length, 22);
assert.deepEqual(transcript.diagnostics, []);
const start = before.find(entry => entry.type === 'agent_loop_operation_started');
let recovery;
for (const entries of [before, after]) {
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: {}, restoredEntries: entries});
  recovery = ledger.recover(start);
  if (entries === before) assert.deepEqual(recovery, {state: 'incomplete'});
  else {assert.equal(recovery.state, 'terminal'); assert.equal(recovery.resolution.outcome, 'completed');}
}
const final = item.wire.find(row => row.message.final).message;
for (const field of ['runId', 'operationId', 'requestId']) assert.equal(final[field], start[field]);
assert.equal(final.outcome, 'completed');
const projected = structuredClone(final.payload.result); projected.finalMessage.metadata.moduleId = 'pilotdeck-agent-loop';
assert.deepEqual(projected, recovery.resolution.result);
const assistant = after.filter(entry => entry.type === 'assistant_message');
assert.equal(assistant.length, 1); assert.deepEqual(assistant[0].message, final.payload.result.finalMessage);
assert.ok(assistant[0].runtimeCommit.receiptId);
const turnResults = after.filter(entry => entry.type === 'turn_result');
assert.equal(turnResults.length, 1); assert.deepEqual(turnResults[0].result, recovery.resolution.result);
assert.deepEqual(item.events.filter(event => event.type === 'turn_completed').map(event => event.result), [recovery.resolution.result]);
assert.equal(item.wire.filter(row => row.message.method === 'execute').length, 1);
assert.equal(item.wire.filter(row => row.message.method === 'cancel').length, 0);
const settle = item.wire.find(row => row.message.payload?.operation === 'settle_invocation').message;
const reply = item.wire.find(row => row.message.inReplyTo === settle.messageId).message;
assert.equal(reply.ok, true); assert.deepEqual(reply.payload.accounting, item.settlements[0]);
assert.equal(item.settlements[0].invocationId, start.runId + ':model:1');
assert.equal(item.settlements[0].attempts[0].status, 'completed');
const markers = item.consumerMarkers.filter(row => row.operation === 'settle_invocation');
assert.deepEqual(markers.map(row => row.kind), ['call.start', 'call.return']);
assert.deepEqual(markers[1].result, reply);
assert.deepEqual(item.consumerMarkers.find(row => row.kind === 'loop.return').result.result, final.payload.result);
assert.equal(item.consumerMarkers.filter(row => row.kind === 'loop.finally').length, 1);
assert.equal(item.http.length, 1); assert.equal(item.http[0].tag, 'old'); assert.equal(item.http[0].status, 200);
assert.equal(report.disk.records.length, 1); assert.equal(report.disk.pending.length, 0);
const provider = report.disk.records[0];
assert.equal(provider.logicalCallId, item.logicalCallId); assert.equal(provider.outcome, 'success');
assert.equal(provider.responseComplete, true); assert.deepEqual(JSON.parse(provider.requestBody), item.http[0].body);
const trace = report.disk.traces[0];
for (const query of [trace.turnQuery, trace.modelQuery, trace.messageQuery]) {
  assert.equal(query.completeness, 'complete'); assert.equal(query.reconstructable, true);
  assert.deepEqual(query.reasons, []); assert.equal(query.providerLogs.length, 1);
  assert.equal(new Set(query.records.map(row => row.producerId)).size, 2);
}
assert.equal(trace.turnQuery.records.find(row => row.name === 'operation.applied').data.receipt.commitReceiptId,
  assistant[0].runtimeCommit.receiptId);
for (const pid of [report.pid, ...report.children.map(child => child.pid), ...item.sidecarPids.map(child => child.pid)]) {
  assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
}
await assert.rejects(access(report.root), {code: 'ENOENT'});
const result = {readerPid: process.pid, source: source.pathname, verificationPassed: true,
  runId: start.runId, preparationId: settle.payload.preparationId, entries: [before.length, after.length],
  before: {retired: false, disposed: ['new'], ledger: 'incomplete', sidecarAlive: true, newAcquire: 'provider_not_found'},
  after: {retired: failure ? 'rejected' : true, ...(failure ? {retiredError: item.registryClose.retiredError, secondRegistryDispose: item.registryClose.secondDispose} : {}),
    disposed: ['new', 'old'], ledger: 'completed', assistantReceipt: assistant[0].runtimeCommit.receiptId},
  interpretation: failure
    ? 'Old retired provider cleanup rejected while original Session/stdio turn completed; original and repeated registry disposal fulfilled without reporting the retired cleanup failure.'
    : 'Registry disposal stopped new admission but returned before old retired provider and original Session/stdio turn drained; old turn completed only after the controlled continuation gate released.',
  limits: 'Explicit registry owner disposal, native provider wrapper/continuation gate and factory markers; injected old dispose rejection in failure mode; not project shutdown, default unwrapped timing, physical network resource disposal or cold settlement.',
  cleanup: 'all owned original processes and temporary directory absent'};
await writeFile(new URL('./artifacts/' + basename + '-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
