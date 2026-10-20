import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const report = JSON.parse(await readFile(artifact('recorder-real-double-gateway-v2.json'), 'utf8'));
const text = blocks => blocks.map(block => block.text ?? '').join('\n');
const chunks = body => body.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
  .map(line => JSON.parse(line.slice(6)));
assert.equal(report.passed, true); assert.equal(report.cleaned, true);
assert.deepEqual(report.cases.map(item => item.variant), ['normal', 'after-write-unknown']);
const summaries = [];
for (const item of report.cases) {
  const unknown = item.variant === 'after-write-unknown', entries = item.disk.entries;
  assert.deepEqual(item.rawTranscript.trim().split('\n').map(JSON.parse), entries);
  assert.equal(entries.length, 103); assert.deepEqual(item.disk.diagnostics, []);
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  assert.deepEqual(JSON.parse(JSON.stringify(replay)), item.disk.replay);
  const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started');
  assert.equal(starts.length, 1); const start = starts[0];
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: {}, restoredEntries: entries});
  const recovery = ledger.recover(start);
  assert.equal(recovery.resolution.seedState.readFileState.size, 0);
  assert.equal(recovery.resolution.seedState.writeSnapshots.size, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(recovery)), item.disk.recovery);
  assert.equal(recovery.state, 'terminal'); assert.equal(recovery.resolution.outcome, 'completed');
  assert.equal(recovery.resolution.result.type, 'success');
  assert.deepEqual(entries.filter(entry => entry.type === 'turn_result').map(entry => entry.result.type), ['success']);
  const calls = entries.filter(entry => entry.type === 'tool_call');
  const domain = entries.filter(entry => entry.type === 'tool_result');
  const messages = entries.filter(entry => entry.type === 'tool_result_message');
  assert.equal(calls.length, 2); assert.equal(domain.length, 2); assert.equal(messages.length, 1);
  const ids = calls.map(entry => entry.call.id), projected = messages[0].message.content;
  assert.equal(new Set(ids).size, 2); assert.equal(projected.length, 2);
  assert.deepEqual(domain.map(entry => entry.sequence), [86, 87]);
  assert.equal(messages[0].sequence, unknown ? 88 : 89);
  assert.deepEqual(messages[0].runtimeCommit.input, messages[0].message);
  assert.ok(messages[0].runtimeCommit.receiptId);
  assert.equal(item.effects, 'B_RECORDER_1\nB_RECORDER_2\n');
  assert.equal(item.resultWrites, 2); assert.equal(item.savedResults.length, 2);
  assert.equal(item.executions.length, 2); assert.equal(item.permissions.length, 2);
  const wire = item.wire.map(row => row.message);
  const batches = wire.filter(message => message.module === 'capability' && message.payload?.operation === 'execute_batch');
  assert.equal(batches.length, 1); const batch = batches[0];
  assert.equal(batch.runId, start.runId);
  assert.deepEqual(batch.payload.calls, calls.map(entry => ({name: 'bash', arguments: entry.call.input, toolCallId: entry.call.id})));
  const responses = wire.filter(message => message.inReplyTo === batch.messageId);
  assert.equal(responses.length, 1); const response = responses[0];
  assert.equal(response.requestId, batch.requestId); assert.equal(response.ok, !unknown);
  if (unknown) {
    assert.equal(item.fault.operationId, 'b-recorder-result-2');
    assert.equal(item.fault.confirmation, 'unknown');
    assert.equal(response.code, 'AGENT_LOOP_RESULT_UNKNOWN');
    assert.equal(response.outcome, undefined); assert.equal(response.final, undefined);
    assert.equal(response.error.message, 'Commit b-recorder-result-2 is unknown or unconfirmed');
  } else assert.deepEqual(response.payload.results, domain.map(entry => entry.result));
  const live = item.gateway.live, finished = live.filter(event => event.type === 'tool_call_finished');
  const details = live.filter(event => event.type === 'tool_result_detail_available');
  assert.equal(finished.length, 2); assert.equal(details.length, 2);
  for (const [index, id] of ids.entries()) {
    const result = domain[index].result, projection = projected[index];
    assert.equal(result.toolCallId, id); assert.equal(projection.toolCallId, id);
    assert.equal(result.type, 'success'); assert.equal(result.data.exitCode, 0); assert.equal(result.data.timedOut, false);
    assert.equal(result.data.command, `printf 'B_RECORDER_${index + 1}\\n' >> effects.log`);
    assert.deepEqual(item.savedResults[index].result, result);
    assert.equal(item.executions[index].toolCallId, id);
    assert.deepEqual(item.permissions[index], item.executions[index].input);
    assert.deepEqual(item.executions[index].input, calls[index].call.input);
    assert.equal(projection.isError === true, unknown);
    if (unknown) {
      assert.equal(projection.raw.error.code, 'tool_execution_failed');
      assert.equal(projection.raw.error.details.moduleCode, response.code);
      assert.equal(projection.raw.error.message, response.error.message);
      assert.equal(projection.raw.metadata.recovery.repeatedFailure, true);
      assert.equal(projection.raw.metadata.recovery.avoidRetryReason,
        'The same tool, error code, and recovery class repeated. Retrying unchanged is likely to fail again.');
      assert.equal(text(projection.content), response.error.message + '\n\nRepeated failure: ' +
        projection.raw.metadata.recovery.avoidRetryReason + '\n' +
        'Change at least one of the tool, parameters, path, scope, permission path, or explain the blocker in text.');
      assert.deepEqual(projection.content, projection.raw.content);
      assert.notDeepEqual(projection.content, result.content);
    } else assert.deepEqual(projection.raw, result);
    const finish = finished.find(event => event.toolCallId === id), detail = details.find(event => event.toolCallId === id);
    assert.ok(finish && detail); assert.equal(finish.ok, !unknown);
    assert.equal(finish.errorCode, unknown ? 'tool_execution_failed' : undefined);
    assert.equal(finish.resultPreview, text(projection.content)); assert.equal(detail.fullText, finish.resultPreview);
  }
  const finals = wire.filter(message => message.final && message.operationId === start.operationId);
  assert.equal(finals.length, 1); const final = finals[0];
  assert.equal(final.outcome, 'completed');
  for (const field of ['operationId', 'runId', 'requestId']) assert.equal(final[field], start[field]);
  const expectedHost = structuredClone(final.payload.result);
  expectedHost.finalMessage.metadata.moduleId = 'pilotdeck-agent-loop';
  assert.deepEqual(expectedHost, recovery.resolution.result);
  assert.deepEqual(item.events.filter(event => event.type === 'turn_completed').map(event => event.result), [expectedHost]);
  assert.equal(item.http.length, 2); assert.equal(item.disk.logs.length, 2); assert.equal(item.preparations.length, 2);
  for (const [index, http] of item.http.entries()) {
    const logicalCallId = start.runId + ':model:' + (index + 1);
    const log = item.disk.logs.find(row => row.logicalCallId === logicalCallId);
    assert.ok(log); assert.equal(item.preparations[index].invocationId, logicalCallId);
    for (const field of ['sessionId', 'turnId', 'runId']) assert.equal(log[field], start[field]);
    assert.equal(http.status, 200); assert.equal(log.httpStatus, 200);
    assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
    assert.deepEqual(JSON.parse(log.requestBody), http.body); assert.equal(http.body.parallel_tool_calls, true);
    assert.equal(http.body.max_tokens, 256);
    const choices = chunks(log.responseBody).flatMap(chunk => chunk.choices ?? []);
    if (index === 0) {
      assert.equal(http.body.tool_choice, 'auto'); assert.equal(http.body.tools.length, 1);
      const fragments = choices.flatMap(choice => choice.delta?.tool_calls ?? []), providerCalls = new Map();
      for (const fragment of fragments) {
        const call = providerCalls.get(fragment.index) ?? {id: '', name: '', arguments: ''};
        if (fragment.id) {
          if (call.id) assert.equal(fragment.id, call.id);
          call.id = fragment.id;
        }
        call.name += fragment.function?.name ?? ''; call.arguments += fragment.function?.arguments ?? '';
        providerCalls.set(fragment.index, call);
      }
      assert.deepEqual([...providerCalls.values()].map(call => ({id: call.id, name: call.name, input: JSON.parse(call.arguments)})),
        calls.map(entry => ({id: entry.call.id, name: 'bash', input: entry.call.input})));
    } else {
      assert.equal(http.body.tool_choice, 'none'); assert.equal(Object.hasOwn(http.body, 'tools'), false);
      const tools = http.body.messages.filter(message => message.role === 'tool');
      assert.deepEqual(tools.map(message => ({id: message.tool_call_id, content: message.content})),
        projected.map(projection => ({id: projection.toolCallId, content: text(projection.content)})));
      const finalText = choices.map(choice => choice.delta?.content ?? '').join('');
      assert.equal(finalText, 'B_RECORDER_DONE'); assert.equal(text(expectedHost.finalMessage.content), finalText);
    }
  }
  const first = item.gateway.first, cold = item.disk.cold;
  assert.equal(live.filter(event => event.type === 'turn_completed').length, 1);
  assert.equal(live.find(event => event.type === 'turn_completed').finishReason, 'completed');
  assert.equal(live.some(event => event.type === 'error' || event.code === 'result_unknown'), false);
  assert.equal(item.gateway.creations, 1); assert.equal(cold.creations, 0);
  assert.equal(item.gateway.transcriptUnchanged, true); assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
  assert.deepEqual(item.gateway.beforeCounts, item.gateway.afterCounts);
  assert.deepEqual(first, item.gateway.after); assert.deepEqual(first, cold.beforeQuery); assert.deepEqual(first, cold.afterQuery);
  assert.deepEqual(first.get, first.reattach); assert.equal(first.get.runId, start.runId);
  assert.equal(first.get.sessionKey, start.sessionId); assert.equal(first.get.projectKey, item.gatewayInput.projectKey);
  assert.equal(first.get.state, 'completed'); assert.equal(first.get.result.finishReason, 'completed');
  assert.equal(first.get.lastSeq, live.length);
  assert.deepEqual(first.events.events.map(row => row.seq), Array.from({length: live.length}, (_, index) => index + 1));
  assert.deepEqual(first.events.events.map(row => row.event), live);
  assert.deepEqual(item.gateway.replay, live); assert.deepEqual(cold.replayEvents, live);
  const {sessionKey, ...getFields} = first.get;
  assert.deepEqual(first.sdk.get, {sessionId: sessionKey, ...getFields}); assert.deepEqual(first.sdk.observe, first.events);
  assert.equal(first.sdk.result, undefined);
  assert.deepEqual(first.sdk.resultError, {name: 'PilotDeckError', code: 'run_not_found', message: 'Run ' + start.runId + ' is not registered.'});
  for (const sidecar of item.sidecars) assert.deepEqual(sidecar.exit, {code: 0, signal: null});
  summaries.push({variant: item.variant, entries: entries.length, ids, domainSequences: domain.map(entry => entry.sequence),
    projectedSequence: messages[0].sequence, receipt: messages[0].runtimeCommit.receiptId, batch: batch.messageId,
    domain: ['success', 'success'], projected: projected.map(projection => projection.isError ? projection.raw.error.code : 'success'),
    repeatedFailure: unknown, http: 2, executions: 2, liveEvents: live.length, registry: first.get.state,
    operation: recovery.resolution.outcome, sdkResultError: first.sdk.resultError.code, coldCreations: 0});
}
const original = JSON.parse(await readFile(artifact('recorder-real-double-gateway.json'), 'utf8'));
assert.equal(original.passed, undefined); assert.equal(original.error.name, 'AssertionError');
assert.match(original.error.message, /2 !== 1/); assert.equal(original.cases.length, 1);
const old = original.cases[0];
assert.equal(old.variant, 'normal'); assert.equal(old.executions.length, 2); assert.equal(old.http.length, 2);
const oldBatches = old.wire.map(row => row.message).filter(message => message.payload?.operation === 'execute_batch');
assert.deepEqual(oldBatches.map(batch => batch.payload.calls.length), [1, 1]);
assert.equal(old.effects, 'B_RECORDER_1\nB_RECORDER_2\n');
assert.ok(old.wire.some(row => JSON.stringify(row.message).includes('bounded two real model invocations')));
const cleanedPids = [];
for (const source of [report, original]) {
  assert.equal(source.cleaned, true);
  for (const child of source.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
  const pids = [source.pid, ...source.children.map(child => child.pid), ...source.cases.flatMap(item => item.sidecars.map(child => child.pid))];
  for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  cleanedPids.push(...pids); await assert.rejects(access(source.root), error => error.code === 'ENOENT');
}
const verification = {pid: process.pid, passed: true, source: artifact('recorder-real-double-gateway-v2.json').pathname,
  summaries, cleanedPids, failedAttempt: {retained: true, pid: original.pid, batches: [1, 1], boundedInvocations: 2,
    reason: 'Provider emitted two batches; third preparation hit probe bound. Not a same-batch success or natural product failure.'},
  limits: report.boundary + '; parallel/auto first request and no-tools/none second request controlled; exact-command permission wrapper; no original-owner reconciliation or adjacent-owner signoff'};
await writeFile(artifact(process.env.B_RECORDER_VERIFICATION_ARTIFACT ?? 'recorder-real-double-gateway-verification.json'),
  JSON.stringify(verification, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(verification));
