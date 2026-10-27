import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2240-known-defect-repair-a';
const read = path => readFileSync(path, 'utf8');
const jsonl = path => read(path).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const report = jsonl(join(base, 'reviews/known-defect-repair-2240.jsonl'))[0];
const previous = JSON.parse(read('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-validation-ed/receipt.json'));
assert.equal(previous.exit_code, 0); assert.equal(previous.result.total_selected_green_names, 241);
assert.equal(previous.result.independent_w6_groups, 31); assert.equal(previous.result.valid_new_batch_first_red_assertions, 41);
const runs = jsonl(join(base, 'runs.jsonl')), defects = jsonl(join(base, 'defects.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
assert.equal(read(report.type_diagnostics), ''); assert.equal(report.selected.length, 8); assert.equal(report.selected_repair_names, 11);
for (const { file, copy } of report.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(copy)), file);
let tests = 0;
for (const group of report.groups) for (const receipt of group.receipts) {
  const run = runs.find(row => row.run_id === receipt.run_id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.passing, receipt.passing); tests += run.passing.length;
  for (const file of [...group.files, receipt.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))), file);
}
for (const item of report.historical) for (const { original, copy, mtime } of item.preserved) {
  assert.ok(readFileSync(original).equals(readFileSync(copy)), original); assert.equal(statSync(original).mtimeMs, mtime);
}
for (const item of report.selected) {
  const defect = defects.find(row => row.id === item.id); assert.equal(defect.status, 'FIXED_PENDING_REVIEW');
  assert.deepEqual(defect.repair_evidence_2240, item);
  for (const name of item.assertions) assert.ok(item.receipts.some(run => run.passing.some(line => line.endsWith(name))));
  for (const id of defect.evidence.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.ok(row.known_defect_repair_2240.evidence.some(value => value.id === item.id));
    assert.equal(row.known_defect_repair_2240.original_remaining_preserved, row.remaining);
  }
}
assert.equal(tests, 24);
const regression = runs.find(row => row.run_id === 'W5-0503-workflow-dispose-regression-a');
assert.equal(regression.exit_code, 0); assert.equal(regression.passing.length, 12); assert.deepEqual(regression.drift, []);
for (const file of ['src/workflow/runtime/WorkflowRun.ts', 'tests/workflow/workflow-run.spec.ts']) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(regression.cwd, file))));
const open = defects.filter(row => row.status === 'OPEN_CONFIRMED').map(row => row.id); assert.deepEqual(open, ['W5-PT-01']);
const coordination = jsonl(join(base, 'coordination-requests.jsonl'));
assert.ok(coordination.some(row => row.request_id === report.pt01.request));
assert.ok(coordination.some(row => row.request_id === 'W5-2240-W4-KNOWN-DEFECT-REPAIR'));
const files = execFileSync('rg', ['--files', 'docs/plan/nonfrontend-conformance/W5/remediation', 'tests/nonfrontend-conformance'], { encoding: 'utf8' })
  .trim().split('\n').filter(file => file.startsWith('docs/') || /\/W5[^/]*$/.test(file));
for (const file of files) assert.equal(read(join(cwd, file)).split('\n').filter(line => /[\t ]+$/.test(line)).length, 0, file);
const receipt = { run_id: 'W5-2240-known-defect-repair-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  original_counterexample_and_control_tests: tests, workflow_regression_tests: 12, selected_repaired_first_red_names: 11,
  prior_unique_selected_green_names: 241, unique_selected_green_names: 252, historical_first_red_assertions: 41,
  repaired_pending_independent_review: report.selected.map(row => row.id), open_findings: open,
  focused_dependency_diagnostics: 0, whitespace_files: files.length,
  original_reds_preserved: true, independent_w6_groups: 31, whole_clause_pass: false,
  historical_ed_checkpoint_retained: true, current_whole_dependency_closure_accepted: false, goal_complete: false };
const output = join(root, 'validation-receipt.json'); assert.ok(!existsSync(output));
writeFileSync(output, JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
