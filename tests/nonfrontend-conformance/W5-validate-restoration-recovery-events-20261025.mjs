import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const totals = { 'runs.jsonl': 1176, 'coordination-requests.jsonl': 601, 'changes.jsonl': 258, 'defects.jsonl': 74, 'clauses.jsonl': 537 };
for (const [file, count] of Object.entries(totals)) assert.equal(rows(file).length, count);
const runs = rows('runs.jsonl'), latest = runs.slice(1173);
assert.equal(latest.length, 3);
const profiles = ['automation-config-restoration-queue-20261025', 'cron-recovery-write-refusal-current-20261025', 'ao-runtime-event-drain-current-20261025'];
let currentSources = 0, passed = 0;
for (const [index, profile] of profiles.entries()) {
  const root = join(artifacts, profile), run = json(join(root, 'receipt.json')), types = json(join(root, 'types-receipt.json'));
  const manifest = json(join(root, 'candidate.json')), registered = latest[index], log = read(run.artifact);
  assert.equal(registered.run_id, run.run_id); assert.equal(runs.filter(row => row.run_id === run.run_id).length, 1);
  assert.deepEqual(registered.counts, run.counts);
  assert.equal(run.exit_code, 0); assert.equal(run.natural_exit, true); assert.equal(run.force_exit, false);
  assert.deepEqual(run.drift, []); assert.equal(types.exit_code, 0);
  assert.equal(types.selectedDiagnostics, 0); assert.equal(types.otherDependencyDiagnostics, 0);
  assert.ok(existsSync(join(base, registered.review_report)));
  for (const name of ['tests', 'pass', 'fail', 'cancelled', 'skipped']) {
    assert.equal(Number(log.match(new RegExp('^# ' + name + ' (\\d+)$', 'm'))?.[1]), run.counts[name]);
  }
  for (const row of manifest.inputs) {
    assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file); currentSources++;
  }
  passed += run.counts.pass;
}
assert.equal(passed, 5); assert.equal(currentSources, 2544);
const clauses = rows('clauses.jsonl'); let attachments = 0;
for (const [field, count] of [['automation_config_restoration_queue_20261025', 3],
  ['cron_recovery_write_refusal_current_20261025', 4], ['ao_runtime_event_drain_current_20261025', 4]]) {
  const selected = clauses.filter(row => row[field]); assert.equal(selected.length, count);
  for (const row of selected) {
    assert.deepEqual(row[field].original_remaining_preserved, row.remaining);
    assert.equal(row[field].whole_clause_pass, false); attachments++;
  }
}
const priorN = join(artifacts, 'r0503-query-boundary-n'), priorCe = join(artifacts, 'r0503-local-ce');
for (const [root, name, count] of [[priorN, 'W5 0735 Always-On public stop waits', 9],
  [priorCe, 'W5 0805 Always-On stop drains', 4]]) {
  const run = json(join(root, 'receipt.json')); assert.equal(run.exit_code, 0);
  assert.ok(run.passing.some(line => line.includes(name)));
  assert.ok(read(run.artifact).includes('# pass ' + count));
}
const eventReview = json(join(base, 'reviews/ao-runtime-event-drain-current-20261025.json'));
assert.equal(eventReview.first_timing_coverage, false); assert.equal(eventReview.prior_timing_scopes.length, 2);
const files = ['W5-automation-watcher-restore-refusal-20261025.spec.ts',
  'W5-cron-recovery-write-refusal-current-20261025.spec.ts', 'W5-ao-runtime-event-drain-current-20261025.spec.ts',
  'W5-run-automation-terminal-config-current-20261025.mjs', 'W5-bind-restoration-cron-recovery-20261025.mjs',
  'W5-bind-ao-runtime-event-drain-20261025.mjs', 'W5-validate-restoration-recovery-events-20261025.mjs'];
for (const file of files) {
  const path = join(workspace, 'tests/nonfrontend-conformance', file);
  assert.ok(!/[\t ]+$/m.test(read(path)), file);
  if (file.endsWith('.mjs')) execFileSync(process.execPath, ['--check', path]);
}
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation']);
const receipt = { started_at, finished_at: new Date().toISOString(), exit_code: 0, totals,
  new_run_rows: 3, raw_tap_passed: passed, focused_types_passed: 3, selected_current_source_comparisons: currentSources,
  clause_attachments_preserve_remaining: attachments, original_subrequirement_denominator: 531,
  historical_ao_timing_coverage_reused_without_rerun: true, new_ao_first_timing_coverage: false,
  production_edits: [], goal_status: 'active', whole_clause_pass: false, parent_acceptance: 0 };
const output = join(artifacts, 'automation-config-restoration-queue-20261025', 'validation-final.json');
assert.ok(!existsSync(output));
execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Add File: ' + output + '\n'
  + JSON.stringify(receipt, null, 2).split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n' });
console.log(JSON.stringify(receipt, null, 2));
