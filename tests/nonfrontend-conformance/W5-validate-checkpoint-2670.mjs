import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length); assert.equal(clauses.length, 531);
assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
const reviews = [
  jsonl(join(base, 'reviews/w6-dialog626-spreadsheet624-2610.jsonl'))[0],
  jsonl(join(base, 'reviews/w6-spreadsheet-source-2640.jsonl'))[0],
];
let preserved = 0, frozenFiles = 0;
for (const id of ['626-a', '624-b', '632-a', '634-a']) {
  const root = join(artifacts, 'r1710-frozen' + id), run = json(join(root, 'receipt.json'));
  const ledger = runs.find(row => row.run_id === run.run_id); assert.ok(ledger);
  assert.equal(ledger.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const { file } of run.comparisons) { assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file); frozenFiles++; }
  for (const row of run.preserved) {
    assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
    assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++;
  }
}
assert.equal(preserved, 9);
assert.equal(reviews[0].spreadsheet.test_relations.length, 5); assert.equal(reviews[1].relations.length, 5);
const disposition = json(join(base, 'reviews/w6-dialog-cancel-emitter-2530-disposition-2610.json'));
assert.equal(disposition.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR');
assert.equal(jsonl(join(base, 'reviews/w6-dialog-cancel-emitter-2530.jsonl'))[0].status, 'OPEN_CONFIRMED');
const original = json(join(artifacts, 'r1710-frozen626-a/original-w5-2600.json'));
assert.equal(original.exit_code, 0); assert.equal(original.passing.length, 1); assert.equal(original.original_test_bytes_mtime_preserved, true);
const native = jsonl(join(base, 'reviews/linux-native-task-2620.jsonl'))[0];
const nativeRun = runs.find(row => row.run_id === native.run_id); assert.equal(nativeRun.passing.length, 2); assert.equal(nativeRun.exit_code, 0);
assert.equal(json(native.typecheck).diagnostics, 0);
assert.equal(json(join(artifacts, 'r2620-linux-native-task-a/typecheck-2620.json')).diagnostics, 1);
const descendant = jsonl(join(base, 'reviews/linux-task-descendant-2650.jsonl'))[0];
assert.equal(descendant.status, 'OPEN_CONFIRMED'); assert.equal(descendant.cleanup.live, false);
assert.equal(descendant.observations.afterOwnerDispose, true); assert.equal(json(descendant.typecheck).diagnostics, 0);
const descendantRun = runs.find(row => row.run_id === descendant.run_id);
assert.equal(descendantRun.exit_code, 1); assert.equal(descendantRun.failing.length, 1);
let attachments = 0;
for (const [entry, key] of [[native, 'linux_native_task_2620'], [descendant, 'linux_task_descendant_2650']]) {
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); attachments++;
  }
}
assert.equal(attachments, 7);
const captures = [];
for (const run of [nativeRun, descendantRun]) {
  assert.deepEqual(run.drift, []); assert.equal(run.remote_frozen_files_byte_equal, true);
  const candidate = json(run.candidate), root = join(run.candidate, '..');
  const currentDrift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
  for (const file of candidate.tests) assert.ok(!currentDrift.includes(file));
  captures.push({ run_id: run.run_id, files: candidate.files.length, current_drift: currentDrift });
}
const goal = json(join(base, 'reviews/goal-receipt-2670.json')); assert.equal(goal.goal.status, 'active');
const scripts = ['W5-review-frozen-1710.mjs', 'W5-dialog-repair-loader-2600.mjs', 'W5-run-original-dialog-2600.mjs',
  'W5-bind-reviews-2610.mjs', 'W5-run-linux-2450.mjs', 'W5-bind-linux-task-2630.mjs',
  'W5-bind-spreadsheet-2640.mjs', 'W5-bind-task-descendant-2660.mjs', 'W5-validate-checkpoint-2670.mjs'];
for (const file of scripts) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + file]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation',
  ...scripts.map(file => 'tests/nonfrontend-conformance/' + file),
  'tests/nonfrontend-conformance/W5-linux-native-task-2620.spec.ts',
  'tests/nonfrontend-conformance/W5-linux-task-descendant-2650.spec.ts'], { cwd });
const validation = { run_id: 'W5-2670-checkpoint-validation', finished_at: new Date().toISOString(), exit_code: 0,
  selected_w5_green_names: 302, historical_first_red_assertions: 41, w5_findings: 31,
  bounded_w6_groups: 47, separate_cross_owner_open_findings: 1, separate_cancel_emitter_repair_verified: true,
  frozen_files_checked: frozenFiles, preserved_logs: preserved, retained_test_relations: 10,
  counts_2610: { cancel: [4, 15], original_w5: 1, spreadsheet: [10, 2, 2], original_skipped: 7 },
  counts_2640: { source: 8, original_xml: 2, original_skipped: 7, native_chain: 1 },
  linux_native_task: { tests: 2, final_types: 0, excluded_first_fixture_types: 1 },
  linux_descendant: { tests: 1, pass: 0, fail: 1, types: 0, owned_cleanup_confirmed: true },
  clause_attachments_since2590: attachments, syntax_checks: scripts.length, whitespace_exit: 0, captures,
  provider_new_sends_since2590: 0, provider_w5_total: 10, windows: 'USER_EXCLUDED_NOT_TESTED',
  constrained_linux_sandbox: 'W5-2510-LINUX-TASK-SANDBOX-PROFILE prerequisite remains',
  validator_initial_attempt: '2670 first validator exit1 used nonexistent original_test_unchanged field. Actual immutable2600 receipt field is original_test_bytes_mtime_preserved=true; corrected assertion without behavioral rerun.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/validation-2670.json'), JSON.stringify(validation, null, 2));
const update = 'Checkpoint2670: focused consistency validator exit0; four W6 frozen review receipts/nine preserved historical logs/ten retained-test relations checked, separate commands retain4/15/original1,10/2/XML2+7skips,source8/XML2+7skips/native1. W6 bounded groups47, selected W5 greens302, historical41 first reds/31 findings. Native Linux2620 b2/2/types0; excluded a typing1 preserved; seven new task clause attachments. New2650 native descendant red0/1/types0 remains separate cross-owner OPEN, owned PID/starttime cleanup confirmed. Nine syntax/scoped whitespace0; fresh actual goal ACTIVE. No new provider sends since2590(total10). Constrained Linux sandbox prerequisite and Windows user-excluded/not-tested retained; no whole clause/current closure/goal completion.';
add(join(base, 'reviews/checkpoint-2670.md'), '# W5 Checkpoint 2670\n\n' + update + '\n\nSource-drain repair and native-chain corroboration count once. Original cancellation2530 OPEN report remains historical with separate bounded verified disposition2610. Original627 weak scheduling/628 effective red/633 setup failure retained.\n\nNext executable audit: remaining concrete Cron/Always-On configuration/observation consumers after exact existing-case reuse. Cross-owner task descendant repair awaits coordinator dispatch; no W3 production edits or cross-chat messages.\n');
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const runsFile = join(base, 'runs.jsonl'), last = read(runsFile).trimEnd().split('\n').at(-1);
replace(runsFile, last, last + '\n' + JSON.stringify(validation));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
