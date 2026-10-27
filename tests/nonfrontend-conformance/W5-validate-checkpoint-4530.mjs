import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5', root = join(artifacts, 'r4530-checkpoint-a');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.ok(!existsSync(root));
const started = new Date().toISOString(), runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl'));
assert.equal(runs.length, 707); assert.equal(new Set(runs.map(r => r.run_id)).size, 707);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531);
assert.equal(rows(join(base, 'reviews/remaining-disposition-3720.jsonl')).length, 177);
assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 208);
const newRuns = runs.slice(701); assert.equal(newRuns.length, 6);
for (const run of newRuns) {
  const receipt = JSON.parse(read(run.receipt)); assert.equal(receipt.run_id, run.run_id); assert.deepEqual(receipt.counts, run.counts);
  assert.equal(receipt.signal, null); assert.deepEqual(receipt.drift, []); assert.equal(run.focused_types.diagnostics, 0);
  for (const line of [...receipt.passing, ...receipt.failing]) assert.ok(read(receipt.artifact).split('\n').includes(line));
}
assert.equal(newRuns.find(r => r.run_id.endsWith('unlink-4440-a')).classification, 'FIXTURE_DIAGNOSTIC_EXPECTED_RAW_ERROR_INSTEAD_OF_TAGS');
const red = newRuns.find(r => r.run_id.includes('runnow-input-4510')); assert.equal(red.counts.fail, 1);
assert.ok(read(red.artifact).includes('"childMessage":"Other task message"'));
const defects = rows(join(base, 'defects.jsonl'));
assert.equal(defects.find(r => r.id === 'W5-CR-16').status, 'INDEPENDENTLY_VERIFIED_BOUNDED');
assert.equal(defects.find(r => r.id === 'W5-CR-17').status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
assert.equal(defects.find(r => r.id === 'W5-PL-04').status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
const support = rows(join(base, 'reviews/support-doc-semantics-4460.jsonl')); assert.equal(support.length, 5);
assert.equal(support[1].local_links_verified.length, 8);
for (const row of support) {
  assert.equal(row.whole_clause_pass, false);
  for (const anchor of row.anchors) assert.ok(read(join(cwd, anchor.path)).split('\n')[anchor.line - 1].includes(anchor.text));
  for (const input of row.inputs) { const s = statSync(join(cwd, input.path)); assert.equal(s.size, input.bytes); assert.equal(s.mtimeMs, input.mtime_ms); }
}
const r52 = JSON.parse(read(join(base, 'reviews/w4-r52-consumption-4450.json'))); assert.equal(r52.checked.length, 5);
assert.equal(r52.checked.reduce((n, r) => n + r.original_input_files_verified, 0), 1183);
const w4 = JSON.parse(read(join(cwd, r52.reviewer_receipt)));
for (const r of w4.runs) for (const p of r.preservation) { assert.ok(readFileSync(p.source).equals(readFileSync(p.copy))); assert.equal(statSync(p.source).mtimeMs, p.mtime_ms); }
for (const file of ['cron-migration-boundaries-4430.json', 'w4-r52-consumption-4450.json', 'cron-copy-boundary-4480.json', 'ao-native-partial-4500.json', 'cron-runnow-input-4520.json']) {
  const report = JSON.parse(read(join(base, 'reviews', file))); assert.equal(report.whole_clause_pass, false); assert.deepEqual(report.production_edits, []);
}
const scripts = ['W5-register-cron-migration-4430.mjs', 'W5-consume-w4-r52-4450.mjs', 'W5-support-doc-semantics-4460.mjs',
  'W5-register-cron-copy-4480.mjs', 'W5-register-ao-partial-4500.mjs', 'W5-register-runnow-input-4520.mjs', 'W5-validate-checkpoint-4530.mjs'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const script of scripts) { const checked = spawnSync(process.execPath, ['--check', script], { cwd, encoding: 'utf8' }); assert.equal(checked.status, 0, checked.stderr); }
const tests = ['W5-cron-migration-refusal-4420.spec.ts', 'W5-cron-migration-unlink-4440.spec.ts', 'W5-cron-migration-copy-4470.spec.ts',
  'W5-ao-native-partial-4490.spec.ts', 'W5-cron-runnow-input-4510.spec.ts'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const file of [...scripts, ...tests]) assert.ok(!read(join(cwd, file)).split('\n').some(l => /[\t ]+$/.test(l)), file);
const diff = spawnSync('git', ['diff', '--check', '--', ...scripts, ...tests], { cwd, encoding: 'utf8' }); assert.equal(diff.status, 0, diff.stdout + diff.stderr);
mkdirSync(root);
const receipt = { run_id: 'W5-4530-checkpoint-a', author: 'W5', cwd, started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, 'tests/nonfrontend-conformance/W5-validate-checkpoint-4530.mjs'], exit_code: 0, artifact: join(root, 'receipt.json'),
  w5_runs_after: 708, clauses: 531, detailed_parents: 177, queue_rows: 208, selected_w5_green_names: 383, bounded_w6_repaired_groups: 69,
  new_behavior_receipts_verified: 6, syntax_scripts: scripts.length, source_document_rows: support.length, preserved_w4_records: 32,
  limitations: 'Focused structural/source consistency only,no behavior rerun or current whole shared closure acceptance. CR17 open,CR16 bounded accepted;AO23/TASK01 pending W4 andPL04 open. Other local source/behavior and owner/environment requirements remain. No production/provider/channel/cross-chat action.',
  whole_clause_pass: false, goal_modified: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
let patch = '*** Begin Patch\n';
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
const runPath = join(base, 'runs.jsonl'), last = read(runPath).trimEnd().split('\n').at(-1); replace(runPath, last, last + '\n' + JSON.stringify(receipt));
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4530:focused validation708 unique runs/531 subrequirements/177 detailed parents/208 queue. Six new behavior receipts,seven scripts,five document rows and32 original W4 preservation records checked without behavior rerun.383 selected names/69 W6 groups/provider10;CR17 open,CR16 independently bounded accepted. Goal ACTIVE,no local-exhaustion/completion claim.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify(receipt));
