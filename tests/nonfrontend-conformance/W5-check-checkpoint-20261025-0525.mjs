import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 993); assert.equal(queue.length, 471); assert.equal(clauses.length, 531); assert.equal(rows('defects.jsonl').length, 73);
const closure = json(join(base, 'reviews/w6-dispatched-queue-closure-20261025-0520.json'));
assert.deepEqual(closure.residual_from_that_snapshot, []); assert.equal(closure.repeated_stage_prefixes_new_coverage, 0);
let reviewedRuns = 0, originalPreservationEntries = 0;
for (const key of closure.specified_batch_receipted) {
  const report = json(join(base, 'reviews/w6-' + key + '-independent-20261025.json'));
  assert.equal(report.whole_clause_pass, false); assert.equal(report.parent_acceptance, 0);
  for (const run of report.executions) {
    const found = runs.filter(row => row.run_id === run.run_id); assert.equal(found.length, 1);
    assert.equal(found[0].review_report, 'reviews/w6-' + key + '-independent-20261025.md');
    const receipt = json(run.receipt); assert.deepEqual(receipt.drift, []); assert.deepEqual(receipt.author_changed, []);
    assert.deepEqual(found[0].counts, receipt.counts);
    for (const item of receipt.preserved) {
      const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); originalPreservationEntries++;
    }
    reviewedRuns++;
  }
}
assert.equal(reviewedRuns, 16);
for (const [name, sources] of [['retired-runtime-shared-error', 1429], ['ao-process-queue', 213]]) {
  const report = json(join(base, 'reviews/' + name + '-20261025.json'));
  const final = report.executions.at(-1), receipt = json(final.receipt), candidate = json(receipt.candidate);
  assert.equal(final.focused_types.diagnostics, 0); assert.equal(final.focused_types.sources, sources);
  for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(receipt.cwd, file))), file);
  for (const run of report.executions) assert.equal(runs.filter(row => row.run_id === run.run_id).length, 1);
}
const stale = json(join(base, 'reviews/ao-stale-finalize-token-20261025.json'));
assert.equal(runs.filter(row => row.run_id === stale.run.run_id).length, 1); assert.equal(stale.types.diagnostics, 0);
for (const field of ['ao_process_queue_20261025', 'ao_stale_finalize_token_20261025']) {
  const linked = clauses.filter(row => row[field]); assert.equal(linked.length, 4);
  for (const row of linked) assert.equal(row[field].original_remaining_preserved, row.remaining);
}
const env = { ...process.env }; delete env.NODE_OPTIONS;
const scripts = ['W5-review-selected-closure-20261025.mjs', 'W5-register-selected-closure-20261025.mjs',
  'W5-register-queue-tail-20261025.mjs', 'W5-register-retired-shared-error-20261025.mjs',
  'W5-register-ao-process-queue-20261025.mjs', 'W5-check-checkpoint-20261025-0525.mjs'];
for (const script of scripts) {
  const result = spawnSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + script], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'], { env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const result = { runs: 993, coordination: 471, defects: 73, clauses: 531, dispatched_reports: 10, independent_run_receipts: reviewedRuns,
  author_preservation_entries: originalPreservationEntries, latest_author_tests_types: ['shared-error1/1 strict0/1429', 'ao-process-queue1/1 strict0/213'],
  fixture_review_errors_preserved: 2, syntax_checks: scripts.length, ao31_ao32_preservation: 'passed',
  specified_snapshot_queue_remaining: 0, broader_historical_queue_exhaustion_proven: false,
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
for (const [name, value] of [
  ['reviews/selected-closure-checkpoint-20261025.json', JSON.stringify(result, null, 2)],
  ['reviews/selected-closure-checkpoint-20261025.md', '# W5 Focused Checkpoint\n\n993 runs/471 coordination/73 raw defects/531 clauses. Ten dispatched W6 reports link16 exact independent run receipts,including preserved historical reds and two excluded W5 mode-env failures. Author source/log/receipt size+mtime preservation verified;shared stage prefixes not recounted. Specified0510 residual queue0;broader historical queue exhaustion not asserted.\n\nLatest W5 shared-error and AO process-queue final candidates current-equal with strict0;AO token/process clause links preserve original remaining. Six script syntax checks and AO31/AO32 preservation pass. No behavior suite repeated by this checkpoint. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;parent_acceptance0.\n'],
]) {
  const file = join(base, name); assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' });
console.log(JSON.stringify(result));
