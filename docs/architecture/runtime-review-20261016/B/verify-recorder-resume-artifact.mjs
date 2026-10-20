import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const original = JSON.parse(await readFile(new URL('./artifacts/recorder-real-gateway-v2.json', import.meta.url), 'utf8'));
const report = JSON.parse(await readFile(new URL('./artifacts/recorder-native-resume.json', import.meta.url), 'utf8'));
assert.equal(report.passed, true); assert.equal(report.cleaned, true);
assert.equal(report.cases.length, 2);
const summaries = [];
for (const item of report.cases) {
  const source = original.cases.find(row => row.variant === item.variant), unknown = item.variant === 'after-write-unknown';
  assert.ok(source); assert.equal(item.importedRaw, source.rawTranscript);
  assert.ok(item.finalRaw.startsWith(item.importedRaw));
  const entries = item.disk.entries, oldEntries = source.disk.entries, retryEntries = item.afterRetry.disk.entries;
  assert.deepEqual(entries, item.finalRaw.trim().split('\n').map(JSON.parse));
  assert.deepEqual(entries.slice(0, oldEntries.length), oldEntries);
  assert.deepEqual(retryEntries.slice(0, oldEntries.length), oldEntries);
  const appended = retryEntries.slice(oldEntries.length);
  assert.equal(appended.length, 1); assert.equal(appended[0].type, 'session_metadata');
  assert.equal(item.retryError.code, 'duplicate_turn_start');
  assert.deepEqual(item.retryEvents.map(event => event.type), ['session_started']);
  for (const key of ['http', 'wire', 'preparations', 'toolExecutions']) assert.equal(item.afterRetry[key], 0);
  assert.deepEqual(item.diagnostics, []); assert.deepEqual(item.disk.diagnostics, []);
  const oldReplay = replayTranscriptEntries(oldEntries);
  assert.deepEqual(item.snapshot.messages, oldReplay.messages); assert.equal(item.snapshot.status, 'idle');
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  assert.deepEqual(JSON.parse(JSON.stringify(replay)), item.disk.replay);
  const calls = entries.filter(entry => entry.type === 'tool_call');
  const domain = entries.filter(entry => entry.type === 'tool_result');
  const projections = entries.filter(entry => entry.type === 'tool_result_message');
  assert.equal(calls.length, 1); assert.equal(domain.length, 1); assert.equal(projections.length, 1);
  assert.deepEqual(domain[0], oldEntries.find(entry => entry.type === 'tool_result'));
  assert.deepEqual(projections[0], oldEntries.find(entry => entry.type === 'tool_result_message'));
  const id = calls[0].call.id, projected = projections[0].message.content[0];
  assert.equal(domain[0].result.type, 'success'); assert.equal(projected.toolCallId, id);
  assert.equal(projected.isError === true, unknown);
  const snapshotResults = item.snapshot.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result');
  assert.deepEqual(snapshotResults, [projected]);
  if (unknown) {
    assert.equal(projected.raw.error.code, 'tool_execution_failed');
    assert.notDeepEqual(projected.content, domain[0].result.content);
  } else assert.deepEqual(projected.content, domain[0].result.content);
  assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
  assert.equal(item.preparations.length, 1); assert.equal(item.toolExecutions, 0);
  const http = item.http[0].body;
  assert.equal(http.tool_choice, 'none');
  assert.deepEqual(http.messages, [...source.http[1].body.messages,
    {role: 'assistant', content: 'B_RECORDER_DONE'},
    {role: 'user', content: 'Reply only B_RECORDER_RESUME_OK. Do not call tools.'}]);
  const roleTools = http.messages.filter(message => message.role === 'tool');
  assert.deepEqual(roleTools, [{role: 'tool', tool_call_id: id, content: projected.content.map(block => block.text).join('\n')}]);
  const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started');
  assert.equal(starts.length, 2); assert.equal(starts[1].turnId, 'b-recorder-resumed-new');
  assert.notEqual(starts[0].binding.moduleInstanceId, starts[1].binding.moduleInstanceId);
  assert.equal(item.preparations[0].invocationId, starts[1].runId + ':model:1');
  const ledger = new SessionAgentLoopOperationLedger({sessionId: starts[0].sessionId, transcript: {}, restoredEntries: entries});
  assert.deepEqual(JSON.parse(JSON.stringify(ledger.recover(starts[0]))), source.disk.recovery);
  for (const [index, start] of starts.entries()) {
    const recovery = ledger.recover(start);
    assert.deepEqual(JSON.parse(JSON.stringify(recovery)), item.disk.recoveries[index].recovery);
    assert.equal(recovery.state, 'terminal'); assert.equal(recovery.resolution.outcome, 'completed');
    assert.equal(recovery.resolution.result.type, 'success');
  }
  const completed = item.events.filter(event => event.type === 'turn_completed');
  assert.equal(completed.length, 1); assert.equal(completed[0].result.type, 'success');
  assert.equal(completed[0].result.finalMessage.content.map(block => block.text ?? '').join(''), 'B_RECORDER_RESUME_OK');
  const wire = item.wire.map(row => row.message);
  assert.equal(wire.filter(message => message.method === 'execute').length, 1);
  assert.equal(wire.filter(message => message.module === 'capability' && message.payload?.operation === 'execute_batch').length, 0);
  const finals = wire.filter(message => message.final && message.operationId === starts[1].operationId);
  assert.equal(finals.length, 1); assert.equal(finals[0].outcome, 'completed');
  const hostMessage = structuredClone(finals[0].payload.result.finalMessage);
  hostMessage.metadata = {...hostMessage.metadata, moduleId: 'pilotdeck-agent-loop'};
  assert.deepEqual(hostMessage, completed[0].result.finalMessage);
  for (const child of item.sidecars) assert.deepEqual(child.exit, {code: 0, signal: null});
  summaries.push({variant: item.variant, importedEntries: oldEntries.length, afterRetryEntries: retryEntries.length,
    finalEntries: entries.length, oldRun: starts[0].runId, newRun: starts[1].runId, toolCallId: id,
    restoredToolResult: unknown ? 'tool_execution_failed' : 'success', actualHttpHistory: 'exact old request plus original assistant and new user',
    oldOutcome: 'completed unchanged', newOutcome: 'completed', toolExecutions: 0, reader: item.disk.pid});
}
for (const child of report.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
const pids = [report.pid, ...report.children.map(child => child.pid), ...report.cases.flatMap(item => item.sidecars.map(child => child.pid))];
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
await assert.rejects(access(report.root), error => error.code === 'ENOENT');
const verification = {pid: process.pid, passed: true, summaries, cleanedPids: pids,
  limits: report.boundary + '; tools disabled by explicit choice and guarded audit delegate; provider logs generated temporarily but not exported or independently correlated in this batch'};
await writeFile(new URL('./artifacts/recorder-native-resume-verification.json', import.meta.url), JSON.stringify(verification, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(verification));
