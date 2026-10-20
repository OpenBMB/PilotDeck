import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {verifyProjectionEvidence} from './verify-recorder-projection-unknown-artifact.mjs';
import {validateModuleMessage} from '../../../../src/agent/modules/protocol.ts';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const source = 'recorder-projection-terminal-controls.json';
const report = JSON.parse(await readFile(artifact(source), 'utf8'));
assert.equal(report.passed, true); assert.equal(report.error, undefined);
assert.ok(report.boundary.includes('holds original completed/unknown final'));
const baseline = await verifyProjectionEvidence(report), summaries = [];
for (const item of report.cases) {
  const fault = item.variant !== 'normal', wire = item.wire.map(row => row.message);
  const diagnostic = item.controls, exchanges = diagnostic.exchanges;
  const start = item.disk.entries.find(entry => entry.type === 'agent_loop_operation_started');
  const final = wire.find(message => message.final && message.operationId === start.operationId);
  assert.deepEqual(diagnostic.final, final);
  assert.equal(final.outcome, fault ? 'result_unknown' : 'completed');
  assert.equal(diagnostic.beforeRaw, diagnostic.afterRaw); assert.equal(diagnostic.beforeEffects, diagnostic.afterEffects);
  assert.equal(diagnostic.beforeEffects, item.effects); assert.ok(item.rawTranscript.startsWith(diagnostic.beforeRaw));
  const beforeEntries = diagnostic.beforeRaw.trim().split('\n').map(JSON.parse);
  assert.deepEqual(beforeEntries, item.disk.entries.slice(0, beforeEntries.length));
  assert.equal(beforeEntries.some(entry => entry.type === 'agent_loop_operation_terminal'), false);
  assert.equal(beforeEntries.some(entry => entry.type === 'turn_result'), false);
  assert.equal(item.disk.entries.length - beforeEntries.length, fault ? 3 : 4);
  const capabilities = wire.find(message => message.payload?.methods).payload;
  assert.equal(capabilities.methods.find(method => method.name === 'execute').resumeSupport, 'none');
  assert.equal(capabilities.methods.find(method => method.name === 'resume').enabled, false);
  assert.equal(capabilities.methods.find(method => method.name === 'ack').enabled, false);
  assert.deepEqual(exchanges.map(exchange => exchange.request.method), ['status', 'resume', 'ack', 'status']);
  let position = wire.indexOf(final);
  for (const {request, response} of exchanges) {
    assert.equal(validateModuleMessage(request).ok, true); assert.equal(validateModuleMessage(response).ok, true);
    const requestIndex = wire.findIndex(message => message.messageId === request.messageId);
    const responseIndex = wire.findIndex(message => message.inReplyTo === request.messageId);
    assert.ok(position < requestIndex && requestIndex < responseIndex); position = responseIndex;
    assert.deepEqual(wire[requestIndex], request); assert.deepEqual(wire[responseIndex], response);
    if (request.method === 'status') {
      assert.equal(request.requestId, start.requestId); assert.equal(response.ok, true);
      assert.equal(response.payload.state, fault ? 'resolving' : 'completed');
      assert.equal(response.payload.outcome, final.outcome);
      assert.equal(response.payload.runId, start.runId); assert.equal(response.payload.operationId, start.operationId);
      assert.deepEqual(response.payload.requestIds, [start.requestId]); assert.equal(response.payload.cancelRequested, false);
    } else {
      assert.equal(request.streamId, final.streamId); assert.equal(request.lastAppliedSequence, final.sequence - 1);
      assert.equal(response.ok, false); assert.equal(response.code, request.method === 'resume' ? 'RESUME_UNSUPPORTED' : 'ACK_UNSUPPORTED');
      assert.equal(response.final, undefined); assert.equal(response.payload, undefined);
    }
  }
  assert.deepEqual(exchanges[0].response.payload, exchanges[3].response.payload);
  const hello = wire.find(message => message.moduleInstanceId);
  assert.deepEqual(exchanges[1].request.previousBinding, {moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration});
  const priorEvents = wire.slice(0, wire.indexOf(final)).filter(message => message.kind === 'event' && message.streamId === final.streamId);
  assert.deepEqual(priorEvents.map(message => message.sequence), Array.from({length: final.sequence}, (_, index) => index));
  assert.equal(wire.filter(message => message.method === 'execute').length, 1);
  assert.equal(wire.filter(message => message.kind === 'response' && !message.ok).length, fault ? 3 : 2);
  const negativeControls = exchanges.filter(exchange => !exchange.response.ok);
  assert.equal(negativeControls.length, 2);
  summaries.push({variant: item.variant, entries: item.disk.entries.length, beforeFinalDeliveryEntries: beforeEntries.length,
    finalOutcome: final.outcome, finalSequence: final.sequence, status: exchanges[0].response.payload,
    resumeCode: exchanges[1].response.code, ackCode: exchanges[2].response.code,
    controlsUnchanged: true, http: item.http.length, effects: 1, ledger: item.disk.recovery.state,
    gateway: item.gateway.first.get.state, gatewayEvents: item.gateway.live.length});
}
const output = {pid: process.pid, source, passed: true, baseline: baseline.cases, cases: summaries, pidsAbsent: baseline.pidsAbsent,
  limits: 'audit holds final before host delivery and directly probes live same-instance controls; no automatic reconnect, stream resume, acknowledgement support, Context repair or old operation settlement'};
await writeFile(artifact('recorder-projection-terminal-controls-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
