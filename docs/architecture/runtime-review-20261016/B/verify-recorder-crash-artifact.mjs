import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const consumed = process.argv.includes('--consumed');
const resubmit = process.argv.includes('--resubmit');
const postResumeQuery = process.argv.includes('--post-resume-query');
const gatewayStart = process.argv.includes('--gateway-start');
if (gatewayStart) assert.ok(postResumeQuery, '--gateway-start requires --post-resume-query');
if (postResumeQuery) assert.ok(resubmit, '--post-resume-query requires --resubmit');
if (resubmit) assert.ok(consumed, '--resubmit requires --consumed');
const projected = consumed || process.argv.includes('--projected');
const sourceName = gatewayStart ? 'recorder-crash-sdk-new-run-v2.json' : postResumeQuery ? 'recorder-crash-resubmit-final-query.json' : resubmit ? 'recorder-crash-new-turn-resubmit.json' : consumed ? 'recorder-consumed-host-crash-v4.json' : projected ? 'recorder-projected-host-crash.json' : 'recorder-partial-host-crash.json';
const report = JSON.parse(await readFile(artifact(sourceName), 'utf8'));
assert.equal(report.passed, true); assert.equal(report.cleaned, true);
const original = report.checkpoint.item, resume = report.resume, item = resume.cases[0];
assert.equal(resume.passed, true); assert.equal(resume.cleaned, true); assert.equal(resume.cases.length, 1);
assert.deepEqual(report.children.find(child => child.pid === report.checkpoint.pid), {
  ...report.children.find(child => child.pid === report.checkpoint.pid), code: null, signal: 'SIGKILL'});
const old = original.disk.entries, final = item.disk.entries;
assert.deepEqual(old, report.rawAfterKill.trim().split('\n').map(JSON.parse));
assert.equal(report.rawAfterKill, original.rawTranscript); assert.equal(report.rawAfterColdQuery, original.rawTranscript);
assert.equal(item.importedRaw, original.rawTranscript); assert.ok(item.finalRaw.startsWith(original.rawTranscript));
assert.deepEqual(final, item.finalRaw.trim().split('\n').map(JSON.parse));
assert.deepEqual(final.slice(0, old.length), old);
assert.equal(old.length, consumed ? 85 : projected ? 89 : 86); assert.equal(final.length, resubmit ? 183 : old.length + 22);
assert.deepEqual(original.disk.diagnostics, []); assert.deepEqual(item.disk.diagnostics, []);
for (const entries of [old, final]) {
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
}
assert.deepEqual(JSON.parse(JSON.stringify(replayTranscriptEntries(old))), original.disk.replay);
assert.deepEqual(JSON.parse(JSON.stringify(replayTranscriptEntries(final))), item.disk.replay);
const starts = final.filter(entry => entry.type === 'agent_loop_operation_started');
assert.equal(starts.length, 2); const [oldStart, newStart] = starts;
const ledger = new SessionAgentLoopOperationLedger({sessionId: oldStart.sessionId, transcript: {}, restoredEntries: final});
assert.deepEqual(ledger.recover(oldStart), {state: 'incomplete'});
assert.deepEqual(original.disk.recovery, {state: 'incomplete'});
assert.deepEqual(item.disk.recoveries[0].recovery, {state: 'incomplete'});
const fresh = ledger.recover(newStart);
assert.equal(fresh.state, 'terminal'); assert.equal(fresh.resolution.outcome, 'completed');
assert.equal(fresh.resolution.result.type, 'success');
assert.deepEqual(JSON.parse(JSON.stringify(fresh)), item.disk.recoveries[1].recovery);
const calls = old.filter(entry => entry.type === 'tool_call'), domain = old.filter(entry => entry.type === 'tool_result');
assert.equal(calls.length, 2); assert.equal(domain.length, projected ? 2 : 1);
const ids = calls.map(entry => entry.call.id); assert.equal(new Set(ids).size, 2);
assert.equal(domain[0].sequence, consumed ? 80 : 86); assert.equal(domain[0].result.toolCallId, ids[0]);
assert.equal(original.resultWrites, projected ? 2 : 1); assert.equal(original.savedResults.length, original.resultWrites); assert.equal(original.saveAttempts.length, 2);
assert.deepEqual(original.savedResults[0].result, domain[0].result);
assert.equal(original.executions.length, 2); assert.equal(original.permissions.length, 2);
for (const [index, id] of ids.entries()) {
  const attempt = original.saveAttempts[index].result;
  assert.equal(attempt.toolCallId, id); assert.equal(attempt.type, 'success'); assert.equal(attempt.data.exitCode, 0);
  assert.equal(attempt.data.timedOut, false);
  assert.equal(attempt.data.command, consumed ? `echo B_RECORDER_${index + 1} >> effects.log` : `printf 'B_RECORDER_${index + 1}\\n' >> effects.log`);
  assert.equal(original.executions[index].toolCallId, id);
  assert.deepEqual(original.permissions[index], calls[index].call.input);
  assert.deepEqual(original.executions[index].input, calls[index].call.input);
}
const expectedEffects = 'B_RECORDER_1\nB_RECORDER_2\n';
for (const observed of [original.effects, report.effectsAfterKill, item.effectsBefore]) assert.equal(observed, expectedEffects);
assert.equal(item.effectsAfter, resubmit ? expectedEffects.repeat(2) : expectedEffects);
for (const type of ['tool_call', 'tool_result', 'tool_result_message']) {
  assert.deepEqual(final.filter(entry => entry.type === type && (!resubmit || entry.turnId === oldStart.turnId)), old.filter(entry => entry.type === type));
}
const projections = old.filter(entry => entry.type === 'tool_result_message');
assert.equal(projections.length, projected ? 1 : 0);
if (projected) {
  assert.equal(report.cut, consumed ? 'second-provider-complete-before-stream-delivery' : 'projected-results-before-next-prepare');
  assert.equal(projections[0].sequence, consumed ? 83 : 89); assert.ok(projections[0].runtimeCommit.receiptId);
  assert.deepEqual(projections[0].runtimeCommit.input, projections[0].message);
  assert.deepEqual(projections[0].message.content.map(block => block.toolCallId), ids);
  for (const [index, block] of projections[0].message.content.entries()) {
    assert.equal(block.isError, undefined); assert.deepEqual(block.raw, domain[index].result);
    assert.deepEqual(original.savedResults[index].result, domain[index].result);
  }
  assert.deepEqual(original.nextPrepareInput.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result'), projections[0].message.content);
}
assert.equal(old.filter(entry => entry.type === 'turn_result').length, 0);
assert.deepEqual(old.filter(entry => entry.type === 'step_completed').map(entry => entry.outcome), projected ? ['completed'] : []);
assert.equal(old.filter(entry => entry.type === 'agent_loop_operation_terminal').length, 0);
const oldReplay = original.disk.replay;
assert.equal(oldReplay.messages.length, 1); assert.equal(oldReplay.messages[0].role, 'user');
assert.deepEqual(oldReplay.diagnostics, Array.from({length: projected ? 2 : 1}, () => ({code: 'transcript_entry_invalid', severity: 'warning',
  message: 'Skipping durable message for incomplete turn ' + oldStart.turnId + '.'})));
assert.deepEqual(item.diagnostics, oldReplay.diagnostics); assert.deepEqual(item.snapshot.messages, oldReplay.messages);
const wire = original.wire.map(row => row.message);
const batches = wire.filter(message => message.payload?.operation === 'execute_batch');
assert.equal(batches.length, 1); const batch = batches[0];
assert.deepEqual(batch.payload.calls, calls.map(entry => ({name: 'bash', arguments: entry.call.input, toolCallId: entry.call.id})));
const batchResponses = wire.filter(message => message.inReplyTo === batch.messageId);
assert.equal(batchResponses.length, projected ? 1 : 0);
if (projected) {
  assert.equal(batchResponses[0].ok, true);
  assert.deepEqual(batchResponses[0].payload.results, domain.map(entry => entry.result));
}
assert.equal(wire.some(message => message.final), false);
assert.equal(original.http.length, consumed ? 2 : 1); assert.equal(original.disk.logs.length, consumed ? 2 : 1);
const log = original.disk.logs.find(log => log.logicalCallId === oldStart.runId + ':model:1');
assert.equal(log.logicalCallId, oldStart.runId + ':model:1');
assert.equal(log.httpStatus, 200); assert.equal(log.responseComplete, true); assert.equal(log.outcome, 'success');
assert.deepEqual(JSON.parse(log.requestBody), original.http[0].body);
const chunks = body => body.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
  .flatMap(line => JSON.parse(line.slice(6)).choices ?? []);
const providerCalls = new Map();
for (const fragment of chunks(log.responseBody).flatMap(choice => choice.delta?.tool_calls ?? [])) {
  const call = providerCalls.get(fragment.index) ?? {id: '', name: '', arguments: ''};
  if (fragment.id) {if (call.id) assert.equal(call.id, fragment.id); call.id = fragment.id;}
  call.name += fragment.function?.name ?? ''; call.arguments += fragment.function?.arguments ?? '';
  providerCalls.set(fragment.index, call);
}
assert.deepEqual([...providerCalls.values()].map(call => ({id: call.id, name: call.name, input: JSON.parse(call.arguments)})),
  calls.map(entry => ({id: entry.call.id, name: entry.call.name, input: entry.call.input})));
if (consumed) {
  assert.equal(original.preparations.length, 2);
  const second = original.disk.logs.find(log => log.logicalCallId === oldStart.runId + ':model:2');
  assert.equal(second.httpStatus, 200); assert.equal(second.responseComplete, true); assert.equal(second.outcome, 'success');
  assert.deepEqual(JSON.parse(second.requestBody), original.http[1].body);
  const body = original.http[1].body;
  assert.deepEqual(body.messages.map(message => message.role), ['user', 'assistant', 'tool', 'tool']);
  assert.deepEqual(body.messages[0], original.http[0].body.messages[0]);
  assert.deepEqual(body.messages[1].tool_calls.map(call => ({id: call.id, name: call.function.name, input: JSON.parse(call.function.arguments)})),
    calls.map(entry => ({id: entry.call.id, name: entry.call.name, input: entry.call.input})));
  assert.deepEqual(body.messages.slice(2), projections[0].message.content.map(block => ({role: 'tool', tool_call_id: block.toolCallId,
    content: block.content.map(part => part.text).join('\n')})));
  assert.equal(body.tool_choice, 'none'); assert.equal(body.tools, undefined);
  assert.equal(chunks(second.responseBody).map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_DONE');
  assert.equal(original.secondProviderEvents.filter(event => event.type === 'text_delta').map(event => event.text).join(''), 'B_RECORDER_DONE');
  assert.deepEqual(original.secondProviderEvents.filter(event => event.type === 'message_end').map(event => event.finishReason), ['stop']);
  assert.equal(wire.some(message => message.payload?.events?.some(event => event.type === 'text_delta')), false);
  assert.equal(old.filter(entry => entry.type === 'model_request').length, 2);
  assert.equal(old.filter(entry => entry.type === 'step_started').length, 2);
}
const registryBefore = JSON.parse(report.registryAfterKill), registryAfter = JSON.parse(report.registryAfterColdQuery);
assert.equal(registryBefore.records.length, 1); assert.equal(registryAfter.records.length, 1);
const beforeRecord = registryBefore.records[0], afterRecord = registryAfter.records[0];
assert.equal(beforeRecord.ownerPid, report.checkpoint.pid); assert.equal(beforeRecord.state, 'running');
assert.equal(afterRecord.state, 'interrupted'); assert.equal(afterRecord.revision, beforeRecord.revision + 1);
const eventCount = projected ? 12 : 6;
assert.equal(beforeRecord.lastSeq, eventCount); assert.equal(afterRecord.lastSeq, eventCount);
const expectedRecord = {...beforeRecord, state: 'interrupted', revision: beforeRecord.revision + 1, updatedAt: afterRecord.updatedAt};
assert.deepEqual(afterRecord, expectedRecord); assert.deepEqual(registryAfter.events, registryBefore.events);
assert.equal(item.registryBefore, report.registryAfterColdQuery);
if (!gatewayStart) assert.equal(item.registryAfter, item.registryBefore);
else {
  const updated = JSON.parse(item.registryAfter);
  assert.equal(updated.records.length, 2);
  assert.deepEqual(updated.records.find(record => record.runId === oldStart.runId), afterRecord);
  for (const [key, events] of Object.entries(registryAfter.events)) assert.deepEqual(updated.events[key], events);
}
const cold = original.disk.cold, query = cold.beforeQuery;
assert.deepEqual(cold.afterQuery, query); assert.equal(cold.creations, 0);
assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
assert.equal(query.get.state, 'interrupted'); assert.equal(query.get.lastSeq, eventCount); assert.equal(query.get.result, undefined);
assert.deepEqual(query.get, query.reattach);
assert.deepEqual(query.events.events.map(row => row.seq), Array.from({length: eventCount}, (_, index) => index + 1));
assert.deepEqual(cold.replayEvents, query.events.events.map(row => row.event));
assert.equal(cold.replayEvents.some(event => ['turn_completed', 'error'].includes(event.type)), false);
const finished = cold.replayEvents.filter(event => event.type === 'tool_call_finished');
assert.equal(finished.length, projected ? 2 : 0);
if (projected) {
  assert.deepEqual(finished.map(event => event.toolCallId), ids);
  for (const [index, event] of finished.entries()) {
    assert.equal(event.ok, true);
    assert.equal(event.resultPreview, domain[index].result.content.map(block => block.text).join('\n'));
    assert.equal(cold.replayEvents.find(detail => detail.type === 'tool_result_detail_available' && detail.toolCallId === event.toolCallId).fullText, event.resultPreview);
  }
}
assert.deepEqual(cold.replayEvents.filter(event => event.type === 'tool_call_started').map(event => event.toolCallId), ids);
const {sessionKey, ...getFields} = query.get;
assert.deepEqual(query.sdk.get, {sessionId: sessionKey, ...getFields}); assert.deepEqual(query.sdk.observe, query.events);
assert.deepEqual(query.sdk.result, {status: 'result_unknown', recovery: {sessionId: oldStart.sessionId, runId: oldStart.runId}});
assert.equal(query.sdk.resultError, undefined);
assert.deepEqual(item.storageConfig, original.storageConfig); assert.equal(item.transcriptPath, original.transcriptPath);
assert.equal(item.retryError.code, 'duplicate_turn_start'); assert.equal(item.afterRetry.disk.entries.length, old.length + 1);
assert.deepEqual(item.afterRetry.disk.entries.slice(0, old.length), old);
assert.equal(item.afterRetry.disk.entries.at(-1).type, 'session_metadata');
for (const key of ['http', 'wire', 'preparations', 'toolExecutions']) assert.equal(item.afterRetry[key], 0);
assert.equal(item.toolExecutions, resubmit ? 2 : 0); assert.equal(item.http.length, resubmit ? 2 : 1); assert.equal(item.http[0].status, 200);
assert.deepEqual(item.http[0].body.messages, [...original.http[0].body.messages,
  {role: 'user', content: resubmit ? original.gatewayInput.message : 'Reply only B_RECORDER_RESUME_OK. Do not call tools.'}]);
assert.equal(item.http[0].body.tool_choice, resubmit ? 'auto' : 'none');
assert.equal(item.http[0].body.messages.some(message => message.role === 'tool' || message.tool_calls), false);
assert.equal(item.disk.logs.length, resubmit ? 2 : 1);
const newLog = item.disk.logs.find(log => log.logicalCallId === newStart.runId + ':model:1');
assert.equal(newLog.logicalCallId, newStart.runId + ':model:1');
for (const field of ['sessionId', 'turnId', 'runId']) assert.equal(newLog[field], newStart[field]);
assert.deepEqual(JSON.parse(newLog.requestBody), item.http[0].body);
assert.equal(newLog.responseComplete, true); assert.equal(newLog.outcome, 'success');
if (!resubmit) assert.equal(chunks(newLog.responseBody).map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_RESUME_OK');
else {
  assert.equal(item.newInput, original.gatewayInput.message);
  const freshCalls = final.filter(entry => entry.type === 'tool_call' && entry.turnId === newStart.turnId);
  const freshResults = final.filter(entry => entry.type === 'tool_result' && entry.turnId === newStart.turnId);
  const freshProjections = final.filter(entry => entry.type === 'tool_result_message' && entry.turnId === newStart.turnId);
  assert.equal(freshCalls.length, 2); assert.equal(freshResults.length, 2); assert.equal(freshProjections.length, 1);
  assert.equal(new Set([...ids, ...freshCalls.map(entry => entry.call.id)]).size, 4);
  assert.notEqual(newStart.runId, oldStart.runId); assert.notDeepEqual(newStart.binding, oldStart.binding);
  const actualCalls = new Map();
  for (const fragment of chunks(newLog.responseBody).flatMap(choice => choice.delta?.tool_calls ?? [])) {
    const call = actualCalls.get(fragment.index) ?? {id: '', name: '', arguments: ''};
    if (fragment.id) {if (call.id) assert.equal(call.id, fragment.id); call.id = fragment.id;}
    call.name += fragment.function?.name ?? ''; call.arguments += fragment.function?.arguments ?? '';
    actualCalls.set(fragment.index, call);
  }
  assert.deepEqual([...actualCalls.values()].map(call => ({id: call.id, name: call.name, input: JSON.parse(call.arguments)})),
    freshCalls.map(entry => ({id: entry.call.id, name: entry.call.name, input: entry.call.input})));
  assert.equal(item.permissions.length, 2); assert.equal(item.executions.length, 2);
  for (const [index, entry] of freshCalls.entries()) {
    assert.equal(entry.call.input.command, `echo B_RECORDER_${index + 1} >> effects.log`);
    assert.deepEqual(item.permissions[index], entry.call.input);
    assert.deepEqual(item.executions[index], {input: entry.call.input, toolCallId: entry.call.id});
    const result = freshResults[index].result;
    assert.equal(result.toolCallId, entry.call.id); assert.equal(result.type, 'success');
    assert.equal(result.data.exitCode, 0); assert.equal(result.data.command, entry.call.input.command);
    assert.deepEqual(freshProjections[0].message.content[index].raw, result);
  }
  assert.deepEqual(freshProjections[0].runtimeCommit.input, freshProjections[0].message);
  assert.notEqual(freshProjections[0].runtimeCommit.receiptId, projections[0].runtimeCommit.receiptId);
  const secondBody = item.http[1].body;
  assert.deepEqual(secondBody.messages.slice(0, 2), item.http[0].body.messages);
  assert.deepEqual(secondBody.messages.map(message => message.role), ['user', 'user', 'assistant', 'tool', 'tool']);
  assert.deepEqual(secondBody.messages[2].tool_calls.map(call => call.id), freshCalls.map(entry => entry.call.id));
  assert.deepEqual(secondBody.messages.slice(3), freshProjections[0].message.content.map(block => ({role: 'tool', tool_call_id: block.toolCallId,
    content: block.content.map(part => part.text).join('\n')})));
  assert.equal(secondBody.tool_choice, 'none'); assert.equal(secondBody.tools, undefined);
  const secondLog = item.disk.logs.find(log => log.logicalCallId === newStart.runId + ':model:2');
  assert.deepEqual(JSON.parse(secondLog.requestBody), secondBody);
  assert.equal(secondLog.httpStatus, 200); assert.equal(secondLog.responseComplete, true); assert.equal(secondLog.outcome, 'success');
  for (const field of ['sessionId', 'turnId', 'runId']) assert.equal(secondLog[field], newStart[field]);
  assert.equal(chunks(secondLog.responseBody).map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_DONE');
}
assert.deepEqual(item.events.filter(event => event.type === 'turn_completed').map(event => event.result), [fresh.resolution.result]);
const finalWire = item.wire.map(row => row.message).filter(message => message.final);
assert.equal(finalWire.length, 1); assert.equal(finalWire[0].outcome, 'completed');
const hostResult = structuredClone(finalWire[0].payload.result);
hostResult.finalMessage.metadata.moduleId = 'pilotdeck-agent-loop';
assert.deepEqual(hostResult, fresh.resolution.result);
if (postResumeQuery) {
  const after = report.afterResumeQuery;
  assert.notEqual(after.pid, original.disk.pid); assert.notEqual(after.pid, resume.pid);
  assert.equal(report.children.find(child => child.pid === after.pid).code, 0);
  assert.deepEqual(after.entries, final); assert.deepEqual(after.diagnostics, []);
  assert.deepEqual(after.replay, item.disk.replay); assert.deepEqual(after.recovery, {state: 'incomplete'});
  assert.deepEqual(after.logs, original.disk.logs);
  assert.deepEqual(after.cold, cold);
  assert.equal(report.rawAfterResumeQuery, item.finalRaw);
  assert.equal(report.effectsAfterResumeQuery, expectedEffects.repeat(2));
  assert.equal(report.registryAfterResumeQuery, gatewayStart ? item.registryAfter : report.registryAfterColdQuery);
}
if (gatewayStart) {
  const live = item.gateway, coldNew = report.newRunColdQuery;
  assert.equal(live.creations, 1);
  assert.deepEqual(live.sdkResult, {status: 'completed', output: 'B_RECORDER_DONE', usage: {}, finishReason: 'completed'});
  assert.equal(live.first.get.state, 'completed'); assert.equal(live.first.get.runId, newStart.runId);
  assert.equal(live.first.get.lastSeq, 18); assert.equal(live.first.get.revision, 19);
  assert.deepEqual(live.first.get, live.first.reattach); assert.deepEqual(live.first, live.after);
  assert.deepEqual(live.replay, live.first.events.events.map(row => row.event));
  assert.equal(live.replay.length, 18); assert.equal(live.replay.at(-1).type, 'turn_completed');
  assert.equal(live.replay.at(-1).finishReason, 'completed');
  assert.deepEqual(live.beforeCounts, {http: 2, tools: 2}); assert.deepEqual(live.afterCounts, live.beforeCounts);
  assert.equal(live.transcriptUnchanged, true); assert.equal(live.effectsUnchanged, true);
  assert.equal(live.sdkEvents.at(-1).type, 'result'); assert.equal(live.sdkEvents.at(-1).status, 'completed');
  const freshCalls = final.filter(entry => entry.type === 'tool_call' && entry.turnId === newStart.turnId);
  assert.deepEqual(live.sdkEvents.filter(event => event.type === 'tool.started').map(event => event.toolCallId), freshCalls.map(entry => entry.call.id));
  assert.deepEqual(live.sdkEvents.filter(event => event.type === 'tool.completed').map(event => ({id: event.toolCallId, ok: event.ok})),
    freshCalls.map(entry => ({id: entry.call.id, ok: true})));
  assert.deepEqual(coldNew.entries, final); assert.deepEqual(coldNew.replay, item.disk.replay);
  assert.deepEqual(coldNew.logs, item.disk.logs);
  assert.deepEqual(coldNew.cold.beforeQuery, live.first); assert.deepEqual(coldNew.cold.afterQuery, live.first);
  assert.deepEqual(coldNew.cold.replayEvents, live.replay);
  assert.equal(coldNew.cold.creations, 0); assert.equal(coldNew.cold.transcriptUnchanged, true); assert.equal(coldNew.cold.effectsUnchanged, true);
  assert.deepEqual(live.first.sdk.resultError, {name: 'PilotDeckError', code: 'run_not_found', message: 'Run b-recorder-resumed-new is not registered.'});
  assert.equal(live.first.sdk.result, undefined);
  const {sessionKey: newSessionKey, ...fields} = live.first.get;
  assert.deepEqual(live.first.sdk.get, {sessionId: newSessionKey, ...fields});
  assert.deepEqual(live.first.sdk.observe, live.first.events);
  const records = JSON.parse(item.registryAfter);
  const record = records.records.find(row => row.runId === newStart.runId);
  assert.equal(record.state, 'completed'); assert.equal(record.ownerPid, resume.pid);
  assert.equal(record.lastSeq, 18); assert.equal(record.revision, 19);
  const material = JSON.parse(record.requestMaterial), {runId, ...inputMaterial} = item.gatewayInput;
  assert.deepEqual(material, inputMaterial);
  assert.equal(runId, newStart.runId);
}
assert.equal(report.cleanup.length, 2);
for (const cleanup of report.cleanup) {
  assert.equal(cleanup.aliveBeforeManualCleanup, true); assert.deepEqual(cleanup.actions, ['SIGTERM']); assert.equal(cleanup.aliveAfter, false);
}
for (const child of report.children.filter(child => child.pid !== report.checkpoint.pid)) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
for (const child of resume.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
for (const child of item.sidecars) assert.deepEqual(child.exit, {code: 0, signal: null});
const pids = [...new Set([report.pid, ...report.children.map(child => child.pid), ...report.cleanup.map(row => row.pid),
  resume.pid, ...resume.children.map(child => child.pid), ...item.sidecars.map(child => child.pid)])];
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
for (const root of [report.root, report.checkpoint.root, resume.root]) await assert.rejects(access(root), error => error.code === 'ENOENT');
const verification = {pid: process.pid, passed: true, source: artifact(sourceName).pathname,
  host: report.checkpoint.pid, oldEntries: old.length, finalEntries: final.length, ids, effects: 2, domainResults: domain.length,
  projectedResults: projected ? 2 : 0, projectionReceipt: projections[0]?.runtimeCommit.receiptId,
  oldLedger: 'incomplete unchanged', gateway: 'running -> interrupted; original events only', eventCount,
  sdkResult: 'result_unknown', originalHttp: original.http.length, secondProviderCompleted: consumed,
  newRun: newStart.runId, newHttp: item.http.length, toolExecutions: item.toolExecutions,
  effectsAfter: item.effectsAfter, explicitNewTurnResubmit: resubmit,
  sdkNewRun: gatewayStart ? {runId: newStart.runId, liveResult: item.gateway.sdkResult,
    durableState: item.gateway.first.get.state, events: item.gateway.replay.length,
    coldPid: report.newRunColdQuery.pid, coldCreatesSession: report.newRunColdQuery.cold.creations,
    coldSdkResultError: report.newRunColdQuery.cold.beforeQuery.sdk.resultError} : undefined,
  postResumeQuery: postResumeQuery ? {pid: report.afterResumeQuery.pid, state: report.afterResumeQuery.cold.beforeQuery.get.state,
    oldEventsUnchanged: true, sdkResult: report.afterResumeQuery.cold.beforeQuery.sdk.result,
    transcriptUnchanged: true, effectsUnchanged: true, registryUnchanged: true, oldLedger: report.afterResumeQuery.recovery} : undefined,
  restoredRequestTools: 0, projectionWarnings: oldReplay.diagnostics, manualCleanup: report.cleanup, cleanedPids: pids,
  limits: report.boundary + '; incomplete-turn assistant/tool history excluded from new model request; SDK interrupted branch does not exercise completed result event-read scope'};
await writeFile(artifact(gatewayStart ? 'recorder-crash-sdk-new-run-verification.json' : postResumeQuery ? 'recorder-crash-resubmit-final-query-verification.json' : resubmit ? 'recorder-crash-new-turn-resubmit-verification.json' : consumed ? 'recorder-consumed-host-crash-verification.json' : projected ? 'recorder-projected-host-crash-verification.json' : 'recorder-partial-host-crash-verification.json'), JSON.stringify(verification, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(verification));
