import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/domain-metadata-return-surface-20261026';
assert.equal(fs.existsSync(out), false);
const stats = fs.statfsSync(root);
assert.ok(stats.bavail * stats.bsize >= 10 * 1024 ** 3);
const files = [
  'src/agent/runtime/DomainModuleAssembly.ts',
  'src/cron/runtime/CronManager.ts',
  'src/cron/runtime/CronRuntime.ts',
  'src/always-on/runtime/AlwaysOnManager.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts',
  'src/plan-todo/runtime/NativePlanTodoRuntime.ts',
];
execFileSync('git', ['diff', '--check', '--', ...files], { cwd: root });
const baseline = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/final-integration-successor-b-20261026/PilotDeck';
const source = files.map(file => ({ file, bytes: fs.readFileSync(path.join(root, file)),
  mtime: fs.statSync(path.join(root, file), { bigint: true }).mtimeNs }));
fs.mkdirSync(out);
const candidate = path.join(out, 'candidate');
for (const entry of source) {
  for (const [folder, from] of [['candidate', root], ['baseline-b', baseline]]) {
    const target = path.join(out, folder, entry.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(from, entry.file), target, fs.constants.COPYFILE_EXCL);
  }
}
const drift = source.filter(entry => !entry.bytes.equals(fs.readFileSync(path.join(root, entry.file)))
  || entry.mtime !== fs.statSync(path.join(root, entry.file), { bigint: true }).mtimeNs).map(entry => entry.file);
assert.deepEqual(drift, []);
const inputs = source.map(entry => ({ file: entry.file, bytes: entry.bytes.length, source_mtime_ns: String(entry.mtime),
  copy_equal: entry.bytes.equals(fs.readFileSync(path.join(candidate, entry.file))) }));
assert.ok(inputs.every(entry => entry.copy_equal));
const manifest = { id: 'W5-DOMAIN-METADATA-RETURN-SURFACE-20261026', created_at: new Date().toISOString(), root, candidate,
  baseline, inputs, input_count: files.length, source_drift: drift,
  authority: 'Coordinator12:47 and W6 exact f12b-root-metadata-request-20261026; implement and freeze domain metadata without local runner',
  production_delta_paths: files, behavior_runs: 0, type_runs: 0, validation: 'Scoped git diff --check and exact six-file copy equality only',
  partial: 'Existing consumer-local borrowed storage/catalog/transcript/projection records remain explicitly incomplete;no independent producer graph fabricated',
  external_dependencies: 'Sparse six-file delivery only;W6 supplies exact frozen successor dependency closure',
  historical_reds_preserved: true, independent_acceptance: false, full_graph_acceptance: false,
  whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
fs.copyFileSync(new URL(import.meta.url), path.join(out, 'freeze.mjs'));
console.log(JSON.stringify({ candidate, manifest: path.join(out, 'manifest.json'), inputs: files.length, drift, behavior_runs: 0, type_runs: 0 }));
