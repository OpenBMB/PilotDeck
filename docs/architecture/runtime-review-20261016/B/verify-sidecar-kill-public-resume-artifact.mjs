import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {buildOpenAIRequest} from '../../../../src/model/providers/openai/request.ts';
import {MessageProjector} from '../../../../src/context/projection/MessageProjector.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const parse = raw => raw.trim().split('\n').map(JSON.parse);
const json = value => JSON.parse(JSON.stringify(value));
const blocks = messages => messages.flatMap(message => message.content);
const samePath = process.argv.includes('--same-path');
const sourceName = samePath ? 'recorder-sidecar-kill-same-path.json' : 'recorder-result-sidecar-kill-v2.json';
const originalReport = JSON.parse(await readFile(artifact(sourceName), 'utf8'));
assert.equal(originalReport.passed, true);
const original = originalReport.cases[0];
const source = parse(original.rawTranscript);
assert.equal(source.length, 86);
const oldStart = source.find(entry => entry.type === 'agent_loop_operation_started');
const calls = source.filter(entry => entry.type === 'tool_call').map(entry => entry.call);
const ids = calls.map(call => call.id);
const oldRecovery = new SessionAgentLoopOperationLedger({sessionId: oldStart.sessionId, transcript: {}, restoredEntries: source}).recover(oldStart);
assert.equal(oldRecovery.state, 'result_unknown');
const cases = [];
for (const [name, mode, count] of samePath ? [[sourceName, 'followup', 118]] : [
  ['sidecar-kill-public-resume.json', 'guard', 96],
  ['sidecar-kill-public-resume-real.json', 'native', 97],
  ['sidecar-kill-public-resume-followup.json', 'followup', 118],
]) {
  const report = samePath ? original.samePath : JSON.parse(await readFile(artifact(name), 'utf8'));
  assert.equal(report.passed, true); assert.equal(report.cleaned, true);
  assert.equal(report.initialRaw, original.rawTranscript);
  assert.equal(report.resumeReturned, true); assert.deepEqual(report.resumeDiagnostics, []);
  assert.deepEqual(report.snapshot.messages, json(replayTranscriptEntries(source).messages));
  assert.throws(() => validateCompletedToolProjection(report.snapshot.messages), /unpaired tool calls/);
  const duplicate = report.attempts[0];
  assert.equal(duplicate.turnId, oldStart.turnId); assert.equal(duplicate.error.code, 'duplicate_turn_start');
  assert.deepEqual(duplicate.before, {wire: 0, counters: {prepare: 0, stream: 0, tools: 0}});
  assert.deepEqual(duplicate.after, duplicate.before);
  assert.ok(duplicate.rawAfter.startsWith(original.rawTranscript));
  const duplicateEntries = parse(duplicate.rawAfter);
  assert.equal(duplicateEntries.length, 87); assert.equal(duplicateEntries.at(-1).type, 'session_metadata');
  const entries = parse(report.finalRaw);
  assert.equal(entries.length, count); assert.ok(report.finalRaw.startsWith(original.rawTranscript));
  assert.deepEqual(entries.slice(0, 86), source); assert.deepEqual(entries, report.disk.entries);
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries); new ContextStore(replay.messages);
  assert.deepEqual(json(replay), report.disk.replay); assert.deepEqual(report.disk.diagnostics, []);
  assert.deepEqual(replay.diagnostics, []);
  assert.deepEqual(entries.filter(entry => ['tool_call', 'tool_result'].includes(entry.type)), source.filter(entry => ['tool_call', 'tool_result'].includes(entry.type)));
  const ledger = new SessionAgentLoopOperationLedger({sessionId: oldStart.sessionId, transcript: {}, restoredEntries: entries});
  const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started');
  assert.deepEqual(json(ledger.recover(oldStart)), json(oldRecovery));
  assert.deepEqual(report.disk.recoveries, starts.map(start => ({start, recovery: json(ledger.recover(start))})));
  const first = report.attempts[1];
  assert.deepEqual(first.after.counters, {prepare: 1, stream: 0, tools: 0});
  assert.equal(parse(first.rawAfter).length, mode === 'guard' ? 96 : 97);
  const finals = report.wire.filter(row => row.message.final).map(row => row.message);
  assert.equal(finals.length, mode === 'followup' ? 2 : 1); assert.equal(finals[0].outcome, 'failed');
  const projections = entries.filter(entry => entry.type === 'tool_result_message');
  if (mode === 'guard') {
    assert.equal(first.after.wire, 22); assert.equal(finals[0].payload.result, undefined);
    assert.equal(finals[0].payload.error.message, 'audit model prepare guard');
    assert.equal(ledger.recover(starts[1]).state, 'result_unknown');
    assert.equal(projections.length, 0);
    assert.throws(() => validateCompletedToolProjection(replay.messages), /unpaired tool calls/);
    assert.equal(report.disk.projectionError.message, 'Context contains unpaired tool calls');
  } else {
    assert.equal(first.after.wire, 28); assert.equal(finals[0].payload.result.type, 'error');
    assert.match(finals[0].payload.result.errors[0].message, /pilotdeck.auto-compact failed at requestRouted: Context contains unpaired tool calls/);
    assert.equal(ledger.recover(starts[1]).state, 'terminal');
    assert.equal(ledger.recover(starts[1]).resolution.outcome, 'failed');
    assert.deepEqual(entries.find(entry => entry.type === 'turn_result' && entry.turnId === first.turnId).result, ledger.recover(starts[1]).resolution.result);
    assert.equal(projections.length, 1); const projection = projections[0];
    assert.equal(projection.sequence, 93); assert.equal(projection.turnId, first.turnId);
    assert.equal(projection.runtimeCommit.owner, 'transcript'); assert.ok(projection.runtimeCommit.receiptId);
    assert.deepEqual(projection.runtimeCommit.input.content, projection.message.content);
    assert.deepEqual(projection.message.content.map(block => block.toolCallId), ids);
    for (const block of projection.message.content) {
      assert.equal(block.isError, true); assert.equal(block.raw.type, 'error');
      assert.equal(block.raw.error.code, 'tool_execution_failed');
      assert.equal(block.raw.error.message, 'Model error interrupted tool execution.');
      assert.equal(block.raw.metadata.recovery.failureClass, 'environment_issue');
    }
    validateCompletedToolProjection(replay.messages); assert.equal(report.disk.projectionError, undefined);
    assert.equal(report.preparations[0].request.toolChoice, 'none');
    assert.equal(blocks(report.preparations[0].request.messages).filter(block => block.type === 'tool_result').length, 0);
  }
  const http = report.http ?? [], logs = report.disk.logs ?? [];
  assert.equal(http.length, mode === 'followup' ? 1 : 0); assert.equal(logs.length, http.length);
  if (mode === 'followup') {
    assert.deepEqual(report.counters, {prepare: 2, stream: 1, tools: 0});
    assert.equal(report.attempts[2].after.wire, 91); assert.equal(finals[1].outcome, 'completed');
    assert.equal(ledger.recover(starts[2]).resolution.outcome, 'completed');
    const result = ledger.recover(starts[2]).resolution.result;
    assert.equal(result.type, 'success');
    assert.equal(result.finalMessage.content.map(block => block.text ?? '').join(''), 'B_KILL_RESUME_OK');
    const prepared = report.preparations[1];
    for (const request of [prepared.originalRequest, prepared.request]) {
      const results = blocks(request.messages).filter(block => block.type === 'tool_result');
      assert.deepEqual(results.map(block => block.toolCallId), ids);
      assert.ok(results.every(block => block.isError && block.content[0].text.includes('Model error interrupted tool execution.')));
      assert.ok(!JSON.stringify(request.messages).includes('[result truncated]'));
    }
    const projected = new MessageProjector().project({messages: prepared.request.messages});
    assert.deepEqual(projected.messages, prepared.request.messages);
    assert.deepEqual(projected.warnings, []);
    const built = buildOpenAIRequest(prepared.request, {id: 'Qwen3.5-27B', capabilities: {maxOutputTokens: 64}});
    assert.deepEqual(json(built.messages), http[0].body.messages);
    const body = http[0].body;
    assert.equal(http[0].status, 200); assert.equal(body.tool_choice, 'none'); assert.equal(body.max_tokens, 64);
    assert.deepEqual(body.messages.map(message => message.role), ['user', 'assistant', 'tool', 'tool', 'user', 'user']);
    assert.deepEqual(body.messages.filter(message => message.role === 'tool'), ids.map(id => ({role: 'tool', tool_call_id: id, content: '[result truncated]'})));
    assert.deepEqual(body.messages[1].tool_calls.map(call => ({id: call.id, name: call.function.name, input: JSON.parse(call.function.arguments)})), calls);
    const log = logs[0]; assert.deepEqual(JSON.parse(log.requestBody), body);
    assert.equal(log.logicalCallId, starts[2].runId + ':model:1'); assert.equal(prepared.invocationId, log.logicalCallId);
    for (const key of ['runId', 'turnId', 'sessionId']) assert.equal(log[key], starts[2][key]);
    assert.equal(log.httpStatus, 200); assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
    const choices = log.responseBody.split('\n').filter(line => line.startsWith('data: {')).flatMap(line => JSON.parse(line.slice(6)).choices ?? []);
    assert.equal(choices.map(choice => choice.delta?.content ?? '').join(''), 'B_KILL_RESUME_OK');
    assert.equal(choices.at(-1).finish_reason, 'stop'); assert.ok(log.responseBody.includes('data: [DONE]'));
  }
  assert.equal(report.counters.tools, 0);
  if (samePath) {
    assert.deepEqual(report.storageConfig, original.storageConfig);
    assert.equal(report.transcriptPath, original.transcriptPath);
    assert.equal(report.effectsBefore, 'B_RECORDER_1\nB_RECORDER_2\n');
    assert.equal(report.effectsBefore, original.effects); assert.equal(report.effectsAfter, original.effects);
    assert.equal(report.registryBefore, report.registryAfter);
    assert.equal(original.executions.length, 2); assert.equal(original.http.length, 1);
    assert.equal(original.resultWrites, 2); assert.equal(original.disk.projectionError.message, 'Context contains unpaired tool calls');
    assert.equal(original.sidecarKill.rawBefore, original.sidecarKill.rawAfterExit);
    assert.ok(original.rawTranscript.startsWith(original.sidecarKill.rawBefore));
    assert.deepEqual(original.sidecars[0].exit, {code: null, signal: 'SIGKILL'});
    for (const query of [original.gateway, original.afterResumeGateway]) {
      assert.deepEqual(query.before ?? query.first, original.gateway.first);
      assert.deepEqual(query.after, original.gateway.first); assert.deepEqual(query.replay, original.gateway.live);
      assert.equal(query.transcriptUnchanged, true);
    }
    assert.equal(original.gateway.first.get.state, 'completed');
    assert.equal(original.gateway.first.get.result.finishReason, 'model_error');
    assert.equal(original.gateway.first.sdk.resultError.code, 'run_not_found');
    assert.equal(original.gateway.live.length, 9); assert.equal(original.afterResumeGateway.creations, 0);
    const cold = original.afterResumeDisk;
    assert.deepEqual(cold.entries, entries); assert.deepEqual(cold.replay, report.disk.replay);
    assert.deepEqual(cold.recovery, json(oldRecovery)); assert.equal(cold.projectionError, undefined);
    assert.deepEqual(cold.cold.beforeQuery, original.gateway.first); assert.deepEqual(cold.cold.afterQuery, original.gateway.first);
    assert.deepEqual(cold.cold.replayEvents, original.gateway.live);
    assert.equal(cold.cold.creations, 0); assert.equal(cold.cold.transcriptUnchanged, true); assert.equal(cold.cold.effectsUnchanged, true);
    assert.equal(cold.logs.length, 1); assert.deepEqual(JSON.parse(cold.logs[0].requestBody), original.http[0].body);
    assert.equal(cold.logs[0].logicalCallId, oldStart.runId + ':model:1');
    new SessionRuntime().restore(cold.entries); validateCompletedToolProjection(replayTranscriptEntries(cold.entries).messages);
    assert.equal(originalReport.cleaned, true);
    for (const child of originalReport.children) assert.deepEqual({code: child.code, signal: child.signal}, {code: 0, signal: null});
    const originalPids = [originalReport.pid, ...originalReport.children.map(child => child.pid), ...original.sidecars.map(child => child.pid)];
    for (const pid of originalPids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
    await assert.rejects(access(originalReport.root), error => error.code === 'ENOENT');
  }
  const pids = [report.pid, report.reader.pid, ...report.sidecars.map(child => child.pid), ...(report.ssh ? [report.ssh.pid] : [])];
  assert.equal(report.reader.code, 0); assert.equal(report.disk.pid, report.reader.pid);
  for (const child of report.sidecars) assert.deepEqual(child.exit, {code: 0, signal: null});
  if (report.ssh) assert.deepEqual(report.ssh.exit, {code: 0, signal: null});
  for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  await assert.rejects(access(report.root), error => error.code === 'ENOENT');
  cases.push({source: name, mode, entries: count, originalPrefix: 86, oldLedger: 'result_unknown',
    newLedger: ledger.recover(starts[1]).state, compensationResults: projections.length * 2,
    actualHttp: http.length, tools: 0, pairing: mode === 'guard' ? 'rejected' : 'accepted', pidsAbsent: pids});
}
const output = {pid: process.pid, passed: true, cases, samePath,
  limits: (samePath ? 'original native storage/effects/Registry retained; independent post-resume old Gateway cold replay; ' : 'fresh-path exact JSONL import; ') +
    'guarded tools; native first new turn fails before HTTP; followup actual HTTP contains old call IDs with placeholder bodies, not full compensation or original success; no old unknown reconciliation'};
await writeFile(artifact(samePath ? 'recorder-sidecar-kill-same-path-verification.json' : 'sidecar-kill-public-resume-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
