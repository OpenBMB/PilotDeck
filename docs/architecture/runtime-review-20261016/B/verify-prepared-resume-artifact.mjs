import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const source = new URL('./artifacts/prepared-session-stdio-dispose-resume-v3.json', import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8')), item = report.cases[0];
const original = JSON.parse(await readFile(new URL('./artifacts/prepared-session-stdio-dispose.json', import.meta.url), 'utf8'));
assert.equal(report.passed, true); assert.equal(item.importedTranscript, original.cases[0].rawTranscript);
assert.ok(item.rawTranscript.startsWith(item.importedTranscript)); assert.deepEqual(item.resumeDiagnostics, []);
assert.deepEqual(item.retryBefore, {entries: 10, http: 0, wire: 0});
assert.equal(item.retryAfter.entries, 11); assert.equal(item.retryAfter.http, 0); assert.equal(item.retryAfter.wire, 0);
assert.equal(item.retryAfter.appended.length, 1); assert.equal(item.retryAfter.appended[0].type, 'session_metadata');
assert.equal(item.retryError.code, 'duplicate_turn_start');
assert.deepEqual(item.retryEvents.map(event => event.type), ['session_started']);
assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
const text = 'Reply only B_PREPARED_CONSUMER_OK.';
assert.deepEqual(item.http[0].body.messages, [{role: 'user', content: text}, {role: 'user', content: text}]);
assert.equal(item.wire.filter(row => row.message.method === 'execute').length, 1);
assert.equal(item.wire.filter(row => row.message.method === 'cancel').length, 0);
const final = item.wire.find(row => row.message.final).message;
assert.equal(final.outcome, 'completed'); assert.equal(final.operationId, 'prepared-stdio-resume-dispose');
assert.notEqual(final.runId, item.originalStart.runId);
const transcript = report.disk.transcripts[0], entries = transcript.entries;
assert.equal(entries.length, 33); assert.deepEqual(transcript.diagnostics, []);
assert.deepEqual(item.rawTranscript.trim().split('\n').map(JSON.parse), entries);
assert.deepEqual(entries.slice(0, 10), original.disk.transcripts[0].entries);
new SessionRuntime().restore(entries);
const replay = replayTranscriptEntries(entries); new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
const ledger = new SessionAgentLoopOperationLedger({sessionId: entries[0].sessionId, transcript: {}, restoredEntries: entries});
assert.deepEqual(ledger.recover(item.originalStart), {state: 'incomplete'});
const started = entries.find(entry => entry.type === 'agent_loop_operation_started' && entry.turnId === final.operationId);
assert.equal(ledger.recover(started).state, 'terminal'); assert.equal(ledger.recover(started).resolution.outcome, 'completed');
const oldEntries = entries.filter(entry => entry.turnId === item.originalStart.turnId);
for (const type of ['turn_result', 'agent_loop_operation_terminal', 'assistant_message']) assert.equal(oldEntries.filter(entry => entry.type === type).length, 0);
const assistants = entries.filter(entry => entry.type === 'assistant_message'); assert.equal(assistants.length, 1);
assert.deepEqual(assistants[0].message, final.payload.result.finalMessage);
assert.equal(assistants[0].sequence, 29);
assert.equal(item.settlements.length, 1); assert.equal(item.settlements[0].attempts[0].status, 'completed');
const settle = item.consumerMarkers.filter(row => row.operation === 'settle_invocation');
assert.deepEqual(settle.map(row => row.kind), ['call.start', 'call.return']);
assert.deepEqual(settle[1].result.payload.accounting, item.settlements[0]);
assert.equal(report.disk.records.length, 1); assert.equal(report.disk.pending.length, 0);
assert.deepEqual(JSON.parse(report.disk.records[0].requestBody), item.http[0].body);
const trace = report.disk.traces[0];
for (const query of [trace.turnQuery, trace.modelQuery, trace.messageQuery]) {
  assert.equal(query.completeness, 'complete'); assert.equal(query.reconstructable, true); assert.deepEqual(query.reasons, []);
  assert.equal(query.providerLogs.length, 1); assert.equal(new Set(query.records.map(row => row.producerId)).size, 2);
}
const mutation = trace.turnQuery.records.filter(row => row.name === 'operation.applied'); assert.equal(mutation.length, 1);
assert.equal(mutation[0].data.receipt.commitReceiptId, assistants[0].runtimeCommit.receiptId);
for (const suffix of ['', '-v2', '-v3']) {
  const previous = JSON.parse(await readFile(new URL('./artifacts/prepared-session-stdio-dispose-resume' + suffix + '.json', import.meta.url), 'utf8'));
  for (const pid of [previous.pid, ...previous.children.map(row => row.pid), ...(previous.cases[0].sidecarPids ?? []).map(row => row.pid)]) {
    assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
  }
  await assert.rejects(access(previous.root), {code: 'ENOENT'});
}
const result = {readerPid: process.pid, source: source.pathname, passed: true, importedPrefixEntries: 10,
  originalRetry: {error: item.retryError.code, execute: 0, http: 0, metadataAdded: 1}, entries: entries.length,
  oldRecovery: ledger.recover(item.originalStart), newRecovery: 'terminal/completed', newRunId: final.runId,
  receiptId: assistants[0].runtimeCommit.receiptId, queryRecords: [61, 7, 7],
  boundary: 'Exact exported raw JSONL imported into new temporary native storage; not original-path recovery or old settlement',
  cleanup: 'three rounds of parent/children absent; temporary directories absent'};
await writeFile(new URL('./artifacts/prepared-session-stdio-dispose-resume-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
