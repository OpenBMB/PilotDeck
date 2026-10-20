import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';

const input = new URL('./artifacts/prepared-session-stdio-consumer-normal-v2.json', import.meta.url);
const report = JSON.parse(await readFile(input, 'utf8'));
const item = report.cases[0], transcript = report.disk.transcripts[0], trace = report.disk.traces[0];
assert.equal(report.passed, undefined);
assert.equal(report.failure.code, 'ERR_ASSERTION');
assert.ok(report.failure.stack.includes(':417:14'));
assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
assert.equal(item.wire.filter(row => row.message.method === 'execute').length, 1);
assert.equal(item.wire.filter(row => row.message.method === 'cancel').length, 0);
assert.equal(item.consumerMarkers.filter(row => row.kind === 'call.reject').length, 0);
assert.equal(item.consumerMarkers.filter(row => row.kind === 'loop.reject').length, 0);
const settle = item.wire.find(row => row.message.payload?.operation === 'settle_invocation').message;
const reply = item.wire.find(row => row.message.inReplyTo === settle.messageId).message;
assert.equal(reply.ok, true); assert.equal(item.settlements.length, 1);
assert.deepEqual(reply.payload.accounting, item.settlements[0]);
const markers = item.consumerMarkers.filter(row => row.operation === 'settle_invocation');
assert.deepEqual(markers.map(row => row.kind), ['call.start', 'call.return']);
for (const row of markers) {
  assert.equal(row.aborted, false);
  assert.equal(row.payload.preparationId, settle.payload.preparationId);
  assert.equal(row.payload.context.invocationId, item.logicalCallId);
}
assert.deepEqual(markers[1].result, reply);
assert.equal(item.consumerMarkers.filter(row => row.operation === 'close_stream').length, 0);
const loop = item.consumerMarkers.filter(row => row.kind === 'loop.return');
assert.equal(loop.length, 1); assert.equal(loop[0].aborted, false);
assert.equal(item.consumerMarkers.filter(row => row.kind === 'loop.finally').length, 1);
const final = item.wire.find(row => row.message.final).message;
assert.equal(final.outcome, 'completed'); assert.equal(final.payload.result.type, 'success');
assert.deepEqual(loop[0].result.result, final.payload.result);
assert.deepEqual(loop[0].result.messages, final.payload.messages);
assert.equal(transcript.entries.length, 22); assert.deepEqual(transcript.diagnostics, []);
assert.equal(transcript.formalRestore, 'accepted'); assert.equal(transcript.recovery.state, 'terminal');
assert.equal(transcript.recovery.resolution.outcome, 'completed');
const projected = structuredClone(final.payload.result);
projected.finalMessage.metadata.moduleId = 'pilotdeck-agent-loop';
assert.deepEqual(projected, transcript.recovery.resolution.result);
const assistants = transcript.entries.filter(entry => entry.type === 'assistant_message');
assert.equal(assistants.length, 1);
assert.deepEqual(assistants[0].message, final.payload.result.finalMessage);
assert.equal(assistants[0].message.content.map(block => block.text ?? '').join(''), 'B_PREPARED_CONSUMER_OK');
assert.equal(report.disk.records.length, 1); assert.equal(report.disk.pending.length, 0);
const provider = report.disk.records[0];
assert.equal(provider.logicalCallId, item.logicalCallId);
assert.equal(provider.responseComplete, true); assert.equal(provider.outcome, 'success');
assert.deepEqual(JSON.parse(provider.requestBody), item.http[0].body);
assert.ok(provider.responseBody.endsWith('data: [DONE]\n\n'));
assert.equal(item.settlements[0].invocationId, item.logicalCallId);
assert.equal(item.settlements[0].attempts.length, 1);
assert.equal(item.settlements[0].attempts[0].status, 'completed');
for (const query of [trace.turnQuery, trace.modelQuery, trace.messageQuery]) {
  assert.equal(query.completeness, 'complete'); assert.equal(query.reconstructable, true);
  assert.deepEqual(query.reasons, []); assert.equal(query.providerLogs.length, 1);
  assert.equal(new Set(query.records.map(row => row.producerId)).size, 2);
  assert.equal(new Set(query.records.map(row => row.eventId)).size, query.records.length);
}
assert.deepEqual(trace.modelQuery.records, trace.messageQuery.records);
const mutations = trace.turnQuery.records.filter(row => row.name === 'operation.applied');
assert.equal(mutations.length, 1);
assert.equal(mutations[0].data.receipt.commitReceiptId, assistants[0].runtimeCommit.receiptId);
assert.equal(mutations[0].data.receipt.beforeRevision, 0); assert.equal(mutations[0].data.receipt.afterRevision, 1);
assert.deepEqual(mutations[0].data.snapshot.messages.at(-1).value, assistants[0].message);
const started = trace.turnQuery.records.filter(row => row.name === 'provider.attempt.started');
assert.equal(started.length, 1); assert.equal(started[0].data.requestLogId, provider.requestLogId);
assert.equal(started[0].correlation.requestId, provider.requestId);
assert.equal(started[0].correlation.attempt, provider.attempt);
for (const name of ['prepared-session-stdio-consumer-normal.json', 'prepared-session-stdio-consumer-normal-v2.json']) {
  const previous = JSON.parse(await readFile(new URL('./artifacts/' + name, import.meta.url), 'utf8'));
  for (const pid of [previous.pid, ...previous.children.map(row => row.pid), ...previous.cases[0].sidecarPids.map(row => row.pid)]) {
    assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
  }
  await assert.rejects(access(previous.root), {code: 'ENOENT'});
}
const result = {readerPid: process.pid, source: input.pathname, sourcePassed: false, verificationPassed: true,
  correction: 'Host terminal projection adds metadata.moduleId; source report and original failure retained.',
  runId: final.runId, preparationId: settle.payload.preparationId, requestId: final.requestId,
  receiptId: assistants[0].runtimeCommit.receiptId, providerRequestLogId: provider.requestLogId,
  queryRecords: [trace.turnQuery, trace.modelQuery, trace.messageQuery].map(query => query.records.length),
  cleanup: 'both original probe process trees absent; temporary directories absent; no provider call in verification'};
const output = new URL('./artifacts/' + (process.env.B_PREPARED_VERIFICATION_ARTIFACT ?? 'prepared-session-stdio-consumer-normal-verification.json'), import.meta.url);
await writeFile(output, JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
