import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const summaries = [], absent = new Set(), json = value => JSON.parse(JSON.stringify(value));
for (const [index, suffix] of ['', '-v2', '-v3'].entries()) {
  const source = 'gateway-plugin-state-real-reopen' + suffix + '.json';
  const report = JSON.parse(await readFile(artifact(source), 'utf8'));
  const item = report.cases[0], result = item.result, cold = result.cold.result, success = index === 2;
  assert.equal(report.tempRemoved, true); assert.equal(item.exit.code, success ? 0 : 1);
  assert.equal(result.cold.exit.code, success ? 0 : 1);
  assert.equal(result.providerRequests.length, 3); assert.equal(result.invocations.length, 3);
  assert.deepEqual(result.marks.filter(mark => mark.type === 'create').map(mark => mark.state),
    [null, {version: 1, value: {count: 1}}, null]);
  assert.deepEqual(result.marks.filter(mark => mark.type === 'snapshot').map(mark => mark.count), [1, 2, 1]);
  const executes = result.wire.filter(row => row.direction === 'to-sidecar' && row.frame?.method === 'execute');
  const finals = result.wire.filter(row => row.direction === 'from-sidecar' && row.frame?.final);
  assert.deepEqual(executes.map(row => row.frame.payload.pluginState), [{}, {'b-first': {version: 1, value: {count: 1}}}]);
  assert.deepEqual(finals.map(row => row.frame.payload.pluginState),
    [1, 2].map(count => ({'b-first': {version: 1, value: {count}}})));
  for (const [requestIndex, request] of result.providerRequests.entries()) {
    const runId = ['state-counter', 'state-counter-restored', 'state-counter-cold'][requestIndex];
    const invocation = result.invocations.find(row => row.logicalCallId === runId + ':model:1');
    assert.ok(invocation); assert.equal(invocation.runId, runId); assert.equal(invocation.turnId, runId);
    assert.equal(invocation.sessionId, 'b-plugin-startup'); assert.equal(invocation.attempt, 1);
    assert.deepEqual(JSON.parse(invocation.requestBody), request.body);
    assert.equal(invocation.responseBody, request.responseBody); assert.equal(invocation.responseComplete, success);
    assert.equal(request.complete, true); assert.equal(request.path, '/v1/chat/completions');
    assert.equal(request.status, success ? 200 : 400); assert.equal(invocation.httpStatus, request.status);
    assert.equal(invocation.outcome, success ? 'success' : 'provider_error');
    if (success) {
      assert.equal(Object.hasOwn(request.body, 'tools'), false); assert.equal(request.body.tool_choice, 'none');
      assert.equal(request.body.messages.filter(message => message.role === 'system').length, 1);
      assert.equal(request.body.messages[0].role, 'system');
      assert.ok(request.responseBody.includes('data: [DONE]'));
      const text = request.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
        .flatMap(line => JSON.parse(line.slice(6)).choices ?? []).map(choice => choice.delta?.content ?? '').join('');
      assert.equal(text, 'B_PLUGIN_REAL_OK');
    } else assert.match(request.responseBody, index === 0 ? /must not be an empty array/ : /System message must be at the beginning/);
  }
  if (success) {
    assert.equal(cold.checks, 'passed'); assert.equal(result.error, undefined);
    assert.equal(result.validation.fileUnchangedDuringRead, true);
    const snapshots = [result, result.restored, cold];
    for (const [snapshotIndex, snapshot] of snapshots.entries()) {
      new SessionRuntime().restore(snapshot.entries);
      const replay = replayTranscriptEntries(snapshot.entries);
      new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
      assert.deepEqual(replay.diagnostics, []);
      assert.equal(snapshot.entries.some(entry => ['tool_call', 'tool_result', 'tool_result_message'].includes(entry.type)), false);
      const ledger = new SessionAgentLoopOperationLedger({sessionId: 'b-plugin-startup', restoredEntries: snapshot.entries, transcript: {}});
      const starts = snapshot.entries.filter(entry => entry.type === 'agent_loop_operation_started');
      assert.equal(starts.length, snapshotIndex + 1);
      for (const start of starts) {
        const recovered = ledger.recover(start);
        assert.equal(recovered.state, 'terminal'); assert.equal(recovered.resolution.outcome, 'completed');
        assert.deepEqual(json(recovered), snapshot.operations.find(row => row.operationId === start.operationId).recovery);
        assert.equal(Object.hasOwn(recovered.resolution, 'pluginState'), false);
      }
      assert.equal(new Set(starts.map(start => start.binding.moduleInstanceId)).size, starts.length);
      assert.equal(new Set(starts.map(start => start.binding.connectionGeneration)).size, starts.length);
      for (const terminal of snapshot.entries.filter(entry => entry.type === 'agent_loop_operation_terminal')) {
        assert.equal(Object.hasOwn(terminal, 'pluginState'), false);
      }
      assert.deepEqual(snapshot.events, snapshot.durableEvents.events.map(row => row.event));
      assert.equal(snapshot.run.result.finishReason, 'completed');
    }
    assert.equal(result.restored.originalPrefixUnchanged, true); assert.equal(cold.prefixUnchanged, true);
    assert.equal(result.oldRetry.transcriptUnchanged, true); assert.equal(result.oldRetry.marksUnchanged, true);
    assert.deepEqual(result.oldRetry.transport, []); assert.deepEqual(result.oldRetry.events, result.events);
    assert.equal(cold.queryUnchanged, true); assert.equal(cold.retry.transcriptUnchanged, true);
    assert.equal(cold.retry.marksUnchanged, true); assert.deepEqual(cold.retry.transport, []);
    for (const value of [result.restored.oldRunAfter, cold.oldRunBefore, cold.oldRunAfter]) assert.deepEqual(value, result.run);
    for (const value of [result.restored.oldEventsAfter, cold.oldEventsBefore, cold.oldEventsAfter]) assert.deepEqual(value, result.durableEvents);
  } else {
    assert.ok(report.error); assert.ok(result.error); assert.ok(cold.error);
    assert.equal(cold.operations.length, 3);
    assert.deepEqual(cold.operations.map(row => row.recovery.resolution.outcome), ['failed', 'failed', 'failed']);
  }
  for (const pid of [report.pid, report.ssh.pid, item.pid, result.cold.pid, ...result.marks.map(mark => mark.pid)]) absent.add(pid);
  await assert.rejects(access(report.root), error => error.code === 'ENOENT');
  summaries.push({source, parent: report.pid, host: item.pid, cold: result.cold.pid, ssh: report.ssh.pid,
    status: success ? 'business completed' : 'retained probe request failure', http: result.providerRequests.map(row => row.status),
    entries: [result.entries.length, result.restored.entries.length, cold.entries.length], stateCounts: [1, 2, 1],
    events: [result.events.length, result.restored.events.length, cold.events.length]});
}
for (const pid of absent) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
const output = {pid: process.pid, passed: true, batches: summaries, pidsAbsent: [...absent],
  limits: 'cold create/snapshot markers only; cold execute/final wire not captured; request effect changes only provider candidate; no durable plugin-state migration or management receipt acceptance'};
await writeFile(artifact('gateway-plugin-state-real-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
