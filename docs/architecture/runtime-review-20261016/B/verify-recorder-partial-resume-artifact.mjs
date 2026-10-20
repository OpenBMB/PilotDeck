import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const samePath = process.argv.includes('--same-path');
const original = JSON.parse(await readFile(artifact(samePath ? 'recorder-same-path-recovery.json' : 'recorder-real-before-save-gateway.json'), 'utf8'));
const nestedReports = samePath ? original.cases.map(item => item.samePath) : [];
const report = samePath ? {passed: original.passed, cleaned: original.cleaned, root: original.root, pid: original.pid,
  source: artifact('recorder-same-path-recovery.json').pathname, children: original.children,
  cases: nestedReports.flatMap(item => item.cases), boundary: nestedReports[0].boundary}
  : JSON.parse(await readFile(artifact('recorder-partial-native-resume.json'), 'utf8'));
const text = blocks => blocks.map(block => block.text ?? '').join('\n');
assert.equal(original.passed, true); assert.equal(report.passed, true); assert.equal(report.cleaned, true);
assert.deepEqual(report.cases.map(item => item.variant), ['normal', 'before-write-error', 'before-write-unknown']);
const summaries = [];
for (const item of report.cases) {
  const source = original.cases.find(row => row.variant === item.variant), fault = item.variant !== 'normal';
  assert.ok(source); assert.equal(item.importedRaw, source.rawTranscript);
  assert.ok(item.finalRaw.startsWith(item.importedRaw));
  const entries = item.disk.entries, oldEntries = source.disk.entries, retryEntries = item.afterRetry.disk.entries;
  if (!samePath) assert.equal(oldEntries.length, fault ? 92 : 103);
  assert.equal(entries.length, oldEntries.length + 22);
  if (samePath) {
    assert.deepEqual(item.storageConfig, source.storageConfig);
    assert.equal(item.transcriptPath, source.transcriptPath);
    assert.equal(item.effectsBefore, source.effects); assert.equal(item.effectsAfter, source.effects);
    assert.equal(item.registryBefore, item.registryAfter);
    assert.deepEqual(source.afterResumeGateway.before, source.gateway.first);
    assert.deepEqual(source.afterResumeGateway.after, source.gateway.first);
    assert.deepEqual(source.afterResumeGateway.replay, source.gateway.live);
    assert.equal(source.afterResumeGateway.creations, 0); assert.equal(source.afterResumeGateway.transcriptUnchanged, true);
  }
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
  const byType = (list, type) => list.filter(entry => entry.type === type);
  for (const type of ['tool_call', 'tool_result', 'tool_result_message']) {
    assert.deepEqual(byType(entries, type), byType(oldEntries, type));
  }
  const calls = byType(entries, 'tool_call'), domain = byType(entries, 'tool_result'), projections = byType(entries, 'tool_result_message');
  assert.equal(calls.length, 2); assert.equal(domain.length, fault ? 1 : 2); assert.equal(projections.length, 1);
  const ids = calls.map(entry => entry.call.id), projected = projections[0].message.content;
  assert.equal(projected.length, 2);
  assert.deepEqual(item.snapshot.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result'), projected);
  for (const [index, block] of projected.entries()) {
    assert.equal(block.toolCallId, ids[index]); assert.equal(block.isError === true, fault);
    if (fault) {
      assert.equal(block.raw.error.code, 'tool_execution_failed'); assert.equal(block.raw.metadata.recovery.repeatedFailure, true);
    } else assert.deepEqual(block.raw, domain[index].result);
  }
  assert.equal(domain[0].result.type, 'success');
  if (fault) {
    assert.notDeepEqual(projected[0].content, domain[0].result.content);
    assert.equal(domain.some(entry => entry.result.toolCallId === ids[1]), false);
  }
  assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
  assert.equal(item.preparations.length, 1); assert.equal(item.toolExecutions, 0);
  const http = item.http[0].body;
  assert.equal(http.tool_choice, 'none'); assert.equal(http.max_tokens, 64);
  assert.equal(http.tools.length, 1);
  const expectedMessages = [...source.http[0].body.messages,
    {role: 'assistant', tool_calls: calls.map(entry => ({id: entry.call.id, type: 'function',
      function: {name: entry.call.name, arguments: JSON.stringify(entry.call.input)}}))},
    ...projected.map(block => ({role: 'tool', tool_call_id: block.toolCallId, content: text(block.content)})),
    ...(!fault ? [{role: 'assistant', content: 'B_RECORDER_DONE'}] : []),
    {role: 'user', content: 'Reply only B_RECORDER_RESUME_OK. Do not call tools.'}];
  assert.deepEqual(http.messages, expectedMessages);
  const starts = byType(entries, 'agent_loop_operation_started');
  assert.equal(starts.length, 2); const [oldStart, newStart] = starts;
  assert.equal(newStart.turnId, 'b-recorder-resumed-new');
  assert.notEqual(oldStart.binding.moduleInstanceId, newStart.binding.moduleInstanceId);
  assert.equal(item.preparations[0].invocationId, newStart.runId + ':model:1');
  const ledger = new SessionAgentLoopOperationLedger({sessionId: oldStart.sessionId, transcript: {}, restoredEntries: entries});
  const oldRecovery = ledger.recover(oldStart), newRecovery = ledger.recover(newStart);
  assert.deepEqual(JSON.parse(JSON.stringify(oldRecovery)), source.disk.recovery);
  assert.equal(oldRecovery.state, fault ? 'result_unknown' : 'terminal');
  assert.equal(newRecovery.state, 'terminal'); assert.equal(newRecovery.resolution.outcome, 'completed');
  assert.equal(newRecovery.resolution.result.type, 'success');
  for (const [index, start] of starts.entries()) {
    assert.deepEqual(JSON.parse(JSON.stringify(ledger.recover(start))), item.disk.recoveries[index].recovery);
  }
  assert.equal(item.disk.logs.length, 1); const log = item.disk.logs[0];
  assert.equal(log.logicalCallId, item.preparations[0].invocationId);
  for (const field of ['sessionId', 'turnId', 'runId']) assert.equal(log[field], newStart[field]);
  assert.equal(log.httpStatus, 200); assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
  assert.deepEqual(JSON.parse(log.requestBody), http);
  const finalText = log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
    .flatMap(line => JSON.parse(line.slice(6)).choices ?? []).map(choice => choice.delta?.content ?? '').join('');
  assert.equal(finalText, 'B_RECORDER_RESUME_OK');
  const completed = item.events.filter(event => event.type === 'turn_completed');
  assert.equal(completed.length, 1); assert.deepEqual(completed[0].result, newRecovery.resolution.result);
  assert.equal(text(completed[0].result.finalMessage.content), finalText);
  const wire = item.wire.map(row => row.message);
  assert.equal(wire.filter(message => message.method === 'execute').length, 1);
  assert.equal(wire.filter(message => message.module === 'capability' && message.payload?.operation === 'execute_batch').length, 0);
  const finals = wire.filter(message => message.final && message.operationId === newStart.operationId);
  assert.equal(finals.length, 1); assert.equal(finals[0].outcome, 'completed');
  for (const field of ['runId', 'operationId', 'requestId']) assert.equal(finals[0][field], newStart[field]);
  const expectedHost = structuredClone(finals[0].payload.result);
  expectedHost.finalMessage.metadata = {...expectedHost.finalMessage.metadata, moduleId: 'pilotdeck-agent-loop'};
  assert.deepEqual(expectedHost, completed[0].result);
  for (const child of item.sidecars) assert.deepEqual(child.exit, {code: 0, signal: null});
  summaries.push({variant: item.variant, importedEntries: oldEntries.length, afterRetryEntries: retryEntries.length,
    finalEntries: entries.length, ids, domainResults: domain.length, projectionReceipt: projections[0].runtimeCommit.receiptId,
    oldRun: oldStart.runId, newRun: newStart.runId, oldLedger: oldRecovery.state, oldLedgerUnchanged: true,
    newOutcome: 'completed', http: 1, exportedProviderLogs: 1, toolExecutions: 0, reader: item.disk.pid});
}
for (const child of [...report.children, ...nestedReports.flatMap(item => item.children)]) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
const pids = [...new Set([report.pid, ...report.children.map(child => child.pid), ...report.cases.flatMap(item => item.sidecars.map(child => child.pid)),
  ...nestedReports.flatMap(item => [item.pid, ...item.children.map(child => child.pid)]),
  ...(samePath ? original.cases.flatMap(item => item.sidecars.map(child => child.pid)) : [])])];
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
await assert.rejects(access(report.root), error => error.code === 'ENOENT');
for (const nested of nestedReports) {assert.equal(nested.passed, true); assert.equal(nested.cleaned, true); await assert.rejects(access(nested.root), error => error.code === 'ENOENT');}
const verification = {pid: process.pid, passed: true, source: report.source, summaries, cleanedPids: pids,
  limits: report.boundary + '; new provider logs exported and correlated; tools advertised but toolChoice none and guarded execute; old unknown remains unresolved'};
await writeFile(artifact(samePath ? 'recorder-same-path-resume-verification.json' : 'recorder-partial-native-resume-verification.json'), JSON.stringify(verification, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(verification));
