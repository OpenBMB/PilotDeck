import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const postDispose = process.argv.includes('--post-dispose');
const source = new URL('./artifacts/' + (postDispose ? 'prepared-session-stdio-post-dispose.json' : 'prepared-session-stdio-dispose.json'), import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8')), item = report.cases[0];
if (postDispose) assert.equal(report.passed, true);
else {assert.equal(report.passed, undefined); assert.equal(report.failure.code, 'ERR_ASSERTION');}
assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
for (const sample of [item.disposeStarted, item.disposeReturned]) {
  assert.equal(sample.events, 10); assert.equal(sample.terminalEvents, 0); assert.equal(sample.submitEnded, false);
  assert.deepEqual(sample.sidecar, [{pid: item.sidecarPids[0].pid, alive: true}]);
}
assert.equal(item.disposeError, undefined);
assert.equal(item.submitError.message, 'Transcript writer is closed; commit was not persisted');
assert.equal(item.events.filter(event => event.type === 'turn_completed').length, 0);
assert.equal(item.events.filter(event => event.type === 'session_ended').length, 0);
if (postDispose) {
  const post = item.postDispose;
  assert.deepEqual(post.events.map(event => event.type), ['session_started', 'setup_completed', 'turn_started', 'agent_status', 'turn_failed']);
  assert.equal(post.events.find(event => event.type === 'turn_failed').error.code, 'agent_transcript_error');
  assert.equal(post.error.message, 'Transcript writer is closed; commit was not persisted');
  assert.equal(post.events.find(event => event.type === 'turn_started').turnId, 'prepared-post-dispose-new');
  assert.equal(post.before.wire, post.after.wire); assert.equal(post.before.http, post.after.http);
  assert.equal(post.before.rawTranscript, post.after.rawTranscript);
  assert.equal(post.after.rawTranscript, item.rawTranscript);
}
const execute = item.wire.filter(row => row.message.method === 'execute'); assert.equal(execute.length, 1);
const cancel = item.wire.find(row => row.message.method === 'cancel').message;
assert.equal(cancel.reason, 'session_closed');
const ack = item.wire.find(row => row.message.inReplyTo === cancel.messageId).message; assert.equal(ack.ok, true);
const final = item.wire.find(row => row.message.final).message;
for (const field of ['runId', 'operationId', 'requestId']) assert.equal(final[field], cancel[field]);
assert.equal(final.outcome, 'cancelled'); assert.equal(final.payload.result.type, 'aborted');
const settle = item.wire.find(row => row.message.payload?.operation === 'settle_invocation').message;
const reply = item.wire.find(row => row.message.inReplyTo === settle.messageId).message;
assert.equal(reply.ok, true); assert.equal(item.settlements.length, 1);
assert.deepEqual(reply.payload.accounting, item.settlements[0]);
assert.equal(item.settlements[0].attempts[0].status, 'cancelled');
const transcript = report.disk.transcripts[0];
assert.deepEqual(item.rawTranscript.trim().split('\n').map(JSON.parse), transcript.entries);
assert.equal(transcript.entries.length, 10); assert.deepEqual(transcript.diagnostics, []);
for (const type of ['agent_loop_operation_terminal', 'turn_result', 'assistant_message']) {
  assert.equal(transcript.entries.filter(entry => entry.type === type).length, 0);
}
new SessionRuntime().restore(transcript.entries);
const replay = replayTranscriptEntries(transcript.entries); new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
const started = transcript.entries.find(entry => entry.type === 'agent_loop_operation_started');
const accepted = transcript.entries.find(entry => entry.type === 'agent_loop_operation_accepted');
for (const field of ['runId', 'operationId', 'requestId']) {assert.equal(started[field], final[field]); assert.equal(accepted[field], final[field]);}
const ledger = new SessionAgentLoopOperationLedger({sessionId: started.sessionId, transcript: {}, restoredEntries: transcript.entries});
assert.deepEqual(ledger.recover(started), {state: 'incomplete'});
assert.equal(report.disk.records.length, 0); assert.equal(report.disk.pending.length, 1);
const pending = JSON.parse(report.disk.pending[0].body);
assert.deepEqual(JSON.parse(pending.requestBody), item.http[0].body); assert.equal(pending.responseComplete, false);
const trace = report.disk.traces[0];
for (const query of [trace.turnQuery, trace.modelQuery]) {
  assert.equal(query.completeness, 'complete'); assert.equal(query.reconstructable, false);
  assert.deepEqual(query.reasons, ['provider_log_reference_missing']);
  assert.equal(new Set(query.records.map(row => row.producerId)).size, 2);
}
for (const pid of [report.pid, ...report.children.map(row => row.pid), ...item.sidecarPids.map(row => row.pid)]) {
  assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
}
await assert.rejects(access(report.root), {code: 'ENOENT'});
const result = {readerPid: process.pid, source: source.pathname, sourcePassed: postDispose, verificationPassed: true,
  interpretation: 'Direct Session.dispose returned before submit/stdio settled; closed writer rejected terminal commit; durable operation remains incomplete despite cancelled wire final.',
  runId: final.runId, preparationId: settle.payload.preparationId, entries: transcript.entries.length,
  recovery: ledger.recover(started), traceRecords: [trace.turnQuery.records.length, trace.modelQuery.records.length],
  ...(postDispose ? {postDispose: {startedEventsBeforeFailure: true, errorCode: 'agent_transcript_error', wireAdded: 0, httpAdded: 0, transcriptUnchanged: true}} : {}),
  cleanup: 'all original owned processes and temporary directory absent'};
await writeFile(new URL('./artifacts/' + (postDispose ? 'prepared-session-stdio-post-dispose-verification.json' : 'prepared-session-stdio-dispose-verification.json'), import.meta.url), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
