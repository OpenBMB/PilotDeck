import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file)), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length); assert.equal(clauses.length, 531);
assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
let attachments = 0, copied = 0; const newNames = new Set();
for (const [name, key, count] of [['automation-active-reload-2750', 'automation_active_reload_2750', 2],
  ['automation-reload-refusal-2770', 'automation_reload_refusal_2770', 1], ['automation-native-restore-2790', 'automation_native_restore_2790', 2]]) {
  const entry = jsonl(join(base, 'reviews/' + name + '.jsonl'))[0], run = runs.find(row => row.run_id === entry.run_id);
  assert.ok(run); assert.equal(run.exit_code, 0); assert.equal(run.passing.length, count); assert.deepEqual(run.drift, []);
  assert.equal(entry.focused_type_diagnostics, 0); assert.equal(entry.independent_review, 'W4 pending');
  const candidate = json(run.candidate), root = join(run.candidate, '..');
  for (const file of candidate.files) { assert.ok(existsSync(join(root, file))); copied++; }
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  for (const name of entry.assertions) { assert.ok(run.passing.some(line => line.endsWith(name))); newNames.add(name); }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); attachments++;
  }
}
assert.equal(attachments, 12); assert.equal(newNames.size, 5);
const frozen = json(join(artifacts, 'r1710-frozen648-a/receipt.json'));
assert.equal(frozen.exit_code, 0); assert.deepEqual(frozen.executions.map(row => row.passing.length), [7, 10, 2, 2]);
let preserved = 0;
for (const { file } of frozen.comparisons) assert.ok(readFileSync(join(frozen.source, file)).equals(readFileSync(join(frozen.cwd, file))), file);
for (const row of frozen.preserved) {
  assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++;
}
const clone = jsonl(join(base, 'reviews/w6-clone-lock-drain-2740.jsonl'))[0]; assert.equal(clone.retained_relations.length, 4);
const task = jsonl(join(base, 'reviews/task-group-consumer-2720.jsonl'))[0]; assert.equal(task.status, 'FIXED_PENDING_REVIEW');
for (const row of task.preserved) {
  assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++;
}
assert.equal(preserved, 9);
const disposition = json(join(base, 'reviews/linux-task-descendant-2650-disposition-2720.json'));
assert.equal(disposition.disposition, 'FIXED_PENDING_REVIEW'); assert.equal(disposition.independent_acceptance, false);
const dispatch = jsonl(join(base, 'coordination-requests.jsonl')).find(row => row.request_id === 'W5-2800-RQ28-DISPATCH-RECEIVED');
assert.equal(dispatch.consumer_reviewer, 'W4'); assert.equal(dispatch.provider_reviewer, 'W2');
assert.equal(dispatch.prior_7_6_tests_repeated, false); assert.equal(dispatch.historical_39_1_reclassified, false);
const goal = json(join(base, 'reviews/goal-receipt-2810.json')); assert.equal(goal.goal.status, 'active');
const scripts = ['W5-run-obligations-0503.mjs', 'W5-bind-active-reload-2760.mjs', 'W5-bind-reload-refusal-2780.mjs', 'W5-bind-native-restore-2800.mjs',
  'W5-review-frozen-1710.mjs', 'W5-bind-clone-review-2740.mjs', 'W5-validate-checkpoint-2810.mjs'];
for (const name of scripts) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + name]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation', ...scripts.map(name => 'tests/nonfrontend-conformance/' + name),
  'tests/nonfrontend-conformance/W5-automation-active-reload-2750.spec.ts', 'tests/nonfrontend-conformance/W5-automation-reload-refusal-2770.spec.ts',
  'tests/nonfrontend-conformance/W5-automation-native-restore-2790.spec.ts'], { cwd });
const validation = { run_id: 'W5-2810-checkpoint-validation', finished_at: new Date().toISOString(), exit_code: 0, selected_w5_green_names: 313,
  historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 51, new_assertions: newNames.size, new_clause_attachments: attachments,
  captured_new_files: copied, frozen648_files: frozen.comparisons.length, frozen648_counts: [7, 10, 2, 2], retained648_relations: 4,
  preserved_logs_and_originals: preserved, syntax_checks: scripts.length, scoped_whitespace_exit: 0, provider_new_sends: 0, provider_w5_total: 10,
  task2650: 'FIXED_PENDING_REVIEW; coordinator16:34 W4 consumer/W2 provider dispatched', windows: 'USER_EXCLUDED_NOT_TESTED',
  linux_constrained_sandbox: 'W5-2510-LINUX-TASK-SANDBOX-PROFILE concrete prerequisites pending',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/validation-2810.json'), JSON.stringify(validation, null, 2));
add(join(base, 'reviews/checkpoint-2810.md'), '# W5 Checkpoint 2810\n\nActual focused consistency exit0,531 unique clauses/unique run IDs. New native automation groups2750 b2/2,2770 b1/1 and2790 c2/2 retain separate receipts, each focused workspace types0/1488;12 exact attachments/five distinct selected names308 to313. Frozen648 separate7/10/2/2 and819 source-copy relations/nine historical logs-originals retained across648 and2720;seven script syntax/scoped whitespace0.\n\nCoordinator16:34 formally dispatches2720 consumer toW4/provider toW2, no old7/6 or catalog rerun/39-1 backdating. Task finding remains FIXED_PENDING_REVIEW,51 W6 groups/historical41 first reds/31 findings unchanged. Goal actual ACTIVE; no provider sends(total10), production edits, cross-chat sends or shared changes.\n\nNext local audit remains concrete original automation observation/config/assembly consumers after exact reuse; candidate-start/restore partial activation and concurrent lifecycle combinations are not accepted by these selected cases. Linux constrained sandbox concrete prerequisite remains; Windows user excluded/not tested. No whole clause/current full closure/goal completion.\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1); replace(runFile, last, last + '\n' + JSON.stringify(validation));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
