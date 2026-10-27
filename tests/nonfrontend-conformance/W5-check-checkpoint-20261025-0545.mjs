import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const rows = name => readFileSync(join(base, name), 'utf8').trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl');
assert.equal(runs.length, 965); assert.equal(queue.length, 453);
assert.equal(rows('defects.jsonl').length, 73); assert.equal(rows('clauses.jsonl').length, 531);
const id = 'W5-W6-EXTENSION-ROLLBACK-SHUTDOWN-INDEPENDENT-20261025';
const found = runs.filter(run => run.run_id === id); assert.equal(found.length, 1);
assert.equal(queue.filter(item => item.request_id === id).length, 1);
const run = found[0], candidate = json(run.candidate);
assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(candidate.files.length, 903); assert.equal(run.controlComparison.common, 902);
assert.deepEqual(run.controlComparison.changed, []); assert.equal(run.controls_rerun, false);
for (const file of candidate.files) {
  const captured = readFileSync(join(run.cwd, file));
  assert.ok(captured.equals(readFileSync(join(candidate.author, file))), file);
  assert.ok(captured.equals(readFileSync(join(root, file))), file);
}
for (const item of run.preserved) {
  const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms);
}
const review = json(join(base, run.review_report.replace('.md', '.json')));
assert.equal(review.initial_is_product_red, false); assert.equal(review.whole_clause_pass, false);
const handoff = json(join(base, 'reviews/cron-gateway-cas-trace-selector-handoff-20261025.json'));
assert.equal(handoff.selectors.length, 2);
for (const item of handoff.selectors) {
  const receipt = json(item.receipt); assert.equal(receipt.run_id, item.run_id); assert.equal(receipt.counts.pass, 1);
  assert.ok(readFileSync(item.raw_log, 'utf8').includes('ok 1 - ' + item.selector));
  assert.equal(item.selector_flag_in_original_command, false);
  assert.ok(readFileSync(join(item.frozen_root, item.test)).equals(readFileSync(join(root, item.test))));
  assert.equal(json(item.focused_types).diagnostics, 0);
}
const correction = json(join(base, 'reviews/telemetry-repeat-evidence-correction-20261025.json'));
assert.equal(correction.duplicates.length, 2);
for (const item of correction.duplicates) {
  assert.equal(item.new_coverage_credit, 0); assert.equal(item.duplicate_input_files_equal, 6);
  for (const runId of [item.latest, item.prior_run_id, item.earliest_run_id]) assert.equal(runs.filter(row => row.run_id === runId).length, 1);
}
const env = { ...process.env }; delete env.NODE_OPTIONS;
for (const name of ['W5-review-extension-rollback-shutdown-20261025.mjs', 'W5-register-rollback-review-handoff-20261025.mjs', 'W5-check-checkpoint-20261025-0545.mjs']) {
  const result = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', name)], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'], { cwd: root, env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
const space = statfsSync(root); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
const result = { runs: 965, coordination: 453, defects: 73, clauses: 531, counts: run.counts,
  frozen_current_author_equal: 903, control_common_equal: 902, controls_rerun: false,
  author_provenance_preserved_entries: run.preserved.length, syntax: 3, exact_original_selectors: 2,
  duplicate_runs_zero_new_coverage: 2, ao31_ao32_preservation: 'passed', whole_clause_pass: false, local_exhaustion_proven: false };
writeFileSync(join(base, 'reviews/local-checkpoint-20261025-0545.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
