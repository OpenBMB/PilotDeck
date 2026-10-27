import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl')), queue = rows(join(base, 'coordination-requests.jsonl'));
assert.equal(runs.length, 677); assert.equal(new Set(runs.map(r => r.run_id)).size, 677);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531); assert.equal(queue.length, 185);
assert.ok(clauses.every(r => r.whole_clause_pass !== true));
const index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl')); assert.equal(index.length, 177);
const detailed = index.filter(r => r.automation_core_3770 || r.workflow_core_3860 || r.workflow_boundaries_3890 || r.automation_boundaries_3900 || r.goal_reconciliation_3980 || r.plan_todo_reconciliation_4110);
assert.equal(detailed.length, 95);
const plan = rows(join(base, 'reviews/plan-todo-disposition-4110.jsonl')); assert.equal(plan.length, 19); assert.equal(plan.reduce((n, r) => n + r.exact_requirements.length, 0), 57);
for (const row of plan) for (const a of row.source_anchors) assert.ok(read(join(cwd, a.path)).split('\n')[a.line - 1].includes(a.text));
const repair = JSON.parse(read(join(base, 'reviews/cron-input-repair-4062.json')));
assert.equal(repair.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
const old = read(repair.original_source), current = read(join(cwd, 'src/cron/runtime/CronRuntime.ts'));
const before = '    return this.trackControl(() => this.updateTaskInternal(input));';
const after = `    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = structuredClone(input);
      return this.trackControl(() => this.updateTaskInternal(command));
    } catch (error) {
      return Promise.reject(error);
    }`;
assert.equal(current, old.replace(before, after));
let preserved = 0;
for (const p of repair.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); preserved++; }
const reviews = rows(join(base, 'reviews/frozen-shutdown-document-4090.jsonl'));
for (const row of reviews) {
  for (const p of row.run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); preserved++; }
  for (const a of row.tap_anchors) assert.equal(read(row.run.artifact).split('\n')[a.line - 1], a.text);
  for (const a of row.source_anchors) assert.ok(read(join(cwd, a.path)).split('\n')[a.line - 1].includes(a.text));
}
assert.equal(preserved, 28);
const fresh = runs.slice(-9); assert.equal(fresh.length, 9); assert.equal(fresh[0].run_id, 'W5-3300-ao-plan-persistence-4040-a');
for (const run of fresh) {
  assert.ok(existsSync(run.artifact)); assert.ok(existsSync(run.candidate)); assert.deepEqual(run.drift, []);
  const receipt = JSON.parse(read(run.receipt)); assert.equal(receipt.exit_code, run.exit_code); assert.deepEqual(receipt.counts, run.counts);
}
assert.equal(fresh.filter(r => r.exit_code !== 0).length, 1);
assert.equal(fresh.find(r => r.exit_code !== 0).run_id, 'W5-3300-desktop-debugger-refusal-4080-a');
const scripts = ['W5-register-ao-plan-4050.mjs', 'W5-register-cron-repair-4062.mjs', 'W5-review-frozen-4070.mjs', 'W5-register-frozen-4090.mjs', 'W5-reconcile-plan-todo-4110.mjs', 'W5-validate-checkpoint-4120.mjs'];
for (const name of scripts) execFileSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', name)]);
execFileSync('git', ['diff', '--check', '--', 'src/cron/runtime/CronRuntime.ts', 'tests/nonfrontend-conformance/W5-*', 'docs/plan/nonfrontend-conformance/W5'], { cwd });
const result = { id: 'W5-4120-CHECKPOINT-VALIDATION', checked_at: new Date().toISOString(), w5_runs: 677, clauses: 531, parents: 177,
  detailed_parents: 95, remaining_parent_reconciliation: 82, queue_rows: 185, selected_w5_green_names: 359, bounded_w6_repaired_groups: 64,
  preservation_entries: preserved, new_runs: fresh.map(r => ({ id: r.run_id, counts: r.counts })), syntax_scripts: scripts.length,
  source_delta: 'CronRuntime exactly4010-c plus authorized updateTask snapshot replacement', production_edits: ['src/cron/runtime/CronRuntime.ts'],
  new_red: 'W5-W6-DESKTOP-01', original_reds_preserved: true, behavior_reruns_for_validation: 0,
  provider_sends: 10, original_global_findings: 67, original_global_parents: 1096, available_bytes: disk.bavail * disk.bsize,
  goal: 'ACTIVE', whole_clause_pass: false };
let patch = '*** Begin Patch\n'; const file = join(base, 'reviews/checkpoint-validation-4120.json'); assert.ok(!existsSync(file));
patch += '*** Add File: ' + file + '\n' + JSON.stringify(result, null, 2).split('\n').map(l => '+' + l).join('\n') + '\n';
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), heading = read(path).split('\n')[0];
  const text = 'Checkpoint4120:focused validation passes677 unique runs/531 clauses/177 parents/185 queue,95 detailed/82 remaining.28 original CR16/W6 preservation records intact;exact Cron delta only authorized updateTask snapshot. Nine new runs retained,one desktop cleanup red;final focused types all0,fixture typing attempts retained. Six scripts syntax/scoped diff check pass;no validation behavior rerun.359 W5 names/64 W6 groups/provider10/original67/1096;goal ACTIVE.';
  patch += '*** Update File: ' + path + '\n@@\n-' + heading + '\n+' + heading + '\n+\n+' + text + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(result));
