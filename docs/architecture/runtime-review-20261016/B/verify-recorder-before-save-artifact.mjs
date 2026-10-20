import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const samePath = process.argv.includes('--same-path');
const sourceName = samePath ? 'recorder-same-path-recovery.json' : 'recorder-real-before-save-gateway.json';
const report = JSON.parse(await readFile(artifact(sourceName), 'utf8'));
const text = blocks => blocks.map(block => block.text ?? '').join('\n');
assert.equal(report.passed, true); assert.equal(report.cleaned, true);
assert.deepEqual(report.cases.map(item => item.variant), ['normal', 'before-write-error', 'before-write-unknown']);
const summaries = [];
for (const item of report.cases) {
  const fault = item.variant !== 'normal', typed = item.variant === 'before-write-unknown';
  const entries = item.disk.entries;
  assert.equal(item.submitError, undefined);
  assert.deepEqual(item.rawTranscript.trim().split('\n').map(JSON.parse), entries);
  assert.deepEqual(item.disk.diagnostics, []);
  if (!samePath) assert.equal(entries.length, fault ? 92 : 103);
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  assert.deepEqual(JSON.parse(JSON.stringify(replay)), item.disk.replay);
  const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started');
  assert.equal(starts.length, 1); const start = starts[0];
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: {}, restoredEntries: entries});
  const recovery = ledger.recover(start);
  if (!fault) {
    assert.equal(recovery.resolution.seedState.readFileState.size, 0);
    assert.equal(recovery.resolution.seedState.writeSnapshots.size, 0);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(recovery)), item.disk.recovery);
  assert.equal(recovery.state, fault ? 'result_unknown' : 'terminal');
  const calls = entries.filter(entry => entry.type === 'tool_call');
  const domain = entries.filter(entry => entry.type === 'tool_result');
  const messages = entries.filter(entry => entry.type === 'tool_result_message');
  assert.equal(calls.length, 2); assert.equal(domain.length, fault ? 1 : 2); assert.equal(messages.length, 1);
  const ids = calls.map(entry => entry.call.id), projected = messages[0].message.content;
  assert.equal(new Set(ids).size, 2); assert.equal(projected.length, 2);
  if (!samePath) {
    assert.deepEqual(domain.map(entry => entry.sequence), fault ? [86] : [86, 87]);
    assert.equal(messages[0].sequence, fault ? 87 : 89);
  }
  assert.ok(domain.every(entry => entry.sequence < messages[0].sequence));
  assert.deepEqual(messages[0].runtimeCommit.input, messages[0].message); assert.ok(messages[0].runtimeCommit.receiptId);
  assert.equal(item.effects, 'B_RECORDER_1\nB_RECORDER_2\n');
  assert.equal(item.resultWrites, fault ? 1 : 2); assert.equal(item.savedResults.length, item.resultWrites);
  assert.equal(item.saveAttempts.length, 2); assert.equal(item.executions.length, 2); assert.equal(item.permissions.length, 2);
  const wire = item.wire.map(row => row.message);
  const batches = wire.filter(message => message.module === 'capability' && message.payload?.operation === 'execute_batch');
  assert.equal(batches.length, 1); const batch = batches[0];
  assert.equal(batch.runId, start.runId);
  assert.deepEqual(batch.payload.calls, calls.map(entry => ({name: 'bash', arguments: entry.call.input, toolCallId: entry.call.id})));
  const responses = wire.filter(message => message.inReplyTo === batch.messageId);
  assert.equal(responses.length, 1); const response = responses[0];
  assert.equal(response.requestId, batch.requestId); assert.equal(response.ok, !fault);
  const expectedModuleCode = typed ? 'AGENT_LOOP_RESULT_UNKNOWN' : 'HOST_MODULE_FAILED';
  const expectedError = typed ? 'Commit b-recorder-before-result-2 is unknown or unconfirmed'
    : 'B recorder rejected second result before native save';
  if (fault) {
    assert.equal(item.fault.operationId, 'b-recorder-before-result-2');
    assert.equal(response.code, expectedModuleCode); assert.equal(response.error.message, expectedError);
    assert.equal(response.outcome, undefined); assert.equal(response.final, undefined);
  } else assert.deepEqual(response.payload.results, domain.map(entry => entry.result));
  const live = item.gateway.live, finished = live.filter(event => event.type === 'tool_call_finished');
  const details = live.filter(event => event.type === 'tool_result_detail_available');
  assert.equal(finished.length, 2); assert.equal(details.length, 2);
  for (const [index, id] of ids.entries()) {
    const attempted = item.saveAttempts[index].result, projection = projected[index];
    assert.equal(attempted.type, 'success'); assert.equal(attempted.toolCallId, id);
    assert.equal(attempted.data.exitCode, 0); assert.equal(attempted.data.timedOut, false);
    assert.equal(attempted.data.command, `printf 'B_RECORDER_${index + 1}\\n' >> effects.log`);
    if (domain[index]) {
      assert.deepEqual(domain[index].result, attempted); assert.deepEqual(item.savedResults[index].result, attempted);
    }
    assert.equal(item.executions[index].toolCallId, id);
    assert.deepEqual(item.permissions[index], item.executions[index].input);
    assert.deepEqual(item.executions[index].input, calls[index].call.input);
    assert.equal(projection.toolCallId, id); assert.equal(projection.isError === true, fault);
    if (fault) {
      assert.equal(projection.raw.error.code, 'tool_execution_failed');
      assert.equal(projection.raw.error.message, expectedError);
      assert.equal(projection.raw.error.details.moduleCode, expectedModuleCode);
      assert.equal(projection.raw.metadata.recovery.repeatedFailure, true);
      assert.equal(projection.raw.metadata.recovery.avoidRetryReason,
        'The same tool, error code, and recovery class repeated. Retrying unchanged is likely to fail again.');
      assert.equal(text(projection.content), expectedError + '\n\nRepeated failure: ' +
        projection.raw.metadata.recovery.avoidRetryReason + '\n' +
        'Change at least one of the tool, parameters, path, scope, permission path, or explain the blocker in text.');
      assert.deepEqual(projection.raw.content, projection.content);
    } else assert.deepEqual(projection.raw, attempted);
    const finish = finished.find(event => event.toolCallId === id), detail = details.find(event => event.toolCallId === id);
    assert.ok(finish && detail); assert.equal(finish.ok, !fault);
    assert.equal(finish.errorCode, fault ? 'tool_execution_failed' : undefined);
    assert.equal(finish.resultPreview, text(projection.content)); assert.equal(detail.fullText, finish.resultPreview);
  }
  assert.equal(item.preparations.length, 2);
  assert.deepEqual(item.preparations[1].request.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result'), projected);
  assert.equal(item.http.length, fault ? 1 : 2); assert.equal(item.disk.logs.length, item.http.length);
  for (const [index, http] of item.http.entries()) {
    const logicalCallId = start.runId + ':model:' + (index + 1), log = item.disk.logs.find(row => row.logicalCallId === logicalCallId);
    assert.ok(log); assert.equal(item.preparations[index].invocationId, logicalCallId);
    for (const field of ['sessionId', 'turnId', 'runId']) assert.equal(log[field], start[field]);
    assert.equal(http.status, 200); assert.equal(log.httpStatus, 200);
    assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
    assert.deepEqual(JSON.parse(log.requestBody), http.body);
    assert.equal(http.body.parallel_tool_calls, true); assert.equal(http.body.max_tokens, 256);
    const choices = log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
      .flatMap(line => JSON.parse(line.slice(6)).choices ?? []);
    if (index === 0) {
      assert.equal(http.body.tool_choice, 'auto'); assert.equal(http.body.tools.length, 1);
      const providerCalls = new Map();
      for (const fragment of choices.flatMap(choice => choice.delta?.tool_calls ?? [])) {
        const call = providerCalls.get(fragment.index) ?? {id: '', name: '', arguments: ''};
        if (fragment.id) {if (call.id) assert.equal(call.id, fragment.id); call.id = fragment.id;}
        call.name += fragment.function?.name ?? ''; call.arguments += fragment.function?.arguments ?? '';
        providerCalls.set(fragment.index, call);
      }
      assert.deepEqual([...providerCalls.values()].map(call => ({id: call.id, name: call.name, input: JSON.parse(call.arguments)})),
        calls.map(entry => ({id: entry.call.id, name: 'bash', input: entry.call.input})));
    } else {
      assert.equal(http.body.tool_choice, 'none'); assert.equal(Object.hasOwn(http.body, 'tools'), false);
      assert.deepEqual(http.body.messages.filter(message => message.role === 'tool').map(message => ({id: message.tool_call_id, content: message.content})),
        projected.map(block => ({id: block.toolCallId, content: text(block.content)})));
      assert.equal(choices.map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_DONE');
    }
  }
  const finals = wire.filter(message => message.final && message.operationId === start.operationId);
  assert.equal(finals.length, 1); const final = finals[0];
  for (const field of ['operationId', 'runId', 'requestId']) assert.equal(final[field], start[field]);
  const turnResults = entries.filter(entry => entry.type === 'turn_result'); assert.equal(turnResults.length, 1);
  assert.deepEqual(item.events.filter(event => event.type === 'turn_completed').map(event => event.result), [turnResults[0].result]);
  if (fault) {
    const failures = wire.filter(message => message.kind === 'response' && !message.ok);
    assert.deepEqual(failures.map(message => message.code), [expectedModuleCode, 'step_has_open_tool_calls', 'HOST_MODULE_FAILED']);
    assert.equal(failures[1].error.message, 'Step 1 completed with unresolved tool calls.');
    const stream = wire.find(message => message.messageId === failures[1].inReplyTo);
    const settle = wire.find(message => message.messageId === failures[2].inReplyTo);
    assert.equal(stream.payload.operation, 'stream_next'); assert.equal(settle.payload.operation, 'settle_invocation');
    assert.equal(stream.payload.preparationId, settle.payload.preparationId);
    assert.equal(stream.payload.context.invocationId, start.runId + ':model:2');
    assert.deepEqual(stream.payload.request.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result'), projected);
    assert.equal(failures[2].error.message, 'Model invocation must be closed before settlement.');
    assert.equal(final.outcome, 'failed'); assert.deepEqual(Object.keys(final.payload), ['error']);
    assert.equal(final.payload.error.message, failures[2].error.message);
    assert.equal(recovery.unknown.code, 'TRANSPORT_INTERRUPTED');
    assert.equal(recovery.unknown.error.message, 'Sidecar terminal payload does not contain an AgentLoop result. ' + failures[2].error.message);
    assert.equal(recovery.unknown.lastAppliedSequence,
      entries.find(entry => entry.type === 'agent_loop_operation_terminal').lastAppliedSequence);
    for (const field of ['runId', 'operationId', 'requestId', 'sessionId', 'turnId']) assert.equal(recovery.unknown[field], start[field]);
    assert.deepEqual(entries.filter(entry => entry.type === 'step_completed').map(entry => entry.outcome), ['failed']);
    assert.equal(turnResults[0].result.type, 'error'); assert.equal(turnResults[0].result.stopReason, 'model_error');
    assert.equal(turnResults[0].result.errors[0].message, recovery.unknown.error.message);
    assert.equal(entries.filter(entry => entry.type === 'model_request').length, 1);
  } else {
    assert.equal(final.outcome, 'completed'); assert.equal(recovery.resolution.outcome, 'completed');
    const host = structuredClone(final.payload.result); host.finalMessage.metadata.moduleId = 'pilotdeck-agent-loop';
    assert.deepEqual(recovery.resolution.result, host); assert.deepEqual(turnResults[0].result, host);
  }
  const first = item.gateway.first, cold = item.disk.cold;
  assert.equal(live.length, fault ? 15 : 18);
  assert.equal(live.filter(event => event.type === 'error').length, fault ? 1 : 0);
  assert.equal(live.find(event => event.type === 'turn_completed').finishReason, fault ? 'model_error' : 'completed');
  assert.equal(item.gateway.creations, 1); assert.equal(cold.creations, 0);
  assert.equal(item.gateway.transcriptUnchanged, true); assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
  assert.deepEqual(item.gateway.beforeCounts, item.gateway.afterCounts);
  assert.deepEqual(first, item.gateway.after); assert.deepEqual(first, cold.beforeQuery); assert.deepEqual(first, cold.afterQuery);
  assert.deepEqual(first.get, first.reattach); assert.equal(first.get.runId, start.runId);
  assert.equal(first.get.sessionKey, start.sessionId); assert.equal(first.get.projectKey, item.gatewayInput.projectKey);
  assert.equal(first.get.state, 'completed'); assert.equal(first.get.result.finishReason, fault ? 'model_error' : 'completed');
  assert.equal(first.get.lastSeq, live.length);
  assert.deepEqual(first.events.events.map(row => row.seq), Array.from({length: live.length}, (_, index) => index + 1));
  assert.deepEqual(first.events.events.map(row => row.event), live);
  assert.deepEqual(item.gateway.replay, live); assert.deepEqual(cold.replayEvents, live);
  const {sessionKey, ...getFields} = first.get;
  assert.deepEqual(first.sdk.get, {sessionId: sessionKey, ...getFields}); assert.deepEqual(first.sdk.observe, first.events);
  assert.equal(first.sdk.result, undefined);
  assert.deepEqual(first.sdk.resultError, {name: 'PilotDeckError', code: 'run_not_found', message: 'Run ' + start.runId + ' is not registered.'});
  for (const child of item.sidecars) assert.deepEqual(child.exit, {code: 0, signal: null});
  summaries.push({variant: item.variant, entries: entries.length, ids, executions: 2, saved: item.resultWrites,
    domainSequences: domain.map(entry => entry.sequence), projectedSequence: messages[0].sequence,
    receipt: messages[0].runtimeCommit.receiptId, http: item.http.length, preparations: 2, ledger: recovery.state,
    registry: first.get.state, finishReason: first.get.result.finishReason, liveEvents: live.length,
    replayUnchanged: true, coldCreations: 0, sdkResultError: first.sdk.resultError.code});
}
for (const child of report.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
const pids = [report.pid, ...report.children.map(child => child.pid), ...report.cases.flatMap(item => item.sidecars.map(child => child.pid))];
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
await assert.rejects(access(report.root), error => error.code === 'ENOENT');
const verification = {pid: process.pid, passed: true, source: artifact(sourceName).pathname,
  summaries, cleanedPids: pids, limits: report.boundary + '; actual second provider HTTP absent in faults despite prepared request and Gateway model_request_started; no physical disk failure, owner reconciliation or adjacent signoff'};
await writeFile(artifact(process.env.B_RECORDER_VERIFICATION_ARTIFACT ?? (samePath ? 'recorder-same-path-original-verification.json' : 'recorder-real-before-save-gateway-verification.json')),
  JSON.stringify(verification, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(verification));
