import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const summaries = [];
for (const name of ['recorder-result-sidecar-kill.json', 'recorder-result-sidecar-kill-v2.json']) {
  const report = JSON.parse(await readFile(artifact(name), 'utf8'));
  assert.equal(report.cleaned, true); assert.equal(report.cases.length, 1);
  const item = report.cases[0], kill = item.sidecarKill;
  const entries = item.rawTranscript.trim().split('\n').map(JSON.parse);
  const before = kill.rawBefore.trim().split('\n').map(JSON.parse);
  assert.equal(kill.hostPid, report.pid); assert.equal(kill.childPid, item.sidecars[0].pid);
  assert.deepEqual(kill.exit, {code: null, signal: 'SIGKILL'});
  assert.deepEqual(item.sidecars[0].exit, kill.exit);
  assert.equal(before.length, 81); assert.equal(entries.length, 86);
  assert.equal(kill.rawBefore, kill.rawAfterExit); assert.ok(item.rawTranscript.startsWith(kill.rawBefore));
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries);
  const context = new ContextStore(replay.messages);
  assert.ok(context);
  assert.throws(() => validateCompletedToolProjection(replay.messages), /Context contains unpaired tool calls/);
  assert.deepEqual(replay.diagnostics, []);
  assert.deepEqual(replay.messages.map(message => message.role), ['user', 'assistant']);
  const calls = entries.filter(entry => entry.type === 'tool_call');
  const results = entries.filter(entry => entry.type === 'tool_result');
  assert.equal(calls.length, 2); assert.equal(results.length, 2);
  assert.deepEqual(results.map(entry => entry.sequence), [80, 81]);
  assert.equal(item.executions.length, 2); assert.equal(item.permissions.length, 2); assert.equal(item.resultWrites, 2);
  for (const [index, call] of calls.entries()) {
    assert.equal(call.call.input.command, `echo B_RECORDER_${index + 1} >> effects.log`);
    assert.deepEqual(item.executions[index], {input: call.call.input, toolCallId: call.call.id});
    assert.deepEqual(item.permissions[index], call.call.input);
    assert.deepEqual(item.savedResults[index].result, results[index].result);
    assert.equal(results[index].result.toolCallId, call.call.id); assert.equal(results[index].result.type, 'success');
    assert.equal(results[index].result.data.exitCode, 0);
  }
  assert.equal(item.effects, 'B_RECORDER_1\nB_RECORDER_2\n'); assert.equal(kill.effectsBefore, item.effects);
  assert.equal(entries.some(entry => entry.type === 'tool_result_message'), false);
  const start = entries.find(entry => entry.type === 'agent_loop_operation_started');
  const terminal = entries.filter(entry => entry.type === 'agent_loop_operation_terminal');
  assert.equal(terminal.length, 1); assert.equal(terminal[0].outcome, 'result_unknown');
  assert.equal(terminal[0].code, 'TRANSPORT_INTERRUPTED'); assert.match(terminal[0].error.message, /stdin is not writable/);
  for (const key of ['runId', 'operationId', 'requestId', 'sessionId', 'turnId', 'binding']) assert.deepEqual(terminal[0][key], start[key]);
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: {}, restoredEntries: entries});
  assert.equal(ledger.recover(start).state, 'result_unknown');
  const turn = entries.filter(entry => entry.type === 'turn_result');
  assert.equal(turn.length, 1); assert.equal(turn[0].result.type, 'error'); assert.equal(turn[0].result.stopReason, 'model_error');
  assert.deepEqual(turn[0].runtimeCommit.input, turn[0].result);
  const wire = item.wire.map(row => row.message), batch = wire.find(message => message.payload?.operation === 'execute_batch');
  assert.equal(wire.filter(message => message.payload?.operation === 'execute_batch').length, 1);
  assert.deepEqual(batch.payload.calls.map(call => call.toolCallId), calls.map(entry => entry.call.id));
  assert.equal(kill.wireBefore.some(row => row.message.inReplyTo === batch.messageId), false);
  const attempted = item.wire.slice(kill.wireBefore.length);
  assert.equal(attempted.length, 1); assert.equal(attempted[0].direction, 'send');
  assert.equal(attempted[0].message.inReplyTo, batch.messageId); assert.equal(attempted[0].message.ok, true);
  assert.deepEqual(attempted[0].message.payload.results, results.map(entry => entry.result));
  assert.equal(wire.some(message => message.final), false);
  assert.equal(item.http.length, 1); assert.equal(item.http[0].status, 200);
  const gateway = item.gateway;
  assert.equal(gateway.live.length, 9); assert.deepEqual(gateway.replay, gateway.live);
  assert.deepEqual(gateway.first, gateway.after); assert.deepEqual(gateway.beforeCounts, gateway.afterCounts);
  assert.equal(gateway.transcriptUnchanged, true);
  assert.equal(gateway.first.get.state, 'completed'); assert.equal(gateway.first.get.result.finishReason, 'model_error');
  assert.equal(gateway.first.get.lastSeq, 9); assert.equal(gateway.first.get.revision, 10);
  assert.equal(gateway.live.filter(event => event.type === 'tool_call_started').length, 2);
  assert.equal(gateway.live.some(event => event.type === 'tool_call_finished'), false);
  assert.equal(gateway.first.sdk.resultError.code, 'run_not_found');
  if (report.passed) {
    assert.deepEqual(item.disk.entries, entries); assert.deepEqual(item.disk.diagnostics, []);
    assert.deepEqual(item.disk.projectionError, {name: 'Error', message: 'Context contains unpaired tool calls'});
    assert.deepEqual(item.disk.replay, JSON.parse(JSON.stringify(replay)));
    assert.deepEqual(item.disk.recovery, JSON.parse(JSON.stringify(ledger.recover(start))));
    const cold = item.disk.cold;
    assert.equal(cold.creations, 0); assert.equal(cold.transcriptUnchanged, true); assert.equal(cold.effectsUnchanged, true);
    assert.deepEqual(cold.beforeQuery, gateway.first); assert.deepEqual(cold.afterQuery, gateway.first);
    assert.deepEqual(cold.replayEvents, gateway.live);
    assert.equal(item.disk.logs.length, 1); const log = item.disk.logs[0];
    assert.equal(log.logicalCallId, start.runId + ':model:1'); assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
    assert.deepEqual(JSON.parse(log.requestBody), item.http[0].body);
    const reconstructed = new Map();
    for (const line of log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')) {
      for (const choice of JSON.parse(line.slice(6)).choices ?? []) for (const fragment of choice.delta?.tool_calls ?? []) {
        const call = reconstructed.get(fragment.index) ?? {id: '', name: '', input: ''};
        if (fragment.id) {if (call.id) assert.equal(call.id, fragment.id); call.id = fragment.id;}
        call.name += fragment.function?.name ?? ''; call.input += fragment.function?.arguments ?? ''; reconstructed.set(fragment.index, call);
      }
    }
    assert.deepEqual([...reconstructed.values()].map(call => ({id: call.id, name: call.name, input: JSON.parse(call.input)})), calls.map(entry => entry.call));
  } else {
    assert.equal(report.children.find(child => child.pid !== report.children.at(-1).pid).code, 1);
    assert.match(report.error.message, /Context contains unpaired tool calls/);
  }
  const pids = [...new Set([report.pid, ...report.children.map(child => child.pid), ...item.sidecars.map(child => child.pid)])];
  for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  await assert.rejects(access(report.root), error => error.code === 'ENOENT');
  summaries.push({source: name, host: report.pid, sidecar: kill.childPid, entries: entries.length,
    originalRunnerPassed: report.passed === true, domainSuccesses: 2, projectedResults: 0,
    pairing: 'rejected: Context contains unpaired tool calls', ledger: 'result_unknown', gateway: 'completed/model_error',
    gatewayEvents: 9, coldQueriesExecuted: !!item.disk?.cold, pidsAbsent: pids});
}
const output = {pid: process.pid, passed: true, cases: summaries,
  limits: 'independent artifact verification passes; product Context pairing fails; send observation is attempted delivery after child death, not successful wire delivery; controlled child kill, no host crash or old owner reconciliation'};
await writeFile(artifact('recorder-result-sidecar-kill-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
