import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {validateModuleMessage} from '../../../../src/agent/modules/protocol.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const source = 'recorder-duplicate-results.json';
const report = JSON.parse(await readFile(artifact(source), 'utf8'));
assert.equal(report.passed, true); assert.equal(report.cleaned, true); assert.equal(report.error, undefined);
assert.deepEqual(report.cases.map(item => item.variant), ['normal', 'duplicate-first', 'duplicate-last']);
assert.ok(report.boundary.includes('actual session default scheduler'));
const summaries = [], json = value => JSON.parse(JSON.stringify(value));
for (const item of report.cases) {
  const fault = item.variant !== 'normal', entries = item.disk.entries, probe = item.schedulerProbe;
  assert.deepEqual(item.rawTranscript.trim().split('\n').map(JSON.parse), entries);
  assert.deepEqual(item.disk.diagnostics, []); new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries); new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  assert.deepEqual(json(replay), item.disk.replay); assert.deepEqual(replay.diagnostics, []);
  assert.equal(probe.className, 'ConcurrentToolScheduler'); assert.equal(probe.runtimeClassName, 'ToolRuntime');
  assert.equal(probe.batches.length, 1); const batch = probe.batches[0];
  assert.equal(batch.original.length, 1); assert.equal(batch.returned.length, fault ? 2 : 1);
  const calls = entries.filter(entry => entry.type === 'tool_call'), domain = entries.filter(entry => entry.type === 'tool_result');
  const projections = entries.filter(entry => entry.type === 'tool_result_message');
  assert.equal(calls.length, 1); assert.equal(domain.length, 1); assert.equal(projections.length, 1);
  const call = calls[0].call, projection = projections[0], block = projection.message.content[0], native = batch.original[0];
  assert.deepEqual(batch.calls, [call]); assert.equal(native.toolCallId, call.id); assert.equal(native.type, 'success');
  assert.equal(native.data.exitCode, 0); assert.equal(native.data.auditDuplicate, undefined);
  const conflicting = {...structuredClone(native), content: [{type: 'text', text: 'B_CONFLICTING_DUPLICATE'}],
    data: {...structuredClone(native.data), auditDuplicate: true}};
  assert.deepEqual(batch.returned, !fault ? [native] : item.variant === 'duplicate-first' ? [conflicting, native] : [native, conflicting]);
  assert.deepEqual(domain[0].result, batch.returned[0]); assert.deepEqual(item.savedResult.result, domain[0].result);
  assert.equal(item.resultWrites, 1); assert.equal(item.effects, 'B_RECORDER_ONCE\n');
  assert.deepEqual(item.permissions, [call.input]); assert.deepEqual(item.executions, [{input: call.input, toolCallId: call.id}]);
  assert.equal(block.toolCallId, call.id); assert.equal(block.isError === true, fault);
  assert.deepEqual(projection.runtimeCommit.input, projection.message); assert.ok(projection.runtimeCommit.receiptId);
  assert.ok(projection.runtimeCommit.operationId); assert.equal(projection.runtimeCommit.owner, 'transcript');
  const wire = item.wire.map(row => row.message); for (const message of wire) assert.equal(validateModuleMessage(message).ok, true);
  const batches = wire.filter(message => message.payload?.operation === 'execute_batch'); assert.equal(batches.length, 1);
  assert.deepEqual(batches[0].payload.calls, [{name: call.name, arguments: call.input, toolCallId: call.id}]);
  const response = wire.find(message => message.inReplyTo === batches[0].messageId);
  assert.equal(response.requestId, batches[0].requestId); assert.equal(response.ok, !fault);
  if (fault) {
    assert.equal(response.code, 'tool_result_without_call');
    assert.equal(response.error.message, `Tool result ${call.id} has no open call in step 1.`);
    assert.equal(response.payload, undefined); assert.equal(block.raw.type, 'error');
    assert.equal(block.raw.error.code, 'tool_execution_failed'); assert.equal(block.raw.error.details.moduleCode, response.code);
    assert.deepEqual(block.content, [{type: 'text', text: response.error.message}]);
    assert.notDeepEqual(block.content, domain[0].result.content);
    const completed = entries.find(entry => entry.type === 'step_completed' && entry.step === 1);
    assert.equal(completed.outcome, 'completed'); assert.ok(completed.sequence > projection.sequence);
    assert.ok(completed.sequence < entries.find(entry => entry.type === 'model_request' && entry.step === 2).sequence);
  } else {
    assert.deepEqual(response.payload.results, [native]); assert.deepEqual(block.raw, native); assert.deepEqual(block.content, native.content);
  }
  assert.equal(wire.filter(message => message.kind === 'response' && !message.ok).length, fault ? 1 : 0);
  const persists = wire.filter(message => message.payload?.operation === 'persist_message'
    && message.payload.message?.content.some(block => block.type === 'tool_result'));
  assert.equal(persists.length, 1); assert.equal(persists[0].payload.commitOperationId, projection.runtimeCommit.operationId);
  const saved = projection.runtimeCommit, receipt = {receiptId: saved.receiptId, operationId: saved.operationId, owner: saved.owner,
    confirmation: 'entries', entries: [{entryId: projection.entryId, sequence: projection.sequence, recordKind: projection.type}]};
  const persisted = wire.find(message => message.inReplyTo === persists[0].messageId);
  assert.equal(persisted.ok, true); assert.deepEqual(persisted.payload.receipt, receipt);
  const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started'); assert.equal(starts.length, 1);
  const start = starts[0], ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: {}, restoredEntries: entries});
  const recovered = ledger.recover(start); assert.deepEqual(json(recovered), item.disk.recovery);
  assert.equal(recovered.state, 'terminal'); assert.equal(recovered.resolution.outcome, 'completed');
  assert.deepEqual(entries.filter(entry => entry.type === 'turn_result').map(entry => entry.result.type), ['success']);
  const finals = wire.filter(message => message.final); assert.equal(finals.length, 1); assert.equal(finals[0].outcome, 'completed');
  assert.equal(wire.filter(message => message.method === 'execute').length, 1);
  assert.equal(item.http.length, 2); assert.equal(item.preparations.length, 2); assert.equal(item.disk.logs.length, 2);
  assert.deepEqual(item.preparations[1].request.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result'), [block]);
  for (const [index, http] of item.http.entries()) {
    const log = item.disk.logs.find(row => row.logicalCallId === start.runId + ':model:' + (index + 1));
    assert.ok(log); assert.equal(item.preparations[index].invocationId, log.logicalCallId);
    for (const key of ['sessionId', 'turnId', 'runId']) assert.equal(log[key], start[key]);
    assert.equal(http.status, 200); assert.equal(log.httpStatus, 200); assert.equal(log.outcome, 'success');
    assert.equal(log.responseComplete, true); assert.deepEqual(JSON.parse(log.requestBody), http.body);
    const choices = log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
      .flatMap(line => JSON.parse(line.slice(6)).choices ?? []);
    assert.ok(log.responseBody.includes('data: [DONE]'));
    if (!index) {
      const reconstructed = new Map();
      for (const fragment of choices.flatMap(choice => choice.delta?.tool_calls ?? [])) {
        const value = reconstructed.get(fragment.index) ?? {id: '', name: '', arguments: ''};
        if (fragment.id) value.id = fragment.id;
        value.name += fragment.function?.name ?? ''; value.arguments += fragment.function?.arguments ?? '';
        reconstructed.set(fragment.index, value);
      }
      assert.deepEqual([...reconstructed.values()].map(value => ({id: value.id, name: value.name, input: JSON.parse(value.arguments)})), [call]);
    } else {
      assert.equal(http.body.tool_choice, 'none');
      assert.deepEqual(http.body.messages.filter(message => message.role === 'tool').map(message => ({id: message.tool_call_id, content: message.content})),
        [{id: call.id, content: block.content.map(value => value.text ?? '').join('\n')}]);
      assert.equal(choices.map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_DONE');
    }
  }
  const gateway = item.gateway, cold = item.disk.cold, first = gateway.first;
  assert.equal(gateway.creations, 1); assert.equal(cold.creations, 0); assert.deepEqual(gateway.beforeCounts, gateway.afterCounts);
  assert.equal(gateway.transcriptUnchanged, true); assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
  for (const query of [gateway.after, cold.beforeQuery, cold.afterQuery]) assert.deepEqual(query, first);
  assert.deepEqual(gateway.live, gateway.replay); assert.deepEqual(gateway.live, cold.replayEvents);
  assert.equal(gateway.live.length, 15); assert.equal(first.get.state, 'completed'); assert.deepEqual(first.get, first.reattach);
  assert.equal(first.get.lastSeq, 15); assert.equal(first.sdk.resultError.code, 'run_not_found');
  assert.deepEqual(first.events.events.map(row => row.seq), Array.from({length: 15}, (_, index) => index + 1));
  assert.deepEqual(first.events.events.map(row => row.event), gateway.live);
  const finished = gateway.live.filter(event => event.type === 'tool_call_finished');
  assert.equal(finished.length, 1); assert.equal(finished[0].ok, !fault); assert.equal(finished[0].toolCallId, call.id);
  summaries.push({variant: item.variant, entries: entries.length, schedulerResults: batch.original.length, returnedResults: batch.returned.length,
    domainText: domain[0].result.content[0].text, domainMatchesNative: item.variant !== 'duplicate-first',
    modelProjectionError: fault, capabilityCode: response.code, http: item.http.length, effects: 1,
    receiptId: saved.receiptId, operationId: saved.operationId, ledger: recovered.state,
    gateway: first.get.state, gatewayEvents: gateway.live.length, reader: item.disk.pid});
}
const pids = [...new Set([report.pid, ...report.children.map(child => child.pid), ...report.cases.flatMap(item => item.sidecars.map(child => child.pid))])];
for (const child of report.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
for (const item of report.cases) for (const child of item.sidecars) assert.deepEqual(child.exit, {code: 0, signal: null});
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
await assert.rejects(access(report.root), error => error.code === 'ENOENT');
const output = {pid: process.pid, source, passed: true, cases: summaries, pidsAbsent: pids,
  limits: 'audit corruption after original scheduler completes native Bash; durable domain rejects second same-ID result before dispatcher count guard or M16 direct-path duplicate pairing; no spontaneous scheduler fault, old unknown arbitration or cross-owner acceptance'};
await writeFile(artifact('recorder-duplicate-results-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
