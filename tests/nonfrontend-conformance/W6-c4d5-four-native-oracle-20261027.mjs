import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import ts from 'typescript';

const root = process.env.W6_ARTIFACT_ROOT;
const read = name => JSON.parse(fs.readFileSync(path.join(root, `${name}.json`), 'utf8'));
function files(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(folder, entry.name);
    return entry.isDirectory() ? files(target) : entry.isSymbolicLink() ? [] : [target];
  });
}
const checks = [];
const approval = read('approval');
assert.equal(approval.requests, 1);
assert.equal(approval.refusal, 'ORIGINAL_APPROVAL_REFUSED');
assert.deepEqual(approval.cold.snapshot, approval.snapshot);
assert.equal(approval.storeBytesUnchanged, true);
assert.equal(approval.snapshot.state.status, 'handoff');
assert.equal(approval.snapshot.approval.waitId, approval.snapshot.wait.id);
assert.equal(approval.snapshot.approval.revision, approval.snapshot.revision);
const approvalRoot = path.join(root, fs.readdirSync(root).find(name => name.startsWith('approval-') && fs.statSync(path.join(root, name)).isDirectory()));
const auth = new DatabaseSync(path.join(approvalRoot, 'auth.db'), { readOnly: true });
assert.equal(auth.prepare('SELECT count(*) AS n FROM users WHERE username = ?').get('owner').n, 1);
assert.equal(auth.prepare('SELECT value FROM app_config WHERE key = ?').get('jwt_secret').value, 'local-fixture-secret');
auth.close();
const persisted = files(approvalRoot).filter(file => file.endsWith('.json')).map(file => {
  try { return { file, value: JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { return null; }
}).find(row => row?.value.sessionId === 'original' && row.value.wait);
assert.ok(persisted, 'original SOP wait must remain in native storage');
assert.equal(persisted.value.revision, approval.snapshot.revision);
assert.equal(persisted.value.wait.id, approval.snapshot.wait.id);
assert.equal(persisted.value.resumeIntent, undefined);
checks.push({ row: 'approval-owner', requests: 1, coldSnapshotEqual: true, originalStateFile: persisted.file });

const memory = read('memory');
assert.deepEqual([memory.writes, memory.closes, memory.originalProvider, memory.advisoryCaptureResolved], [1, 1, true, true]);
assert.notEqual(memory.first.pid, memory.second.pid);
assert.deepEqual(memory.first.rows, memory.second.rows);
assert.equal(memory.first.rows.length, 1);
const memoryRoot = path.join(root, fs.readdirSync(root).find(name => name.startsWith('memory-') && fs.statSync(path.join(root, name)).isDirectory()));
const sqlite = files(memoryRoot).filter(file => file.endsWith('control.sqlite'));
assert.equal(sqlite.length, 1);
const db = new DatabaseSync(sqlite[0], { readOnly: true });
const nativeRows = db.prepare('SELECT * FROM l0_sessions').all();
assert.equal(nativeRows.length, 1);
assert.equal(nativeRows[0].session_key, 'original');
assert.equal(nativeRows[0].l0_index_id, memory.first.rows[0].l0IndexId);
assert.deepEqual(JSON.parse(nativeRows[0].messages_json), memory.first.rows[0].messages);
db.close();
checks.push({ row: 'memory', nativeRows: 1, distinctColdPids: true, writes: 1, closes: 1, sqlite: sqlite[0] });

const artifact = read('artifact');
assert.equal(artifact.writes, 1);
assert.equal(artifact.closes, 1);
assert.equal(artifact.originalToolSuccess, true);
assert.equal(artifact.durableReceiptClaimed, false);
assert.match(artifact.originalReleaseOwner, /selecting host owns close/);
assert.ok(artifact.compiledInputs.includes('src/gateway/client/GatewayToolResultArtifactStore.ts'));
assert.ok(artifact.compiledInputs.includes('src/gateway/client/GatewayAgentEventProjector.ts'));
for (const file of artifact.compiledInputs) {
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  assert.equal(fs.readFileSync(path.join(artifact.installedPackage, file.replace(/\.tsx?$/, '.js')), 'utf8'), compiled, file);
}
const spill = files(path.resolve(artifact.installedPackage, '../../..', 'spill'));
assert.equal(spill.length, 1);
assert.equal(fs.readFileSync(spill[0], 'utf8'), 'original native spill'.repeat(500));
checks.push({ row: 'tool-artifact', writes: 1, closes: 1, exactCompiledInputs: artifact.compiledInputs.length,
  nativeSpillFiles: 1, releaseOwner: artifact.originalReleaseOwner, fullReleaseAccepted: false });

const history = read('observation');
assert.deepEqual(history.first, history.cold.inventory);
assert.deepEqual([...history.selectedBackends].sort(), ['always-on.store', 'cron.store', 'model.attempt', 'runtime-live', 'runtime-trace', 'session.entry+session.turn'].sort());
assert.equal(history.sourceFiles.length, 5);
assert.equal(history.originalSourceBytesUnchanged, true);
assert.equal(history.completeWholeHistory, false);
for (const [source, count, completeness] of [['session.entry+session.turn', 2, 'complete'], ['cron.store', 2, 'complete'],
  ['always-on.store', 1, 'incomplete'], ['runtime-trace', 1, 'incomplete'], ['model.attempt', 1, 'incomplete'], ['runtime-live', 0, 'unavailable']]) {
  assert.equal(history.first[source].count, count);
  assert.equal(history.first[source].completeness, completeness);
}
assert.ok(history.first['runtime-live'].reasons.includes('memory_history_process_local'));
assert.ok(history.first['runtime-trace'].reasons.includes('runtime_entity_producer_coverage_unavailable'));
assert.ok(history.first['model.attempt'].reasons.includes('model_stats_not_invocation_history'));
assert.ok(history.first['always-on.store'].reasons.includes('always_on_phase_observed_records_only'));
const nativeFacts = history.sourceFiles.map(file => ({ file, rows: fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).length }));
assert.ok(nativeFacts.every(row => row.rows > 0));
checks.push({ row: 'observation-history', sixSources: true, nativeFacts, coldEqual: true, completenessNotPromoted: true });
fs.writeFileSync(path.join(root, 'W5-native-oracle.json'), JSON.stringify({ checks, pass: 4,
  productionCandidate: process.env.W5_FINAL_CANDIDATE ?? '6d1e7aab04ac9412b445b81cd55270b9ef413974', wholeClausePass: false }, null, 2) + '\n');
console.log(JSON.stringify({ independentNativeOraclePass: checks.length }));
