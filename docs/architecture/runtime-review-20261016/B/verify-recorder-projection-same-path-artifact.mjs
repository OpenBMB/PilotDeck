import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {verifyProjectionEvidence} from './verify-recorder-projection-unknown-artifact.mjs';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';
import {validateModuleMessage} from '../../../../src/agent/modules/protocol.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const source = 'recorder-projection-same-path.json';
const report = JSON.parse(await readFile(artifact(source), 'utf8'));
// This exception is restricted to the retained comparison failure, never a business pass.
assert.equal(report.pid, 16504);
assert.equal(Object.hasOwn(report, 'passed'), false);
assert.equal(report.error.name, 'AssertionError');
assert.ok(report.error.message.startsWith('Expected values to be strictly deep-equal:'));
assert.ok(report.error.message.includes('+       error: {'));
assert.ok(report.error.message.includes('-       error: PilotDeckError: AgentLoop terminal outcome is result_unknown'));
assert.ok(report.error.message.includes("code: 'result_unknown'"));
assert.ok(report.error.stack.endsWith('/B/verify-recorder-real-stdio.mjs:497:16'));
const baseline = await verifyProjectionEvidence(report);
const summaries = [], pids = new Set(baseline.pidsAbsent), roots = [report.root];
const json = value => JSON.parse(JSON.stringify(value));
for (const original of report.cases) {
  const fault = original.variant !== 'normal', nested = original.samePath;
  assert.equal(nested.passed, true); assert.equal(nested.cleaned, true); assert.equal(nested.error, undefined);
  assert.equal(nested.cases.length, 1);
  assert.equal(nested.source, original.storageConfig.projectRoot + '/same-path-source.json');
  assert.ok(nested.boundary.includes('original native storage path'));
  roots.push(nested.root); pids.add(nested.pid);
  for (const child of nested.children) {assert.equal(child.code, 0); assert.equal(child.signal, null); pids.add(child.pid);}
  const item = nested.cases[0], initial = original.disk.entries, entries = item.disk.entries;
  assert.equal(item.variant, original.variant);
  assert.deepEqual(item.storageConfig, original.storageConfig); assert.equal(item.transcriptPath, original.transcriptPath);
  assert.equal(item.importedRaw, original.rawTranscript);
  assert.ok(item.finalRaw.startsWith(original.rawTranscript));
  assert.deepEqual(item.finalRaw.trim().split('\n').map(JSON.parse), entries);
  assert.deepEqual(entries.slice(0, initial.length), initial);
  assert.equal(initial.length, fault ? 60 : 56); assert.equal(entries.length, fault ? 82 : 78);
  assert.equal(item.effectsBefore, original.effects); assert.equal(item.effectsAfter, original.effects);
  assert.equal(item.registryBefore, item.registryAfter);
  const registry = JSON.parse(item.registryBefore);
  assert.equal(registry.records.length, 1); assert.equal(registry.records[0].state, fault ? 'interrupted' : 'completed');
  assert.equal(item.retryError.code, 'duplicate_turn_start');
  assert.deepEqual(item.retryEvents, [{type: 'session_started', sessionId: original.storageConfig.sessionId}]);
  for (const key of ['http', 'wire', 'preparations', 'toolExecutions']) assert.equal(item.afterRetry[key], 0);
  assert.deepEqual(item.afterRetry.disk.diagnostics, []);
  assert.deepEqual(item.afterRetry.disk.entries.slice(0, initial.length), initial);
  assert.equal(item.afterRetry.disk.entries.length, initial.length + 1);
  assert.equal(item.afterRetry.disk.entries.at(-1).type, 'session_metadata');
  const initialReplay = replayTranscriptEntries(initial);
  assert.deepEqual(item.snapshot.messages, json(initialReplay.messages));
  assert.deepEqual(item.diagnostics, initialReplay.diagnostics);
  assert.equal(item.diagnostics.length, fault ? 2 : 0);
  for (const warning of item.diagnostics) assert.deepEqual(warning, {code: 'transcript_entry_invalid', severity: 'warning',
    message: `Skipping durable message for incomplete turn ${initial[0].turnId}.`});
  if (fault) assert.deepEqual(item.snapshot.messages.map(message => message.role), ['user']);
  assert.equal(item.http.length, 1); assert.equal(item.preparations.length, 1); assert.equal(item.toolExecutions, 0);
  assert.equal(item.newInput, 'Reply only B_RECORDER_RESUME_OK. Do not call tools.');
  const http = item.http[0], prepared = item.preparations[0], wire = item.wire.map(row => row.message);
  assert.equal(http.status, 200); assert.equal(http.body.model, 'Qwen3.5-27B'); assert.equal(http.body.tool_choice, 'none');
  assert.deepEqual(prepared.request.messages.slice(0, -1), item.snapshot.messages);
  assert.equal(prepared.request.messages.at(-1).content[0].text, item.newInput);
  assert.deepEqual(http.body.messages.filter(message => message.role !== 'system').map(message => message.role),
    fault ? ['user', 'user'] : ['user', 'assistant', 'tool', 'assistant', 'user']);
  const projection = initial.find(entry => entry.type === 'tool_result_message').message.content[0];
  const modelResults = prepared.request.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result');
  assert.deepEqual(modelResults, fault ? [] : [projection]);
  assert.deepEqual(http.body.messages.filter(message => message.role === 'tool').map(message => ({id: message.tool_call_id, content: message.content})),
    fault ? [] : [{id: projection.toolCallId, content: projection.content.map(block => block.text ?? '').join('\n')}]);
  for (const message of wire) assert.equal(validateModuleMessage(message).ok, true);
  assert.equal(wire.filter(message => message.method === 'execute').length, 1);
  assert.equal(wire.filter(message => message.payload?.operation === 'execute_batch').length, 0);
  const finals = wire.filter(message => message.final); assert.equal(finals.length, 1); assert.equal(finals[0].outcome, 'completed');
  new SessionRuntime().restore(entries);
  assert.deepEqual(item.disk.diagnostics, []);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  assert.deepEqual(json(replay), item.disk.replay);
  const starts = entries.filter(entry => entry.type === 'agent_loop_operation_started'); assert.equal(starts.length, 2);
  const ledger = new SessionAgentLoopOperationLedger({sessionId: initial[0].sessionId, transcript: {}, restoredEntries: entries});
  assert.deepEqual(item.disk.recoveries, starts.map(start => ({start, recovery: json(ledger.recover(start))})));
  assert.deepEqual(item.disk.recoveries[0].recovery, original.disk.recovery);
  assert.equal(starts[1].turnId, 'b-recorder-resumed-new');
  assert.equal(item.disk.recoveries[1].recovery.resolution.outcome, 'completed');
  assert.equal(item.disk.recoveries[1].recovery.resolution.result.type, 'success');
  const additions = entries.slice(initial.length);
  for (const type of ['tool_call', 'tool_result', 'tool_result_message']) assert.equal(additions.filter(entry => entry.type === type).length, 0);
  assert.equal(item.events.filter(event => event.type === 'turn_completed').length, 1);
  const completed = item.events.find(event => event.type === 'turn_completed');
  assert.equal(completed.result.type, 'success');
  assert.equal(completed.result.finalMessage.content[0].text, 'B_RECORDER_RESUME_OK');
  assert.equal(item.disk.logs.length, 1);
  const log = item.disk.logs[0];
  for (const key of ['sessionId', 'turnId', 'runId']) assert.equal(log[key], starts[1][key]);
  assert.equal(log.logicalCallId, prepared.invocationId); assert.equal(log.logicalCallId, starts[1].runId + ':model:1');
  assert.equal(log.httpStatus, 200); assert.equal(log.outcome, 'success'); assert.equal(log.responseComplete, true);
  assert.deepEqual(JSON.parse(log.requestBody), http.body);
  const choices = log.responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]')
    .flatMap(line => JSON.parse(line.slice(6)).choices ?? []);
  assert.ok(log.responseBody.includes('data: [DONE]'));
  assert.equal(choices.map(choice => choice.delta?.content ?? '').join(''), 'B_RECORDER_RESUME_OK');
  assert.equal(choices.flatMap(choice => choice.delta?.tool_calls ?? []).length, 0);
  const gateway = original.afterResumeGateway, disk = original.afterResumeDisk;
  assert.deepEqual(gateway.before, original.gateway.first); assert.deepEqual(gateway.after, original.gateway.first);
  assert.deepEqual(gateway.replay, original.gateway.live); assert.equal(gateway.creations, 0); assert.equal(gateway.transcriptUnchanged, true);
  assert.deepEqual(disk.entries, entries); assert.deepEqual(disk.diagnostics, []); assert.deepEqual(disk.replay, item.disk.replay);
  assert.deepEqual(disk.recovery, original.disk.recovery);
  assert.deepEqual(disk.cold.beforeQuery, original.gateway.first); assert.deepEqual(disk.cold.afterQuery, original.gateway.first);
  assert.deepEqual(disk.cold.replayEvents, original.gateway.live);
  assert.equal(disk.cold.creations, 0); assert.equal(disk.cold.transcriptUnchanged, true); assert.equal(disk.cold.effectsUnchanged, true);
  pids.add(item.disk.pid); pids.add(disk.pid);
  for (const sidecar of item.sidecars) {assert.deepEqual(sidecar.exit, {code: 0, signal: null}); pids.add(sidecar.pid);}
  summaries.push({variant: item.variant, entriesBefore: initial.length, entriesAfter: entries.length, resumePid: nested.pid,
    sidecars: item.sidecars.map(row => row.pid), diagnostics: item.diagnostics.length, retry: item.retryError.code,
    resumedHttpRoles: http.body.messages.filter(message => message.role !== 'system').map(message => message.role),
    resumedHttp: 1, resumedTools: 0, oldLedger: original.disk.recovery.state, oldGateway: original.gateway.first.get.state,
    oldGatewayEvents: original.gateway.live.length, originalPrefixUnchanged: true, effectsUnchanged: true, registryUnchanged: true,
    originalReader: original.disk.pid, resumeReader: item.disk.pid, afterResumeReader: disk.pid});
}
for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
for (const root of roots) await assert.rejects(access(root), error => error.code === 'ENOENT');
const output = {pid: process.pid, source, passed: true, parentPassed: false, parentFailure: 'SDK Error instance versus serialized JSON at original runner line 497',
  baseline: baseline.cases, cases: summaries, pidsAbsent: [...pids], rootsAbsent: roots,
  limits: 'retained parent exit1; independent artifact assertions only; original-path public resume starts a new execution; saved incomplete-turn tool projection excluded from new model request; old unknown not settled; no business rerun'};
await writeFile(artifact('recorder-projection-same-path-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
