import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {validateModuleMessage} from '../../../../src/agent/modules/protocol.ts';

const gatewayMode = process.argv.includes('--gateway');
const controls = process.argv.includes('--terminal-controls');
const restarted = process.argv.includes('--restart-controls');
const recoveredReceipts = process.argv.includes('--recover-receipts');
assert.ok(!recoveredReceipts || (gatewayMode && !controls));
assert.ok(!restarted || controls);
assert.ok(!controls || gatewayMode);
const source = new URL('./artifacts/' + (process.env.B_RECORDER_SOURCE_ARTIFACT ?? (recoveredReceipts ? 'recorder-receipt-recovery.json' : restarted ? 'recorder-restarted-controls.json' : controls ? 'recorder-terminal-controls-v2.json' : gatewayMode ? 'recorder-real-gateway-v2.json' : 'recorder-real-stdio.json')), import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8'));
assert.equal(report.passed, true); assert.equal(report.cleaned, true);
assert.deepEqual(report.cases.map(item => item.variant), ['normal', 'after-write-unknown']);
const summaries = [];
for (const item of report.cases) {
  const unknown = item.variant === 'after-write-unknown', entries = item.disk.entries;
  assert.deepEqual(item.rawTranscript.trim().split('\n').map(JSON.parse), entries);
  assert.deepEqual(item.disk.diagnostics, []);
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
  const domain = entries.filter(entry => entry.type === 'tool_result');
  const calls = entries.filter(entry => entry.type === 'tool_call');
  const messages = entries.filter(entry => entry.type === 'tool_result_message');
  assert.equal(domain.length, 1); assert.equal(calls.length, 1); assert.equal(messages.length, 1);
  const id = calls[0].call.id, result = domain[0].result, projected = messages[0].message.content[0];
  assert.equal(result.toolCallId, id); assert.equal(projected.toolCallId, id);
  assert.equal(result.type, 'success'); assert.equal(result.data.exitCode, 0);
  assert.equal(result.data.timedOut, false); assert.equal(projected.isError === true, unknown);
  assert.deepEqual(item.savedResult.result, result);
  assert.deepEqual(messages[0].runtimeCommit.input, messages[0].message);
  assert.ok(messages[0].runtimeCommit.receiptId);
  if (recoveredReceipts) {
    const query = item.disk.receiptRecovery, saved = messages[0].runtimeCommit;
    assert.equal(query.entryId, messages[0].entryId); assert.deepEqual(query.saved, saved);
    const expected = {receiptId: saved.receiptId, operationId: saved.operationId, owner: saved.owner,
      confirmation: 'entries', entries: [{entryId: messages[0].entryId, sequence: messages[0].sequence, recordKind: 'tool_result_message'}]};
    for (const key of ['first', 'repeated', 'freshReceipt']) assert.deepEqual(query[key], expected);
    assert.equal(query.saveCalls, 0);
    for (const key of ['sameWriterConflictRejected', 'freshWriterConflictRejected', 'transcriptUnchanged', 'effectsUnchanged', 'registryUnchanged']) assert.equal(query[key], true);
  }
  assert.equal(item.resultWrites, 1); assert.equal(item.effects, 'B_RECORDER_ONCE\n');
  assert.equal(item.executions.length, 1); assert.equal(item.permissions.length, 1);
  assert.equal(item.executions[0].toolCallId, id);
  assert.deepEqual(item.permissions[0], item.executions[0].input);
  assert.deepEqual(item.executions[0].input, calls[0].call.input);
  const wire = item.wire.map(row => row.message);
  const batch = wire.filter(message => message.module === 'capability' && message.payload?.operation === 'execute_batch');
  assert.equal(batch.length, 1); assert.equal(batch[0].runId, start.runId);
  assert.deepEqual(batch[0].payload.calls, [{name: 'bash', arguments: calls[0].call.input, toolCallId: id}]);
  const response = wire.find(message => message.inReplyTo === batch[0].messageId);
  assert.equal(response.requestId, batch[0].requestId); assert.equal(response.ok, !unknown);
  if (unknown) {
    assert.equal(response.code, 'AGENT_LOOP_RESULT_UNKNOWN');
    assert.equal(response.outcome, undefined); assert.equal(response.final, undefined);
    assert.equal(projected.raw.error.code, 'tool_execution_failed');
    assert.equal(projected.raw.error.details.moduleCode, response.code);
    assert.equal(projected.content[0].text, response.error.message);
    assert.notDeepEqual(projected.content, result.content);
  } else {
    assert.deepEqual(response.payload.results, [result]);
    assert.deepEqual(projected.content, result.content);
  }
  const finals = wire.filter(message => message.final && message.operationId === start.operationId);
  assert.equal(finals.length, 1); assert.equal(finals[0].outcome, 'completed');
  if (controls) {
    const diagnostic = item.controls, exchanges = diagnostic.exchanges;
    assert.deepEqual(diagnostic.final, finals[0]); assert.equal(diagnostic.beforeRaw, diagnostic.afterRaw);
    assert.equal(diagnostic.beforeEffects, diagnostic.afterEffects); assert.equal(diagnostic.beforeEffects, item.effects);
    assert.ok(item.rawTranscript.startsWith(diagnostic.beforeRaw));
    assert.equal(entries.length - diagnostic.beforeRaw.trim().split('\n').length, 4);
    const capabilities = wire.find(message => message.payload?.methods)?.payload;
    assert.equal(capabilities.methods.find(method => method.name === 'execute').resumeSupport, 'none');
    assert.equal(capabilities.methods.find(method => method.name === 'resume').enabled, false);
    assert.equal(capabilities.methods.find(method => method.name === 'ack').enabled, false);
    assert.deepEqual(exchanges.map(exchange => exchange.request.method), ['status', 'resume', 'ack', 'status']);
    let position = wire.indexOf(finals[0]);
    for (const {request, response} of exchanges) {
      assert.equal(validateModuleMessage(request).ok, true); assert.equal(validateModuleMessage(response).ok, true);
      const requestIndex = wire.findIndex(message => message.messageId === request.messageId);
      const responseIndex = wire.findIndex(message => message.inReplyTo === request.messageId);
      assert.ok(position < requestIndex && requestIndex < responseIndex); position = responseIndex;
      assert.deepEqual(wire[requestIndex], request); assert.deepEqual(wire[responseIndex], response);
      if (request.method === 'status') {
        assert.equal(request.requestId, start.requestId); assert.equal(response.ok, true);
        assert.equal(response.payload.state, 'completed'); assert.equal(response.payload.outcome, 'completed');
        assert.equal(response.payload.runId, start.runId); assert.equal(response.payload.operationId, start.operationId);
        assert.deepEqual(response.payload.requestIds, [start.requestId]); assert.equal(response.payload.cancelRequested, false);
      } else {
        assert.equal(request.streamId, finals[0].streamId); assert.equal(request.lastAppliedSequence, finals[0].sequence - 1);
        assert.equal(response.ok, false); assert.equal(response.code, request.method === 'resume' ? 'RESUME_UNSUPPORTED' : 'ACK_UNSUPPORTED');
        assert.equal(response.final, undefined); assert.equal(response.payload, undefined);
      }
    }
    assert.deepEqual(exchanges[0].response.payload, exchanges[3].response.payload);
    const priorEvents = wire.slice(0, wire.indexOf(finals[0])).filter(message => message.kind === 'event' && message.streamId === finals[0].streamId);
    assert.deepEqual(priorEvents.map(message => message.sequence), Array.from({length: finals[0].sequence}, (_, index) => index));
    const hello = wire.find(message => message.moduleInstanceId);
    assert.deepEqual(exchanges[1].request.previousBinding, {moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration});
  }
  for (const field of ['operationId', 'runId', 'requestId']) assert.equal(finals[0][field], start[field]);
  if (restarted) {
    const probe = item.restartedControls, exchanges = probe.exchanges;
    assert.deepEqual(probe.originalExit, {code: 0, signal: null}); assert.deepEqual(probe.exit, probe.originalExit);
    assert.notEqual(probe.pid, item.sidecars[0].pid);
    assert.deepEqual(exchanges.map(exchange => exchange.request.method), ['hello', 'capabilities', 'status', 'resume', 'ack', 'status']);
    for (const {request, response} of exchanges) {
      assert.equal(validateModuleMessage(request).ok, true); assert.equal(validateModuleMessage(response).ok, true);
      assert.equal(response.inReplyTo, request.messageId);
    }
    const [hello, capabilities, status, resume, ack, after] = exchanges;
    assert.equal(hello.response.ok, true); assert.equal(capabilities.response.ok, true);
    assert.notEqual(hello.response.moduleInstanceId, start.binding.moduleInstanceId);
    assert.notEqual(hello.response.connectionGeneration, start.binding.connectionGeneration);
    assert.equal(capabilities.response.moduleInstanceId, hello.response.moduleInstanceId);
    assert.equal(capabilities.response.payload.methods.find(method => method.name === 'execute').resumeSupport, 'none');
    for (const exchange of [status, after]) {
      assert.equal(exchange.request.requestId, start.requestId); assert.equal(exchange.response.ok, false);
      assert.equal(exchange.response.code, 'UNKNOWN_REQUEST'); assert.equal(exchange.response.payload, undefined);
    }
    assert.deepEqual(resume.request.previousBinding, start.binding);
    for (const [exchange, code] of [[resume, 'RESUME_UNSUPPORTED'], [ack, 'ACK_UNSUPPORTED']]) {
      assert.equal(exchange.request.streamId, finals[0].streamId); assert.equal(exchange.request.lastAppliedSequence, finals[0].sequence);
      assert.equal(exchange.response.ok, false); assert.equal(exchange.response.code, code);
      assert.equal(exchange.response.final, undefined);
    }
    assert.equal(probe.beforeRaw, item.rawTranscript); assert.equal(probe.afterRaw, item.rawTranscript);
    assert.equal(probe.beforeEffects, item.effects); assert.equal(probe.afterEffects, item.effects);
    assert.equal(probe.beforeRegistry, probe.afterRegistry);
    assert.deepEqual(probe.beforeCounts, {http: 2, tools: 1}); assert.deepEqual(probe.afterCounts, probe.beforeCounts);
  }
  assert.equal(finals[0].payload.result.type, 'success');
  const completed = item.events.filter(event => event.type === 'turn_completed');
  assert.equal(completed.length, 1); assert.deepEqual(completed[0].result, recovery.resolution.result);
  assert.equal(item.http.length, 2); assert.equal(item.disk.logs.length, 2);
  assert.equal(item.preparations.length, 2);
  for (const [index, http] of item.http.entries()) {
    const logicalCallId = start.runId + ':model:' + (index + 1);
    const log = item.disk.logs.find(row => row.logicalCallId === logicalCallId);
    assert.ok(log); assert.equal(item.preparations[index].invocationId, logicalCallId);
    assert.equal(log.sessionId, start.sessionId); assert.equal(log.turnId, start.turnId); assert.equal(log.runId, start.runId);
    assert.equal(http.status, 200); assert.equal(log.httpStatus, 200);
    assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
    assert.deepEqual(JSON.parse(log.requestBody), http.body);
    if (index === 0) {
      assert.deepEqual(http.body.tool_choice, {type: 'function', function: {name: 'bash'}});
      assert.ok(log.responseBody.includes(id), 'tool call identity must originate in real provider response');
    } else {
      assert.equal(http.body.tool_choice, 'none');
      const tools = http.body.messages.filter(message => message.role === 'tool');
      assert.equal(tools.length, 1); assert.equal(tools[0].tool_call_id, id);
      assert.equal(tools[0].content, projected.content.map(block => block.text).join('\n'));
      const chunks = log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
        .map(line => JSON.parse(line.slice(6)));
      const text = chunks.flatMap(chunk => chunk.choices ?? []).map(choice => choice.delta?.content ?? '').join('');
      assert.equal(text, 'B_RECORDER_DONE');
      assert.equal(recovery.resolution.result.finalMessage.content.map(block => block.text ?? '').join(''), text);
    }
  }
  for (const sidecar of item.sidecars) assert.deepEqual(sidecar.exit, {code: 0, signal: null});
  let gateway;
  if (gatewayMode) {
    const live = item.gateway.live, first = item.gateway.first, cold = item.disk.cold;
    const finished = live.filter(event => event.type === 'tool_call_finished');
    const details = live.filter(event => event.type === 'tool_result_detail_available');
    assert.equal(finished.length, 1); assert.equal(details.length, 1);
    assert.equal(finished[0].toolCallId, id); assert.equal(finished[0].ok, !unknown);
    assert.equal(finished[0].errorCode, unknown ? 'tool_execution_failed' : undefined);
    assert.equal(finished[0].resultPreview, projected.content.map(block => block.text).join('\n'));
    assert.equal(details[0].toolCallId, id); assert.equal(details[0].fullText, finished[0].resultPreview);
    assert.equal(live.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(live.find(event => event.type === 'turn_completed').finishReason, 'completed');
    assert.equal(live.some(event => event.type === 'error'), false);
    assert.equal(live.some(event => event.code === 'result_unknown'), false);
    assert.equal(item.gateway.creations, 1); assert.equal(cold.creations, 0);
    assert.equal(item.gateway.transcriptUnchanged, true);
    assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
    assert.deepEqual(item.gateway.beforeCounts, item.gateway.afterCounts);
    assert.deepEqual(item.gateway.first, item.gateway.after);
    assert.deepEqual(cold.beforeQuery, first); assert.deepEqual(cold.afterQuery, first);
    assert.deepEqual(first.get, first.reattach);
    assert.equal(first.get.runId, start.runId); assert.equal(first.get.sessionKey, start.sessionId);
    assert.equal(first.get.projectKey, item.gatewayInput.projectKey);
    assert.equal(first.get.state, 'completed'); assert.equal(first.get.result.finishReason, 'completed');
    assert.equal(first.get.lastSeq, first.events.events.length);
    assert.deepEqual(first.events.events.map(row => row.seq), Array.from({length: first.get.lastSeq}, (_, index) => index + 1));
    assert.deepEqual(first.events.events.map(row => row.event), live);
    assert.deepEqual(item.gateway.replay, live); assert.deepEqual(cold.replayEvents, live);
    const {sessionKey, ...getFields} = first.get;
    assert.deepEqual(first.sdk.get, {sessionId: sessionKey, ...getFields});
    assert.deepEqual(first.sdk.observe, first.events);
    assert.equal(first.sdk.result, undefined);
    assert.deepEqual(first.sdk.resultError, {name: 'PilotDeckError', code: 'run_not_found',
      message: 'Run ' + start.runId + ' is not registered.'});
    gateway = {events: live.length, liveToolOk: finished[0].ok, registry: first.get.state,
      sdkResultError: first.sdk.resultError.code, coldCreations: cold.creations, replayUnchanged: true};
  }
  summaries.push({variant: item.variant, entries: entries.length, runId: start.runId, toolCallId: id,
    domainSequence: domain[0].sequence, projectedSequence: messages[0].sequence,
    projectedReceipt: messages[0].runtimeCommit.receiptId, domain: result.type,
    projected: projected.isError ? projected.raw.error.code : 'success', host: recovery.resolution.result.type,
    operation: recovery.resolution.outcome, http: item.http.length, reader: item.disk.pid, gateway});
}
for (const child of report.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
const pids = [report.pid, ...report.children.map(child => child.pid), ...report.cases.flatMap(item => item.sidecars.map(child => child.pid)),
  ...(restarted ? report.cases.map(item => item.restartedControls.pid) : [])];
for (const pid of pids) {
  assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
}
await assert.rejects(access(report.root), error => error.code === 'ENOENT');
let failedAttempt;
if (gatewayMode && !controls && !recoveredReceipts) {
  const original = JSON.parse(await readFile(new URL('./artifacts/recorder-real-gateway.json', import.meta.url), 'utf8'));
  assert.equal(original.passed, undefined); assert.equal(original.error.name, 'PilotDeckError');
  assert.match(original.error.message, /not registered/); assert.equal(original.cases.length, 1);
  assert.equal(original.cases[0].http.length, 2); assert.equal(original.cases[0].executions.length, 1);
  const oldPids = [original.pid, ...original.children.map(child => child.pid), ...original.cases.flatMap(item => item.sidecars.map(child => child.pid))];
  for (const pid of oldPids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  await assert.rejects(access(original.root), error => error.code === 'ENOENT');
  failedAttempt = {pid: original.pid, retained: true, businessRerun: true, reason: original.error.message, cleanedPids: oldPids};
}
const verification = {pid: process.pid, source: source.pathname, passed: true, summaries, cleanedPids: pids,
  failedAttempt, limits: report.boundary + '; prompt explicitly permits final text after tool error and toolChoice is controlled; formal pairing acceptance does not establish semantic agreement or settlement of unknown'};
await writeFile(new URL('./artifacts/' + (process.env.B_RECORDER_VERIFICATION_ARTIFACT ?? (recoveredReceipts ? 'recorder-receipt-recovery-verification.json' : restarted ? 'recorder-restarted-controls-verification.json' : controls ? 'recorder-terminal-controls-v2-verification.json' : gatewayMode ? 'recorder-real-gateway-verification.json' : 'recorder-real-stdio-verification.json')), import.meta.url), JSON.stringify(verification, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(verification));
