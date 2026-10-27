import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl')), queue = rows(join(base, 'coordination-requests.jsonl'));
assert.equal(runs.length, 668); assert.equal(new Set(runs.map(r => r.run_id)).size, 668);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531);
assert.equal(queue.length, 181); assert.ok(clauses.every(r => r.whole_clause_pass !== true));
const index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl')); assert.equal(index.length, 177);
const detailed = index.filter(r => r.automation_core_3770 || r.workflow_core_3860 || r.workflow_boundaries_3890 || r.automation_boundaries_3900 || r.goal_reconciliation_3980);
assert.equal(detailed.length, 76); assert.equal(index.filter(r => r.goal_reconciliation_3980).length, 19);
const goalRows = rows(join(base, 'reviews/goal-disposition-3980.jsonl')); assert.equal(goalRows.length, 19);
assert.equal(goalRows.reduce((n, r) => n + r.exact_requirements.length, 0), 57);
for (const row of goalRows) for (const anchor of row.source_anchors) assert.ok(read(join(cwd, anchor.path)).split('\n')[anchor.line - 1].includes(anchor.text));
let preserved = 0;
for (const review of rows(join(base, 'reviews/frozen-lifetimes-4000.jsonl'))) {
  for (const p of review.run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); preserved++; }
  const manifest = JSON.parse(read(review.run.candidate));
  for (const file of manifest.files) { assert.ok(readFileSync(join(review.run.source, file)).equals(readFileSync(join(review.run.cwd, file)))); assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(review.run.cwd, file)))); }
  for (const a of review.tap_anchors) assert.equal(read(review.run.artifact).split('\n')[a.line - 1], a.text);
}
assert.equal(preserved, 14);
const last = runs.slice(-6); assert.equal(last[0].run_id, 'W5-3300-goal-native-refusal-3970-a');
for (const run of last) { assert.ok(existsSync(run.artifact)); assert.ok(existsSync(run.candidate)); assert.deepEqual(run.drift, []); }
const red = runs.at(-1); assert.equal(red.run_id, 'W5-3300-cron-update-input-4010-c'); assert.equal(red.counts.fail, 1);
assert.equal(red.focused_types.diagnostics, 0);
assert.equal(read(join(cwd, 'tests/nonfrontend-conformance/W5-cron-update-input-4010.spec.ts')), read(join(red.cwd, 'tests/nonfrontend-conformance/W5-cron-update-input-4010.spec.ts')));
const scripts = ['W5-reconcile-goal-3980.mjs', 'W5-review-frozen-3990.mjs', 'W5-register-frozen-4000.mjs', 'W5-register-cron-input-4020.mjs', 'W5-validate-checkpoint-4030.mjs'];
for (const name of scripts) execFileSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', name)]);
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
// The source has two message assignments; bind this finding to the updater's second occurrence.
const evidencePath = join(base, 'reviews/cron-update-input-4020.json'), evidence = JSON.parse(read(evidencePath));
const oldAnchor = evidence.source_anchors.find(a => a.path === 'src/cron/runtime/CronRuntime.ts' && a.text === 'message: input.message,');
assert.equal(oldAnchor.line, 309); oldAnchor.line = 412;
assert.ok(read(join(cwd, oldAnchor.path)).split('\n')[411].includes(oldAnchor.text));
replace(evidencePath, read(evidencePath).trimEnd(), JSON.stringify(evidence, null, 2));
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!row.cron_input_boundary_4020) continue;
  row.cron_input_boundary_4020 = evidence; replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
const defectPath = join(base, 'defects.jsonl');
for (const before of read(defectPath).trimEnd().split('\n')) { const row = JSON.parse(before); if (row.id !== 'W5-CR-16') continue; row.evidence = evidence; replace(defectPath, before, JSON.stringify(row)); }
const selected = [...scripts.map(n => 'tests/nonfrontend-conformance/' + n),
  'tests/nonfrontend-conformance/W5-goal-native-refusal-3970.spec.ts', 'tests/nonfrontend-conformance/W5-cron-update-input-4010.spec.ts',
  ...['goal-disposition-3980.md', 'frozen-lifetimes-4000.md', 'cron-update-input-4020.md'].map(n => 'docs/plan/nonfrontend-conformance/W5/remediation/reviews/' + n)];
for (const path of selected) for (const line of read(join(cwd, path)).split('\n')) assert.equal(/[\t ]+$/.test(line), false, path);
const result = { id: 'W5-4030-CHECKPOINT-VALIDATION', checked_at: new Date().toISOString(), w5_runs: 668, clauses: 531, parents: 177,
  detailed_parents: 76, remaining_parent_reconciliation: 101, queue_rows: 181, frozen_preservation_entries: preserved,
  native_goal_strict_diagnostics: 0, cron_input_strict_diagnostics: 0, new_red: red.run_id,
  syntax_scripts: scripts.length, anchor_correction: 'Updater message assignment412 replaces create assignment309;no evidence behavior changed',
  behavior_reruns: 0, production_edits: [], available_bytes: disk.bavail * disk.bsize, goal: 'ACTIVE', whole_clause_pass: false };
const output = join(base, 'reviews/checkpoint-validation-4030.json'); assert.ok(!existsSync(output));
patch += '*** Add File: ' + output + '\n' + JSON.stringify(result, null, 2).split('\n').map(l => '+' + l).join('\n') + '\n';
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(result));
