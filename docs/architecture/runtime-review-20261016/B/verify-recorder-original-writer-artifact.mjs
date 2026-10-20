import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {verifyProjectionEvidence} from './verify-recorder-projection-unknown-artifact.mjs';

const artifact = name => new URL('./artifacts/' + name, import.meta.url);
const source = 'recorder-projection-original-writer.json';
const report = JSON.parse(await readFile(artifact(source), 'utf8'));
assert.equal(report.passed, true); assert.equal(report.error, undefined);
assert.ok(report.boundary.includes('original commit memo/rejection identity probes without save'));
const baseline = await verifyProjectionEvidence(report), summaries = [];
for (const item of report.cases) {
  const fault = item.variant !== 'normal', probe = item.sameWriterReceipt;
  const projection = item.disk.entries.find(entry => entry.type === 'tool_result_message');
  const saved = projection.runtimeCommit;
  const receipt = {receiptId: saved.receiptId, operationId: saved.operationId, owner: saved.owner,
    confirmation: 'entries', entries: [{entryId: projection.entryId, sequence: projection.sequence, recordKind: projection.type}]};
  assert.deepEqual(probe.nativeEntries, [projection]);
  assert.equal(probe.samePromise, true); assert.equal(probe.queryCalls, 0); assert.equal(probe.saveCalls, 0);
  assert.equal(probe.conflictRejected, true); assert.deepEqual(probe.first, probe.repeated);
  assert.equal(probe.rawBefore, probe.rawAfter); assert.equal(probe.rawAfter, item.rawTranscript);
  assert.equal(probe.effectsBefore, item.effects); assert.equal(probe.effectsAfter, item.effects);
  assert.equal(probe.registryBefore, probe.registryAfter);
  assert.deepEqual(probe.beforeCounts, probe.afterCounts); assert.deepEqual(probe.afterCounts, item.gateway.afterCounts);
  assert.deepEqual(probe.beforeQuery, probe.afterQuery); assert.deepEqual(probe.afterQuery, item.gateway.first);
  const registry = JSON.parse(probe.registryAfter);
  assert.equal(registry.records.length, 1); assert.equal(registry.records[0].state, fault ? 'interrupted' : 'completed');
  assert.equal(registry.records[0].lastSeq, item.gateway.live.length);
  assert.deepEqual(item.disk.receiptRecovery.first, receipt);
  if (fault) {
    assert.equal(probe.originalErrorIdentity, true);
    assert.deepEqual(probe.first, {error: {name: 'CommitResultUnknownError', code: 'AGENT_LOOP_RESULT_UNKNOWN',
      message: `Commit ${saved.operationId} is unknown or unconfirmed`, receipt: {...receipt, confirmation: 'unknown'}}});
    assert.deepEqual(probe.first.error.receipt, item.projectionFault.receipt);
    assert.equal(item.disk.recovery.state, 'result_unknown');
  } else {
    assert.equal(probe.originalErrorIdentity, null); assert.deepEqual(probe.first, {receipt});
  }
  summaries.push({variant: item.variant, entries: item.disk.entries.length, originalWriter: fault ? 'same rejected promise and original error' : 'same fulfilled promise',
    originalNativeQueryEntries: probe.nativeEntries.length, retryNativeQueries: probe.queryCalls, retrySaveCalls: probe.saveCalls,
    coldConfirmation: item.disk.receiptRecovery.first.confirmation, receiptId: saved.receiptId, operationId: saved.operationId,
    domainSequence: item.disk.entries.find(entry => entry.type === 'tool_result').sequence, projectionSequence: projection.sequence,
    http: item.http.length, effects: 1, ledger: item.disk.recovery.state, gateway: item.gateway.first.get.state,
    gatewayEvents: item.gateway.live.length, transcriptUnchanged: true, effectsUnchanged: true, registryUnchanged: true});
}
const output = {pid: process.pid, source, passed: true, baseline: baseline.cases, cases: summaries, pidsAbsent: baseline.pidsAbsent,
  limits: 'audit directly calls original writer commit port after real business termination and before Gateway/session shutdown; no automatic client retry, live Context repair, original operation reconciliation or tool rerun'};
await writeFile(artifact('recorder-projection-original-writer-verification.json'), JSON.stringify(output, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(output));
