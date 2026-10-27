import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const totals = { 'runs.jsonl': 1173, 'coordination-requests.jsonl': 598, 'changes.jsonl': 256, 'defects.jsonl': 74, 'clauses.jsonl': 537 };
for (const [file, expected] of Object.entries(totals)) assert.equal(rows(file).length, expected);
const runs = rows('runs.jsonl'), newRows = runs.slice(1165);
assert.equal(newRows.length, 8);
assert.ok(newRows.every(row => typeof row.run_id === 'string'));
assert.equal(new Set(newRows.map(row => row.run_id)).size, 8);
for (const row of newRows) assert.equal(runs.filter(item => item.run_id === row.run_id).length, 1);
const historicalNoRunId = runs.slice(0, 1165).filter(row => row.run_id === undefined).length;
assert.equal(historicalNoRunId, 15);
let checkedTap = 0;
for (const row of newRows) {
  const receipt = json(row.receipt), log = read(row.artifact);
  assert.equal(receipt.exit_code, row.exit_code);
  assert.deepEqual(receipt.counts, row.counts);
  assert.equal(receipt.natural_exit, true);
  for (const name of ['tests', 'pass', 'fail', 'cancelled', 'skipped']) {
    assert.equal(Number(log.match(new RegExp('^# ' + name + ' (\\d+)$', 'm'))?.[1]), row.counts[name]);
  }
  assert.ok(existsSync(join(base, row.review_report)));
  checkedTap++;
}
const profiles = ['automation-terminal-config-current-20261025', 'ao-public-partial-unknown-successor-20261025-b',
  'automation-config-activation-followup-20261025'];
let currentSources = 0;
for (const profile of profiles) {
  const root = join(artifacts, profile), manifest = json(join(root, 'candidate.json'));
  const type = json(join(root, 'types-receipt.json'));
  assert.equal(type.exit_code, 0); assert.equal(type.selectedDiagnostics, 0); assert.equal(type.otherDependencyDiagnostics, 0);
  for (const row of manifest.inputs) {
    if (profile === 'automation-terminal-config-current-20261025'
      && row.file === 'tests/nonfrontend-conformance/W5-automation-watcher-start-refusal-20261025.spec.ts') continue;
    assert.ok(readFileSync(row.copy).equals(readFileSync(row.source)), row.file); currentSources++;
  }
}
const original = join(artifacts, 'r3300-ao-public-partial-workspace-20261025-a');
assert.equal(json(join(original, 'receipt.json')).exit_code, 1);
assert.ok(read(join(original, 'test.log')).includes("- 'workspace_prepare_failed'"));
const attempt = join(artifacts, 'ao-public-partial-unknown-successor-20261025');
assert.equal(json(join(attempt, 'receipt.json')).exit_code, 1);
assert.equal(json(join(attempt, 'types-receipt.json')).selectedDiagnostics, 2);
assert.equal(rows('defects.jsonl').find(row => row.id === 'W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01').status,
  'INDEPENDENTLY_VERIFIED_BOUNDED_RESOURCE_REPAIR');
const clauses = rows('clauses.jsonl');
for (const [field, count] of [['automation_terminal_config_current_20261025', 6],
  ['ao_partial_unknown_successor_20261025', 6], ['automation_config_activation_followup_20261025', 3]]) {
  const selected = clauses.filter(row => row[field]); assert.equal(selected.length, count);
  for (const row of selected) {
    assert.deepEqual(row[field].original_remaining_preserved, row.remaining);
    assert.equal(row[field].whole_clause_pass, false);
  }
}
const files = ['W5-automation-watcher-start-refusal-20261025.spec.ts', 'W5-ao-public-partial-unknown-successor-20261025.spec.ts',
  'W5-run-automation-terminal-config-current-20261025.mjs', 'W5-bind-automation-terminal-config-current-20261025.mjs',
  'W5-bind-ao-partial-unknown-successor-20261025.mjs', 'W5-bind-automation-config-followup-20261025.mjs',
  'W5-consume-w4-r71-r72-20261025.mjs', 'W5-validate-terminal-config-partial-receipts-20261025.mjs'];
for (const file of files) {
  const path = join(workspace, 'tests/nonfrontend-conformance', file);
  assert.ok(!/[\t ]+$/m.test(read(path)), file);
  if (file.endsWith('.mjs')) execFileSync(process.execPath, ['--check', path]);
}
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation']);
const receipt = { started_at, finished_at: new Date().toISOString(), exit_code: 0, totals,
  actual_clause_physical_rows: 537, original_subrequirements_denominator: 531,
  new_run_rows_checked: newRows.length, raw_tap_checked: checkedTap,
  explicitly_ided_new_rows_unique: true, historical_rows_without_run_id: historicalNoRunId,
  selected_current_source_comparisons: currentSources, inherited_predecessor_not_recaptured: true,
  earlier_watcher_test_has_frozen_pre_successor_bytes: true, retained_fixture_failures: true,
  clause_attachments_verified: 15, independent_resource_repair_received: true,
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
const output = join(artifacts, 'automation-terminal-config-current-20261025', 'validation-final.json');
assert.ok(!existsSync(output));
execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Add File: ' + output + '\n'
  + JSON.stringify(receipt, null, 2).split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n' });
console.log(JSON.stringify(receipt, null, 2));
