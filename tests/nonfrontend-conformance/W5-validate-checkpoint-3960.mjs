import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl')), queue = rows(join(base, 'coordination-requests.jsonl'));
assert.equal(runs.length, 662); assert.equal(new Set(runs.map(r => r.run_id)).size, 662);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531);
assert.ok(clauses.every(r => r.whole_clause_pass !== true)); assert.equal(queue.length, 176);
const index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl')); assert.equal(index.length, 177);
const detailed = index.filter(r => r.automation_core_3770 || r.workflow_core_3860 || r.workflow_boundaries_3890 || r.automation_boundaries_3900);
assert.equal(detailed.length, 57); assert.equal(index.reduce((n, r) => n + r.subrequirements.length, 0), 531);
for (const name of ['workflow-boundaries-3890.jsonl', 'automation-boundaries-3900.jsonl', 'profile-owner-semantics-3950.jsonl', 'support-and-w6-3950.jsonl']) rows(join(base, 'reviews', name));
for (const name of ['authorized-workflow-output-3920.json', 'phase-semantics-options-3950.json', 'automation-transport-correspondence-3900.json']) JSON.parse(read(join(base, 'reviews', name)));
const scripts = ['W5-bind-workflow-boundaries-3890.mjs', 'W5-reconcile-automation-boundaries-3900.mjs', 'W5-register-authorized-workflow-3920.mjs', 'W5-review-frozen-3940.mjs', 'W5-register-support-w6-3950.mjs', 'W5-validate-checkpoint-3960.mjs'];
for (const script of scripts) execFileSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', script)]);
for (const run of runs.slice(-11)) { assert.ok(existsSync(run.artifact)); assert.ok(existsSync(run.candidate)); assert.deepEqual(run.drift, []); }
let preserved = 0;
for (const review of rows(join(base, 'reviews/support-and-w6-3950.jsonl'))) {
  for (const p of review.run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); preserved++; }
  const manifest = JSON.parse(read(review.run.candidate));
  for (const file of manifest.files) assert.ok(readFileSync(join(review.run.source, file)).equals(readFileSync(join(review.run.cwd, file))), file);
}
assert.equal(preserved, 25);
for (const file of ['formal-host', 'replacement-knowledge', 'native-five-staffdeck'].map(n => 'products/pilotdeck-staffdeck-sop/profiles/' + n + '.yaml')) {
  assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(artifacts, 'r3300-support-profiles-3840-a', file))), file);
}
const old = join(artifacts, 'r3300-workflow-output-boundary-3880-red'), path = 'src/workflow/runtime/WorkflowRun.ts';
const current = read(join(cwd, path));
const normalized = current.replace('        const output = structuredClone(result.output);\n', '').replace('stepState.output = output;', 'stepState.output = result.output;')
  .replace('await this.append("step_completed", next, output);', 'await this.append("step_completed", next, result.output);')
  .replace('...(output === undefined ? {} : { output }),', '...(output === undefined ? {} : { output: structuredClone(output) }),');
assert.equal(normalized, read(join(old, path)));
assert.equal(JSON.parse(read(join(old, 'receipt.json'))).counts.fail, 1);
assert.equal(JSON.parse(read(join(artifacts, 'r3300-support-command-3790-a/receipt.json'))).counts.fail, 1);
const paths = ['src/workflow/runtime/WorkflowRun.ts', 'products/_example/plugins/example-compliance/plugin.json', 'products/_example/plugins/example-compliance/hooks/hooks.json',
  ...scripts.map(n => 'tests/nonfrontend-conformance/' + n),
  'tests/nonfrontend-conformance/W5-workflow-output-boundary-3880.spec.ts', 'tests/nonfrontend-conformance/W5-workflow-output-refusal-3910.spec.ts', 'tests/nonfrontend-conformance/W5-support-hook-3930.spec.ts',
  ...['workflow-boundaries-3890.md', 'workflow-boundaries-3890.jsonl', 'automation-boundaries-3900.md', 'automation-boundaries-3900.jsonl', 'authorized-workflow-output-3920.md', 'support-and-w6-3950.md'].map(n => 'docs/plan/nonfrontend-conformance/W5/remediation/reviews/' + n)];
for (const path of paths) for (const line of read(join(cwd, path)).split('\n')) assert.equal(/[\t ]+$/.test(line), false, path);
execFileSync('git', ['diff', '--check', '--', 'src/workflow/runtime/WorkflowRun.ts', 'products/_example/plugins/example-compliance/plugin.json', 'products/_example/plugins/example-compliance/hooks/hooks.json'], { cwd });
const result = { id: 'W5-3960-CHECKPOINT-VALIDATION', checked_at: new Date().toISOString(), w5_runs: 662, unique_clauses: 531, parents: 177, detailed_parents: 57, remaining_parent_reconciliation: 120,
  queue_rows: 176, original_reds_retained: ['3880', '3790'], w6_preservation_entries: preserved, profile_files_equal_3840: 3, syntax_scripts: scripts.length,
  scope: 'Local new batch bookkeeping/source-delta/preserved-evidence verification;no behavior rerun,no full acceptance', available_bytes: disk.bavail * disk.bsize, goal: 'ACTIVE', whole_clause_pass: false };
const file = join(base, 'reviews/checkpoint-validation-3960.json'); assert.ok(!existsSync(file));
const patch = '*** Begin Patch\n*** Add File: ' + file + '\n' + (JSON.stringify(result, null, 2) + '\n').trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8' })); console.log(JSON.stringify(result));
