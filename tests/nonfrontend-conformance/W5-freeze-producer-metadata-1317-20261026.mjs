import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-metadata-interfaces-1317-20261026';
const production = ['src/always-on/runtime/NativeAutomationStorageAssembly.ts', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts',
  'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/cron/runtime/CronProjectStorageProvider.ts',
  'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts', 'src/plan-todo/runtime/NativePlanTodoRuntime.ts'];
const files = [...production, 'tests/nonfrontend-conformance/W5-producer-metadata-interfaces-1317-20261026.spec.ts'];
const disk = fs.statfsSync(path.dirname(artifact), { bigint: true });
const available = disk.bavail * disk.bsize;
assert.ok(available >= 10n * 1024n ** 3n);
assert.equal(fs.existsSync(artifact), false);
execFileSync('git', ['diff', '--check', '--', ...files], { cwd: root });
fs.mkdirSync(path.join(artifact, 'candidate'), { recursive: true });
const inputs = files.map(file => {
  const original = path.join(root, file), copy = path.join(artifact, 'candidate', file);
  const before = fs.statSync(original, { bigint: true });
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  execFileSync('/bin/cp', ['-c', '-p', original, copy]);
  assert.ok(fs.readFileSync(copy).equals(fs.readFileSync(original)));
  assert.equal(fs.statSync(original, { bigint: true }).mtimeNs, before.mtimeNs);
  return { file, original, copy, bytes: Number(before.size), source_mtime_ns: String(before.mtimeNs),
    copy_mtime_ns: String(fs.statSync(copy, { bigint: true }).mtimeNs), copy_equal: true };
});
const manifest = { id: 'W5-PRODUCER-METADATA-INTERFACES-1317-20261026', created_at: new Date().toISOString(),
  root, candidate: path.join(artifact, 'candidate'), inputs, input_count: inputs.length, production_delta_paths: production,
  authority: 'Coordinator13:17 W5 owner repair and W6-PRODUCER-METADATA-INTERFACES-1317-20261026',
  baseline: 'native-storage-producer-repair-20261026-c remains immutable;this sparse successor includes its two unchanged provider files',
  validation: 'Scoped git diff --check and exact APFS clone byte/ns-mtime correspondence only',
  behavior_runs: 0, type_runs: 0, pending_tests: 4, source_drift: [], available_before_capture: String(available),
  no_competing_runner: true, external_dependencies: 'Sparse delivery;W6 supplies newly named frozen successor dependency closure',
  acceptance: 'Author implementation only;no behavior/type/full graph or independent acceptance',
  cron_multiwriter_cross_process_expectedRevision_required: true,
  original_reds_preserved: true, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
fs.writeFileSync(path.join(artifact, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ artifact, input_count: inputs.length, behavior_runs: 0, type_runs: 0, source_drift: [] }));
