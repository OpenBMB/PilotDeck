import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const source = new URL('./artifacts/prepared-session-stdio-memory-post-dispose.json', import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8')), item = report.cases[0], post = item.postDispose;
assert.equal(report.passed, true);
assert.equal(item.submitError, undefined); assert.equal(post.error, undefined); assert.equal(item.disposeError, undefined);
assert.equal(item.disposeReturned.events, 10); assert.equal(item.disposeReturned.terminalEvents, 0);
assert.equal(item.disposeReturned.submitEnded, false);
assert.deepEqual(item.disposeReturned.sidecar, [{pid: item.sidecarPids[0].pid, alive: true}]);
assert.equal(item.sidecarPids.length, 2); assert.notEqual(item.sidecarPids[0].pid, item.sidecarPids[1].pid);
const parse = text => text.trim().split('\n').map(JSON.parse);
const before = parse(post.before.rawTranscript), after = parse(post.after.rawTranscript);
assert.equal(before.length, 14); assert.equal(after.length, 36);
assert.deepEqual(after.slice(0, before.length), before);
assert.deepEqual(after, parse(item.rawTranscript));
assert.deepEqual(after, report.disk.transcripts[0].entries);
assert.deepEqual(report.disk.transcripts[0].diagnostics, []);
for (const entries of [before, after]) {
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
}
const starts = after.filter(entry => entry.type === 'agent_loop_operation_started');
const finals = item.wire.filter(row => row.message.final).map(row => row.message);
const executes = item.wire.filter(row => row.message.method === 'execute').map(row => row.message);
assert.equal(starts.length, 2); assert.equal(finals.length, 2); assert.equal(executes.length, 2);
const outcomes = ['cancelled', 'completed'], types = ['aborted', 'success'];
const ledger = new SessionAgentLoopOperationLedger({sessionId: starts[0].sessionId, transcript: {}, restoredEntries: after});
for (const [index, start] of starts.entries()) {
  const final = finals[index], events = index ? post.events : item.events;
  for (const field of ['runId', 'operationId', 'requestId']) {
    assert.equal(start[field], final[field]); assert.equal(start[field], executes[index][field]);
  }
  const recovery = ledger.recover(start);
  assert.equal(recovery.state, 'terminal'); assert.equal(recovery.resolution.outcome, outcomes[index]);
  assert.equal(recovery.resolution.result.type, types[index]); assert.equal(final.outcome, outcomes[index]);
  const resultEvents = events.filter(event => event.type === 'turn_completed');
  assert.equal(resultEvents.length, 1); assert.deepEqual(resultEvents[0].result, recovery.resolution.result);
  assert.equal(events.filter(event => event.type === 'session_ended').length, 1);
  const receipts = after.filter(entry => entry.turnId === start.turnId && entry.type === 'turn_result');
  assert.equal(receipts.length, 1); assert.ok(receipts[0].runtimeCommit.receiptId);
  assert.deepEqual(receipts[0].result, recovery.resolution.result);
}
assert.notEqual(starts[0].runId, starts[1].runId);
const cancel = item.wire.find(row => row.message.method === 'cancel').message;
assert.equal(cancel.reason, 'session_closed'); assert.equal(cancel.runId, starts[0].runId);
assert.equal(post.before.wire, 41); assert.equal(post.after.wire, 107);
assert.equal(post.before.http, 1); assert.equal(post.after.http, 2);
assert.ok(item.http.every(row => row.status === 200));
const text = message => typeof message.content === 'string' ? message.content : message.content.map(block => block.text ?? '').join('');
assert.deepEqual(item.http[1].body.messages.map(message => ({role: message.role, text: text(message)})), [
  {role: 'user', text: 'Reply only B_PREPARED_CONSUMER_OK.'},
  {role: 'user', text: 'B_POST_DISPOSE_NEW_INPUT'},
]);
const assistant = after.filter(entry => entry.type === 'durable_message');
assert.equal(assistant.length, 1); assert.equal(assistant[0].sequence, 32);
assert.equal(text(assistant[0].message), 'B_PREPARED_CONSUMER_OK');
assert.deepEqual(assistant[0].message, finals[1].payload.result.finalMessage);
assert.ok(assistant[0].runtimeCommit.receiptId);
assert.equal(item.settlements.length, 2);
for (const [index, accounting] of item.settlements.entries()) {
  assert.equal(accounting.invocationId, starts[index].runId + ':model:1');
  assert.equal(accounting.attempts[0].status, index ? 'completed' : 'cancelled');
  const call = item.wire.find(row => row.message.payload?.operation === 'settle_invocation'
    && row.message.payload.context.invocationId === accounting.invocationId).message;
  const reply = item.wire.find(row => row.message.inReplyTo === call.messageId).message;
  assert.equal(reply.ok, true); assert.deepEqual(reply.payload.accounting, accounting);
}
assert.equal(report.disk.records.length, 0); assert.equal(report.disk.pending.length, 1);
assert.deepEqual(JSON.parse(JSON.parse(report.disk.pending[0].body).requestBody), item.http[0].body);
for (const pid of [report.pid, ...report.children.map(child => child.pid), ...item.sidecarPids.map(child => child.pid)]) {
  assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
}
await assert.rejects(access(report.root), {code: 'ENOENT'});
const result = {readerPid: process.pid, source: source.pathname, verificationPassed: true,
  interpretation: 'Direct Session.dispose does not prevent a subsequent turn on the same Session with native InMemoryTranscriptWriter; a new default stdio child and actual model request completed.',
  runs: starts.map(start => ({runId: start.runId, turnId: start.turnId, recovery: ledger.recover(start)})),
  entries: [before.length, after.length], wireAdded: post.after.wire - post.before.wire, httpAdded: 1,
  assistantReceipt: assistant[0].runtimeCommit.receiptId,
  limits: 'Exported memory snapshots are audit copies, not persistence or restart evidence. Second submit omitted invocationLogSink/observation; no second provider log or trace reconstruction claim.',
  cleanup: 'all owned original processes and temporary directory absent'};
await writeFile(new URL('./artifacts/prepared-session-stdio-memory-post-dispose-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
