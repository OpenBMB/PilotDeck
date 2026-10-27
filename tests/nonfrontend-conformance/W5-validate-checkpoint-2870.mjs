import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file)), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
const host = jsonl(join(base, 'reviews/w6-host-rollback-2820.jsonl'))[0], review = runs.find(row => row.run_id === host.run_id);
assert.equal(review.exit_code, 0); assert.equal(review.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
assert.deepEqual(review.executions.map(row => row.passing.length), [7, 1, 2]); assert.deepEqual(review.drift, []);
for (const { file } of review.comparisons) assert.ok(readFileSync(join(review.source, file)).equals(readFileSync(join(review.cwd, file))), file);
let preserved = 0;
for (const row of host.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++; }
assert.equal(host.retained_relations.length, 5);
const red = jsonl(join(base, 'reviews/automation-stop-overlap-2830.jsonl'))[0], redRun = runs.find(row => row.run_id === red.run_id);
assert.equal(red.status, 'OPEN_CONFIRMED'); assert.equal(redRun.exit_code, 1); assert.equal(redRun.failing.length, 1); assert.equal(red.focused_type_diagnostics, 0);
assert.equal(red.actual.stopReturnedWhileReplacementHeld, true); assert.equal(red.actual.cronPublishedAfterStop, true);
for (const row of red.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++; }
const ao = jsonl(join(base, 'reviews/automation-ao-restore-2850.jsonl'))[0], aoRun = runs.find(row => row.run_id === ao.run_id);
assert.equal(aoRun.exit_code, 0); assert.equal(aoRun.passing.length, 1); assert.equal(ao.focused_type_diagnostics, 0); assert.deepEqual(aoRun.drift, []);
for (const file of [...ao.source, ao.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoRun.cwd, file))), file);
let attachments = 0;
for (const [entry, key] of [[red, 'automation_stop_overlap_2830'], [ao, 'automation_ao_restore_2850']]) {
  for (const id of entry.clauses) { const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); attachments++; }
}
assert.equal(attachments, 5); assert.equal(preserved, 8);
const goal = json(join(base, 'reviews/goal-receipt-2870.json')); assert.equal(goal.goal.status, 'active');
const scripts = ['W5-review-frozen-1710.mjs', 'W5-bind-host-review-2820.mjs', 'W5-run-obligations-0503.mjs',
  'W5-bind-stop-overlap-2840.mjs', 'W5-bind-ao-restore-2860.mjs', 'W5-validate-checkpoint-2870.mjs'];
for (const name of scripts) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + name]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation', ...scripts.map(name => 'tests/nonfrontend-conformance/' + name),
  'tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts', 'tests/nonfrontend-conformance/W5-automation-ao-restore-2850.spec.ts'], { cwd });
const validation = { run_id: 'W5-2870-checkpoint-validation', finished_at: new Date().toISOString(), exit_code: 0,
  selected_w5_green_names: 314, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 52,
  w6_656_commands: [7, 1, 2], frozen_files: review.comparisons.length, retained_relations: 5, preserved_originals: preserved,
  new_ao_types: 0, new_overlap_types: 0, selected_clause_attachments: attachments, syntax_checks: scripts.length, scoped_whitespace_exit: 0,
  separate_cross_owner_open: 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP -> W6 owner/coordinator dispatch request',
  task2650: 'FIXED_PENDING_REVIEW/W4 consumer and W2 provider formally dispatched16:34', provider_new_sends: 0, provider_total: 10,
  windows: 'USER_EXCLUDED_NOT_TESTED', constrained_linux_sandbox: 'Concrete W5-2510 prerequisites pending',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/validation-2870.json'), JSON.stringify(validation, null, 2));
const update = 'Checkpoint2870: focused consistency exit0,531 unique clauses/571 prior unique run IDs, frozen656 separate7/1/2 counts/914 files/five retained relations/eight originals including2830 red verified; six syntax/scoped whitespace0. AO partial restore2850 a1/1 and overlap2830 a0/1 focused types0.314 selected W5/52 W6 bounded groups/historical41 reds31 findings unchanged. New separate W6-owned stop/reload OPEN awaits coordinator;2720 W4/W2 review dispatched. No behavioral reruns/provider sends(total10)/production edits/cross-chat sends. Goal actual ACTIVE.';
add(join(base, 'reviews/checkpoint-2870.md'), '# W5 Checkpoint 2870\n\n' + update + '\n\nNative automation selected active reload, history refusal, successful/failed Cron restoration and AO partial multi-project rollback now have separate author evidence. Original ProjectAutomationBundle concurrent stop/reload lacks an admitted-operation fence and can publish live Cron after stop; immutable counterexample and exact native manager cleanup are preserved for W6. No blanket lifecycle acceptance.\n\nRemaining independent audit follows concrete existing query/observation/config consumers; avoid equivalent fixture expansion. W6 knowledge selection is explicitly restart-required; OB076/079 partial/077 open remain other owners. Linux constrained task sandbox needs selected executable/rootfs/config/delegated cgroup, Windows user excluded/not tested. No whole-clause/current-full-closure or goal completion.\n');
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
const runsFile = join(base, 'runs.jsonl'), last = read(runsFile).trimEnd().split('\n').at(-1); replace(runsFile, last, last + '\n' + JSON.stringify(validation));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
