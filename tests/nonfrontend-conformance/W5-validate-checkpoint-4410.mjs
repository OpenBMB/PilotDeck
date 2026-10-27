import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'r4410-checkpoint-a'), read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.ok(!existsSync(root));
const started = new Date().toISOString(), runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl'));
assert.equal(runs.length, 700); assert.equal(new Set(runs.map(r => r.run_id)).size, 700);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531);
const index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl')); assert.equal(index.length, 177);
const fields = ['automation_core_3770', 'workflow_core_3860', 'workflow_boundaries_3890', 'automation_boundaries_3900', 'goal_reconciliation_3980',
  'plan_todo_reconciliation_4110', 'task_reconciliation_4200', 'sop_reconciliation_4280', 'plugins_reconciliation_4300', 'skills_reconciliation_4320', 'support_reconciliation_4330'];
assert.equal(index.filter(r => fields.some(f => r[f])).length, 177);
assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 202);
for (const [file, parents] of [['sop-disposition-4280.jsonl', 20], ['plugins-disposition-4300.jsonl', 20], ['skills-disposition-4320.jsonl', 20]]) {
  const report = rows(join(base, 'reviews', file)); assert.equal(report.length, parents); assert.equal(report.flatMap(r => r.exact_requirements).length, 60);
  for (const r of report) { assert.equal(r.whole_clause_pass, false); assert.deepEqual(r.exact_requirements.map(v => v.requirement), index.find(p => p.parent_id === r.parent_id).subrequirements.map(v => v.requirement)); }
}
const support = JSON.parse(read(join(base, 'reviews/support-disposition-4330.json'))); assert.equal(support.exact_requirements.length, 3);
assert.equal(support.accounting_recomputed, false); assert.equal(support.whole_clause_pass, false);
const newRuns = runs.slice(690); assert.equal(newRuns.length, 10);
for (const r of newRuns) {
  const receipt = JSON.parse(read(r.receipt)); assert.equal(receipt.run_id, r.run_id); assert.deepEqual(receipt.counts, r.counts); assert.equal(receipt.signal, null);
  assert.ok(existsSync(receipt.artifact)); assert.deepEqual(receipt.drift, []);
  if (r.focused_types) assert.equal(r.focused_types.diagnostics, 0);
  for (const p of receipt.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
}
const defects = rows(join(base, 'defects.jsonl')); assert.equal(defects.find(r => r.id === 'W5-PL-04').status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
assert.equal(defects.find(r => r.id === 'W5-W6-DESKTOP-01').status, 'ACCEPTED_EXACT_FROZEN_BOUNDED');
assert.equal(newRuns.find(r => r.run_id.includes('plugin-refresh-admission-4290')).exit_code, 1);
assert.equal(newRuns.find(r => r.run_id.endsWith('partial-write-4370-a')).classification, 'FIXTURE_NAMED_BUILTIN_EXPORT_NOT_SYNCED');
const dispatched = rows(join(base, 'reviews/dispatched-consumers-4400.jsonl')); assert.equal(dispatched.length, 3);
assert.equal(dispatched.reduce((n, r) => n + r.repaired_group_increment, 0), 3);
for (const r of dispatched) {
  assert.equal(r.whole_clause_pass, false);
  for (const a of r.anchors) assert.equal(read(join(cwd, a.path)).split('\n')[a.line - 1], read(join(cwd, a.path)).split('\n').find(line => line.includes(a.text)));
  for (const p of r.retained_red_inputs) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
}
const scripts = ['W5-reconcile-sop-4280.mjs', 'W5-reconcile-plugins-4300.mjs', 'W5-reconcile-skills-4320.mjs', 'W5-reconcile-support-4330.mjs',
  'W5-review-desktop-4350.mjs', 'W5-register-desktop-4360.mjs', 'W5-register-report-partial-4380.mjs', 'W5-review-dispatched-4390.mjs',
  'W5-register-dispatched-4400.mjs', 'W5-validate-checkpoint-4410.mjs'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const file of scripts) { const r = spawnSync(process.execPath, ['--check', file], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }
const tests = ['W5-sop-reply-journal-4270.spec.ts', 'W5-plugin-refresh-admission-4290.spec.ts', 'W5-skill-create-refusal-4310.spec.ts',
  'W5-ao-report-partial-write-4370.spec.ts'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const file of [...scripts, ...tests]) assert.ok(!read(join(cwd, file)).split('\n').some(l => /[\t ]+$/.test(l)), file);
const check = spawnSync('git', ['diff', '--check', '--', ...scripts, ...tests], { cwd, encoding: 'utf8' }); assert.equal(check.status, 0, check.stdout + check.stderr);
mkdirSync(root);
const receipt = { run_id: 'W5-4410-checkpoint-a', author: 'W5', cwd, started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, 'tests/nonfrontend-conformance/W5-validate-checkpoint-4410.mjs'], exit_code: 0, artifact: join(root, 'receipt.json'),
  w5_runs_after: 701, clauses: 531, parents: 177, detailed_parents: 177, unclassified_parents: 0, queue_rows: 202,
  selected_w5_green_names: 376, bounded_w6_repaired_groups: 69, new_behavior_runs_verified: 10, syntax_scripts: scripts.length,
  limitations: 'Focused structural validation only,no behavior rerun/no accounting recomputation/no current whole shared dependency closure. PL04 remains open;W1 producer acceptance reserved W7;external independent missing evidence retained.',
  whole_clause_pass: false, goal_modified: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
let patch = '*** Begin Patch\n';
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
const runPath = join(base, 'runs.jsonl'), last = read(runPath).trimEnd().split('\n').at(-1); replace(runPath, last, last + '\n' + JSON.stringify(receipt));
const update = 'Checkpoint4410:focused validation701 unique runs/531 clauses/177 detailed parents/202 queue;10 new behavior receipts and10 scripts checked,no rerun. PL04 red and4370-a fixture failure retained,Desktop bounded accepted;813/818/825 exact reviews registered.376 W5 names/69 W6 groups/provider10/original67/1096 unchanged;W1 producer W7/external gaps retained,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify(receipt));
