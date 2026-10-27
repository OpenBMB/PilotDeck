import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r2650-linux-task-descendant-d'), redRoot = join(artifacts, 'W5/r2650-linux-task-descendant-a');
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
const red = JSON.parse(read(join(redRoot, 'receipt.json')));
const regression = JSON.parse(read(join(artifacts, 'W5/r0503-task-runtime-regression-b/receipt.json')));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 7); assert.deepEqual(run.drift, []);
assert.equal(run.remote_frozen_files_byte_equal, true); assert.equal(candidate.files.length, 45);
assert.equal(red.exit_code, 1); assert.equal(red.failing.length, 1);
assert.equal(regression.exit_code, 0); assert.equal(regression.passing.length, 6);
assert.equal(JSON.parse(read(join(root, 'typecheck-2710.json'))).diagnostics, 0);
const source = 'src/task/runtime/BackgroundTaskRuntime.ts';
assert.ok(readFileSync(join(root, source)).equals(readFileSync(join(cwd, source))));
assert.ok(readFileSync(join(regression.cwd, source)).equals(readFileSync(join(root, source))));
const provider = join(artifacts, 'W3/remediation/owned-group-linux-67/candidate');
for (const file of candidate.providerFiles) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(provider, file))));
const originalTest = 'tests/nonfrontend-conformance/W5-linux-task-descendant-2650.spec.ts';
assert.ok(readFileSync(join(redRoot, originalTest)).equals(readFileSync(join(root, originalTest))));
assert.ok(readFileSync(join(cwd, originalTest)).equals(readFileSync(join(redRoot, originalTest))));
function observed(run) {
  const line = read(run.artifact).split('\n').find(line => line.startsWith('# W5_2650_OBSERVATIONS '));
  return JSON.parse(line.slice('# W5_2650_OBSERVATIONS '.length));
}
const redObserved = observed(red), greenObserved = observed(run);
assert.equal(redObserved.afterPublicStop, true); assert.equal(redObserved.afterOwnerDispose, true);
assert.equal(greenObserved.afterPublicStop, false); assert.equal(greenObserved.afterOwnerDispose, false);
assert.equal(greenObserved.persistedStatus, 'completed');
const firstFinding = JSON.parse(read(join(base, 'reviews/linux-task-descendant-2650.jsonl')).trim()); assert.equal(firstFinding.status, 'OPEN_CONFIRMED');
const entry = { id: 'W5-2720-TASK-GROUP-CONSUMER', responds_to: 'W3-RQ28 /16:04 user task2650 assignment', status: 'FIXED_PENDING_REVIEW',
  owner: 'W5 BackgroundTaskRuntime consumer; W3 provider/composition sole owner',
  production: [source], read_only_provider: candidate.providerFiles, provider_frozen: provider,
  report: 'reviews/task-group-consumer-2720.md', run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  regression: { run_id: regression.run_id, artifact: regression.artifact, tests: 6, recount: false },
  typecheck: join(root, 'typecheck-2710.json'), profile: run.profile, captured_files: 45,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['task/CALL/BEHAVIOR', 'task/LIFE/BEHAVIOR', 'task/PERSIST/BEHAVIOR', 'task/EXT/BOUNDARY', 'task/RUNTIME/BOUNDARY'],
  covered: 'Consume provider optional dispose before terminal-status no-op; preserve completed/exit/interrupted bookkeeping for residual-only cleanup. Cache original disposal once per existing runtime entry, invoke synchronously to retain TERM timing, await group receipt and original task settlement. killAll/killForAgent include held native handles, legacy handles use existing path. Foreign session rejected before group cleanup; restored terminal has no held process, unknown remains refused; no persisted PID ownership reconstruction. Exact Error/false failed group receipt retained through repeated stop/dispose; one completion/native snapshot unchanged. Unchanged original2650 now public stop and owner dispose both nonlive on stable W3 provider67;2620 simple native/cold/sibling controls green.',
  remaining: 'W5 authored consumer plus W3 two-source candidate, independent W4/W2 review pending. Native Linux unrestricted same inherited session/process group; no daemon setsid/escaped group/cgroup/nsjail/Windows/power-loss acceptance. Native execution-signal abort branch in67 not triggered by this W5 combination; W3 owns its tests. Windows excluded/not tested.',
  red: { run_id: red.run_id, artifact: red.artifact, observations: redObserved, cleanup_confirmed: true }, green_observations: greenObserved,
  historical: [
    { run: 'W5-0503-task-group-consumer-a', counts: [2, 2], disposition: 'Fixture missing required diskSpillDir, retained/excluded' },
    { run: 'W5-0503-task-group-consumer-b', counts: [3, 1], disposition: 'Fixture expected undefined interrupted instead of original false; retained/excluded' },
    { run: 'W5-0503-task-group-consumer-c/d', counts: [4, 0], disposition: 'Preliminary before final immediate TERM timing correction; no recount' },
    { run: 'W5-0503-task-runtime-regression-a', counts: [5, 1], disposition: 'Real introduced microtask timing regression: agent kill TERM delayed. Removed delay; final b6/6. Original failure/unhandled cleanup log retained' },
    { run: 'W5-2650-linux-task-descendant-b/c', counts: [7, 0], disposition: 'Preliminary provider66 then67 with pre-timing consumer; final d authoritative, no recount' },
  ],
  counting: 'Five newly selected W5 names (unchanged2650 plus four2710),303 to308. Existing2620 two and original regression six do not recount; historical41 first reds/31 W5 findings remain. Separate task descendant now FIXED_PENDING_REVIEW, not independently accepted;48 W6 groups unchanged.',
  independent_review: 'W4 pending for W5; W2 pending for W3', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
const preserved = [];
for (const [index, original] of [red.artifact, join(redRoot, originalTest), join(redRoot, source),
  join(artifacts, 'W5/r0503-task-runtime-regression-a/test.log')].entries()) {
  const copy = join(root, 'preserved-2720-' + index + '.txt'); add(copy, read(original));
  preserved.push({ original, copy, original_mtime: statSync(original).mtime.toISOString(), original_bytes: readFileSync(original).length });
}
entry.preserved = preserved;
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Task Group Consumer Repair 2720\n\nFIXED_PENDING_REVIEW. Authoritative original Linux combination d7/7, separate selected original runtime regression b6/6, focused compiler0 diagnostics/45 sources.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nOriginal red0/1 preserved; unchanged test now afterPublicStop=false/afterOwnerDispose=false/persisted completed. W3 provider67 exact two files copied to same W5 native source closure; W5 never edits those files.\n\nInitial fixtures a/b retained. Introduced async delay found by original agent kill test a5/6; immediate provider.dispose invocation restores original synchronous TERM timing, final b6/6, final Linux d7/7. Preliminary c/d consumer and native b/c greens are not additional accepted counts. Four original red/source/test/regression records copied with original mtime recorded.\n\n' + entry.counting + '\n\nNo channels/provider calls/shared dependencies/permissions/commit/push/deploy or cross-chat messages.\n');
add(join(base, 'reviews/linux-task-descendant-2650-disposition-2720.json'), JSON.stringify({ finding: firstFinding.id,
  previous: 'OPEN_CONFIRMED', disposition: 'FIXED_PENDING_REVIEW', consumer_owner: 'W5', provider_owner: 'W3',
  consumer_production: source, provider_candidate: provider, original_test_unchanged: true, red_run: red.run_id,
  green_run: run.run_id, report: entry.report, independent_acceptance: false, whole_clause_pass: false }, null, 2));
let count = 0; const clausesPath = join(base, 'clauses.jsonl');
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.task_group_consumer_2720); row.task_group_consumer_2720 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 5);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, responds_to: 'W3-RQ28', status: entry.status,
  owner: entry.owner, production: entry.production, provider_candidate: provider, run_id: run.run_id, counts: [7, 6],
  report: entry.report, original_red_preserved: true, original_test_unchanged: true,
  result: 'Public stop/owner dispose both drain residual native group, completed unchanged; killForAgent/killAll, concurrent stop/dispose, original Error/false, authorization, restored no-handle/unknown, legacy timing verified. W3 source untouched. W4/W2 independent review pending.', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: entry.production, report: entry.report,
  selected_w5_green_names: 308, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 48,
  separate_task_descendant: 'FIXED_PENDING_REVIEW', whole_clause_pass: false });
const update = 'Checkpoint2720: W5 BackgroundTaskRuntime consumes W3 optional group dispose for terminal retained children, cached receipt/immediate TERM timing, killAll/killForAgent held-group cleanup without changing completed result. Original unchanged Linux2650 red0/1 to final d7/7 on exact W3 provider67 plus2620 and2710; separate original runtime regression final b6/6/types0/45. Initial missing spill/false-vs-undefined fixtures and introduced microtask TERM regression retained/corrected. Five new selected names303 to308, five clause attachments; historical41 reds/31 findings/48 W6 groups unchanged. Separate descendant disposition FIXED_PENDING_REVIEW with W4/W2 pending; no independent self-acceptance. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2720.json'), JSON.stringify({ exit_code: 0, final_linux_tests: 7, original_regression_tests: 6,
  diagnostics: 0, files: 45, original_counterexample_unchanged: true, provider_files_equal67: 2,
  preserved_records: preserved, clauses: count, selected_w5_green_names: 308, bounded_w6_groups: 48,
  independent_acceptance: false, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: [7, 6], names: 308, disposition: entry.status, clauses: count }));
