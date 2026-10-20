import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {validateModuleMessage} from '../../../../src/agent/modules/protocol.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
export async function verifyProjectionEvidence(report) {
assert.equal(report.cleaned, true);
assert.deepEqual(report.cases.map(item => item.variant), ['normal', 'projection-after-write-unknown']);
const summaries = [];
for (const item of report.cases) {
  const fault = item.variant !== 'normal', entries = item.disk.entries;
  assert.equal(item.submitError, undefined);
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
  assert.deepEqual(JSON.parse(JSON.stringify(recovery)), item.disk.recovery);
  assert.equal(recovery.state, fault ? 'result_unknown' : 'terminal');
  const calls = entries.filter(entry => entry.type === 'tool_call');
  const domain = entries.filter(entry => entry.type === 'tool_result');
  const projections = entries.filter(entry => entry.type === 'tool_result_message');
  assert.equal(calls.length, 1); assert.equal(domain.length, 1); assert.equal(projections.length, 1);
  const call = calls[0].call, result = domain[0].result, projection = projections[0];
  const block = projection.message.content[0], saved = projection.runtimeCommit;
  assert.equal(result.toolCallId, call.id); assert.equal(result.type, 'success'); assert.equal(result.data.exitCode, 0);
  assert.equal(block.toolCallId, call.id); assert.notEqual(block.isError, true);
  assert.deepEqual(block.raw, result); assert.deepEqual(block.content, result.content);
  assert.deepEqual(saved.input, projection.message); assert.ok(saved.receiptId && saved.operationId);
  assert.ok(domain[0].sequence < projection.sequence);
  assert.equal(item.resultWrites, 1); assert.equal(item.effects, 'B_RECORDER_ONCE\n');
  assert.equal(item.permissions.length, 1); assert.equal(item.executions.length, 1);
  assert.deepEqual(item.permissions[0], call.input);
  assert.deepEqual(item.executions[0], {input: call.input, toolCallId: call.id});
  assert.deepEqual(item.savedResult.result, result);
  const query = item.disk.receiptRecovery;
  assert.equal(query.entryId, projection.entryId); assert.deepEqual(query.saved, saved);
  const receipt = {receiptId: saved.receiptId, operationId: saved.operationId, owner: saved.owner,
    confirmation: 'entries', entries: [{entryId: projection.entryId, sequence: projection.sequence, recordKind: projection.type}]};
  for (const key of ['first', 'repeated', 'freshReceipt']) assert.deepEqual(query[key], receipt);
  assert.equal(query.saveCalls, 0);
  for (const key of ['sameWriterConflictRejected', 'freshWriterConflictRejected', 'transcriptUnchanged', 'effectsUnchanged', 'registryUnchanged']) assert.equal(query[key], true);
  const wire = item.wire.map(row => row.message);
  for (const message of wire) assert.equal(validateModuleMessage(message).ok, true);
  const batches = wire.filter(message => message.payload?.operation === 'execute_batch');
  assert.equal(batches.length, 1);
  assert.deepEqual(batches[0].payload.calls, [{name: call.name, arguments: call.input, toolCallId: call.id}]);
  const executionResponse = wire.find(message => message.inReplyTo === batches[0].messageId);
  assert.equal(executionResponse.ok, true); assert.deepEqual(executionResponse.payload.results, [result]);
  const persist = wire.filter(message => message.payload?.operation === 'persist_message'
    && message.payload.message?.content.some(block => block.type === 'tool_result'));
  assert.equal(persist.length, 1); assert.equal(persist[0].payload.commitOperationId, saved.operationId);
  const persistResponse = wire.find(message => message.inReplyTo === persist[0].messageId);
  const finals = wire.filter(message => message.final && message.operationId === start.operationId);
  assert.equal(finals.length, 1); const final = finals[0];
  const terminals = entries.filter(entry => entry.type === 'agent_loop_operation_terminal');
  assert.equal(terminals.length, 1); const terminal = terminals[0];
  for (const field of ['runId', 'operationId', 'requestId']) {
    assert.equal(final[field], start[field]); assert.equal(terminal[field], start[field]);
  }
  assert.equal(final.sequence, terminal.lastAppliedSequence);
  const turnResults = entries.filter(entry => entry.type === 'turn_result');
  if (fault) {
    const cut = item.projectionFault;
    assert.deepEqual(cut.entry, projection);
    assert.equal(cut.effectsAtFault, item.effects); assert.ok(item.rawTranscript.startsWith(cut.rawAtFault));
    assert.deepEqual(cut.rawAtFault.trim().split('\n').map(JSON.parse).at(-1), projection);
    assert.deepEqual(cut.receipt, {...receipt, confirmation: 'unknown'});
    assert.equal(persistResponse.ok, false); assert.equal(persistResponse.code, 'AGENT_LOOP_RESULT_UNKNOWN');
    assert.equal(final.outcome, 'result_unknown'); assert.equal(final.code, persistResponse.code);
    assert.equal(final.error.message, persistResponse.error.message); assert.deepEqual(final.payload, {});
    assert.equal(terminal.outcome, 'result_unknown'); assert.equal(terminal.code, final.code);
    assert.equal(recovery.unknown.code, final.code); assert.equal(recovery.unknown.error.message, final.error.message);
    assert.equal(turnResults.length, 0);
    assert.equal(item.events.some(event => event.type === 'tool_results_projected'), false);
    assert.equal(item.events.some(event => event.type === 'turn_completed'), false);
    assert.equal(item.preparations.length, 1); assert.equal(item.http.length, 1);
    const controlReplies = new Set(item.controls?.exchanges.map(exchange => exchange.request.messageId) ?? []);
    assert.equal(wire.filter(message => message.kind === 'response' && !message.ok && !controlReplies.has(message.inReplyTo)).length, 1);
  } else {
    assert.equal(item.projectionFault, undefined); assert.equal(persistResponse.ok, true);
    assert.deepEqual(persistResponse.payload.receipt, receipt);
    assert.equal(final.outcome, 'completed'); assert.equal(recovery.resolution.outcome, 'completed');
    assert.equal(turnResults.length, 1); assert.equal(turnResults[0].result.type, 'success');
    assert.equal(item.events.filter(event => event.type === 'tool_results_projected').length, 1);
    assert.equal(item.preparations.length, 2); assert.equal(item.http.length, 2);
    assert.deepEqual(item.preparations[1].request.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result'), [block]);
  }
  assert.equal(item.disk.logs.length, item.http.length);
  for (const [index, http] of item.http.entries()) {
    const logicalCallId = start.runId + ':model:' + (index + 1);
    const log = item.disk.logs.find(row => row.logicalCallId === logicalCallId);
    assert.ok(log); assert.equal(item.preparations[index].invocationId, logicalCallId);
    for (const field of ['sessionId', 'turnId', 'runId']) assert.equal(log[field], start[field]);
    assert.equal(http.status, 200); assert.equal(log.httpStatus, 200);
    assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
    assert.deepEqual(JSON.parse(log.requestBody), http.body);
    const choices = log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
      .flatMap(line => JSON.parse(line.slice(6)).choices ?? []);
    if (index === 0) {
      assert.equal(http.body.tools.length, 1); assert.equal(http.body.tool_choice.function.name, 'bash');
      const reconstructed = new Map();
      for (const fragment of choices.flatMap(choice => choice.delta?.tool_calls ?? [])) {
        const value = reconstructed.get(fragment.index) ?? {id: '', name: '', arguments: ''};
        if (fragment.id) {if (value.id) assert.equal(value.id, fragment.id); value.id = fragment.id;}
        value.name += fragment.function?.name ?? ''; value.arguments += fragment.function?.arguments ?? '';
        reconstructed.set(fragment.index, value);
      }
      assert.deepEqual([...reconstructed.values()].map(value => ({id: value.id, name: value.name, input: JSON.parse(value.arguments)})),
        [{id: call.id, name: call.name, input: call.input}]);
    } else {
      assert.equal(http.body.tool_choice, 'none');
      assert.deepEqual(http.body.messages.filter(message => message.role === 'tool').map(message => ({id: message.tool_call_id, content: message.content})),
        [{id: call.id, content: block.content.map(value => value.text ?? '').join('\n')}]);
      assert.equal(choices.map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_DONE');
    }
  }
  const gateway = item.gateway, first = gateway.first, cold = item.disk.cold;
  assert.equal(gateway.creations, 1); assert.equal(cold.creations, 0);
  assert.equal(gateway.transcriptUnchanged, true); assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
  assert.deepEqual(gateway.beforeCounts, gateway.afterCounts);
  assert.deepEqual(first, gateway.after); assert.deepEqual(first, cold.beforeQuery); assert.deepEqual(first, cold.afterQuery);
  assert.deepEqual(gateway.live, gateway.replay); assert.deepEqual(gateway.live, cold.replayEvents);
  assert.equal(gateway.live.length, fault ? 8 : 15);
  assert.deepEqual(first.get, first.reattach); assert.equal(first.get.state, fault ? 'interrupted' : 'completed');
  assert.equal(first.get.lastSeq, gateway.live.length);
  assert.deepEqual(first.events.events.map(row => row.seq), Array.from({length: gateway.live.length}, (_, index) => index + 1));
  assert.deepEqual(first.events.events.map(row => row.event), gateway.live);
  const finished = gateway.live.filter(event => event.type === 'tool_call_finished');
  assert.equal(finished.length, 1); assert.equal(finished[0].ok, true); assert.equal(finished[0].toolCallId, call.id);
  if (fault) {
    assert.equal(first.get.result.code, 'result_unknown');
    assert.equal(first.sdk.result.status, 'failed'); assert.equal(first.sdk.result.error.code, 'result_unknown');
    assert.equal(gateway.live.some(event => event.type === 'turn_completed'), false);
    assert.equal(gateway.live.at(-1).code, 'result_unknown');
  } else assert.equal(first.sdk.resultError.code, 'run_not_found');
  summaries.push({variant: item.variant,entries: entries.length,domainSequence: domain[0].sequence,projectionSequence: projection.sequence,
    receiptId: saved.receiptId,operationId: saved.operationId,http: item.http.length,effects: 1,receiptSaveCalls: query.saveCalls,
    ledger: recovery.state,gateway: first.get.state,gatewayEvents: gateway.live.length,reader: item.disk.pid});
}
const pids = [...new Set([report.pid, ...report.children.map(child => child.pid), ...report.cases.flatMap(item => item.sidecars.map(child => child.pid))])];
for (const child of report.children) assert.equal(child.code, 0);
for (const item of report.cases) for (const sidecar of item.sidecars) assert.deepEqual(sidecar.exit, {code: 0, signal: null});
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
await assert.rejects(access(report.root), error => error.code === 'ENOENT');
return {cases: summaries, pidsAbsent: pids};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
const source = process.env.B_PROJECTION_SOURCE ?? 'recorder-projection-save-unknown.json';
const report = JSON.parse(await readFile(artifact(source), 'utf8'));
assert.equal(report.passed, true);
const verified = await verifyProjectionEvidence(report);
const output = {pid: process.pid,source,passed: true,...verified,
  limits: 'independent artifact assertions pass; tool projection acknowledgement fault is injected after native append; cold receipt recovery is not live Context repair, model consumption or original operation settlement'};
await writeFile(artifact(process.env.B_PROJECTION_VERIFICATION ?? 'recorder-projection-save-unknown-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
}
