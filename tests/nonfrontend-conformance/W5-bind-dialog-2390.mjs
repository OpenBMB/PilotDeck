import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen592-a';
const read = file => readFileSync(file, 'utf8');
const started_at = new Date().toISOString();
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
assert.deepEqual(run.executions.map(item => [item.exit_code, item.passing.length]), [[0, 34], [0, 15]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const item of run.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
const relations = [];
for (const [snapshot, names] of [
  ['583', ['publication', 'terminal-journal', 'bus-cleanup']],
  ['589', ['publication', 'terminal-journal', 'bus-cleanup', 'registration-reentry']],
]) for (const name of names) {
  const file = 'tests/nonfrontend-conformance/W6-remediation-dialog-' + name + '.spec.ts';
  assert.ok(readFileSync(join(author, 'repair' + snapshot, file)).equals(readFileSync(join(run.source, file))), file);
  relations.push({ from: 'repair' + snapshot, to: 'repair592', file, bytes_equal: true });
}
const names = run.executions[0].passing.map(line => line.replace(/^ok \d+ - /, ''));
const publication = names.filter(name => /failed request publication|failed publication waits/.test(name));
const reentry = names.filter(name => /synchronous (registration|publication)/.test(name));
const persist = names.filter(name => /owner claim rolls back|failure drains owned rollback/.test(name));
assert.deepEqual([publication.length, reentry.length, persist.length], [6, 6, 6]);
const controls = names.filter(name => ![...publication, ...reentry, ...persist].includes(name)); assert.equal(controls.length, 16);
const report = 'reviews/w6-dialog-583-589-592-2390.md';
const entry = { id: 'W5-2390-W6-DIALOG-583-589-592', disposition: 'ACCEPTED_BOUNDED_EVIDENCE',
  requests: ['W6-DIALOG-PUBLICATION-JOURNAL-583', 'W6-DIALOG-REGISTRATION-REENTRY-589', 'W6-DIALOG-PERSIST-ROLLBACK-592'],
  source: run.source, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, report,
  actual_commands_counts: [34, 15], source_test_relations: relations,
  scenarios: { publication, reentry, persist, shared_controls: controls, sdk_and_original: run.executions[1].passing },
  profile: 'Single stable frozen592 capture, two serial commands. Direct tests execute original bus/channel/native journal against W5-only files and controlled asynchronous store/claim/remove. SDK tests use actual loopback Gateway WebSocket with controlled owner; original9 identity/settlement assertions preserved through existing await-disposal wrapper. No force-exit in final commands. No shared build or generated output write; frozen generated dependencies copied unchanged.',
  covered: 'Publication6 covers four public kinds retiring bus/journal before exact emitter rejection and two held store cleanup success/failure aggregates. Reentry6 covers registration/publication answer/abort/unload preventing stale request/polling with exact original outcomes. Persist6 covers false/rejected owner claim native cold rollback plus put/claim cleanup ordering, held async remove and exact primary/cleanup causes. Shared controls16 cover twelve terminal kind/winner schedules and four callback/reentry/drain behaviors. Separate15 contains four SDK lost-ack reconnect receipts, two wire-validation cases and nine original identity/settlement cases.',
  remaining: 'Frozen592 candidate only. Normal accepted-answer asynchronous durable cleanup/receiver drain is still detached and evolving, excluded. Rejected put after external commit remains uncertain; removal has requestId only and cannot protect same-ID external replacement. Permanent store/owner lease read/renew/take-answer failures, process crash, pending disconnect/replacement, durable denial, real provider/channel and whole W1/W4 lifecycle remain unaccepted. 586 source correspondence is not behavior evidence. No independent typecheck/build rerun; author build592 diagnostics remain author metadata.',
  capture: { files: run.comparisons.length, current_drift_at_capture: run.comparisons.filter(item => !item.current_equal).map(item => item.file),
    current_drift_at_binding: run.comparisons.filter(item => !existsSync(join(cwd, item.file)) || !readFileSync(join(cwd, item.file)).equals(readFileSync(join(root, item.file)))).map(item => item.file) },
  binding_attempts: [{ result: 'FAILED_BEFORE_WRITES', reason: 'ENOENT for current packages/sdk/generated/tool-protocol/projectedResult.js; initial binder assumed every frozen file still existed current. Missing current files are drift, not a reason to regenerate outputs.' }, { result: 'BOUND', correction: 'Check current file existence before byte comparison; retain all missing files as current drift.' }],
  counting: 'Three bounded review groups35 to38 using one shared34 and one separate15 command, not three repeated groups or a synthetic49/49 run. No W5 selected-green/red recount.',
  w5_green_red_recount: false, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, report), '# W5 Frozen Dialog Repairs 2390\n\nACCEPTED_BOUNDED_EVIDENCE for583/589/592 using stable frozen592. Actual separate serial commands34/34 and15/15, normal exit, no force-exit. Seven exact test-byte comparisons prove583/589 retained coverage in592; original reds581/587/590 retain bytes and mtimes.\n\n'
  + entry.profile + '\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nInitial binder failed before writes with ENOENT for current projectedResult.js. Existence-aware drift comparison corrected the binder; no tests rerun or generated files restored.\n\nCurrent drift at capture: '
  + entry.capture.current_drift_at_capture.join(', ') + '. Binding drift: ' + entry.capture.current_drift_at_binding.join(', ')
  + '. All795 copied files equal frozen592; no active-source acceptance.\n\n' + entry.counting
  + '\n\nW5 selected greens282/historical41 first-red assertions/31 findings retained. Eight2240 independent bounded W4 receipts received; PT01 separate W4 review pending. Goal active, no production edit/cross-chat send/parent acceptance.\n');
const runsPath = join(base, 'runs.jsonl'), beforeRun = read(runsPath).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id);
assert.ok(beforeRun); run.independent_disposition = entry.disposition; run.review_report = report; replace(runsPath, beforeRun, JSON.stringify(run));
const update = 'Checkpoint2390: W6 stable583/589/592 independently accepted bounded through one frozen592 copy; exact retained test comparisons7, actual direct34/34 plus separate SDK/original15/15 normal exit. Publication6/reentry6/persist6/shared16 identified, controls run once. Bounded W6 groups35 to38, no W5 recount; selected greens282/historical41 first reds/31 findings retained. Frozen795 files equal source; current channel and three SDK generated dependency drifts explicit. Normal accepted async cleanup evolving excluded,586 source-only. W4 eight2240 bounded receipts received with AO21 original-test correction; PT01 separate W4 pending. Goal active, no whole clause/current full closure/production edit.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const coordination = join(base, 'coordination-requests.jsonl'), last = read(coordination).trimEnd().split('\n').at(-1);
replace(coordination, last, last + '\n' + JSON.stringify({ request_id: entry.id, source_requests: entry.requests,
  status: entry.disposition, run_id: run.run_id, counts: [34, 15], report, cross_chat_message_sent: false,
  current_source_accepted: false, whole_clause_pass: false }));
const changes = join(base, 'changes.jsonl'), lastChange = read(changes).trimEnd().split('\n').at(-1);
replace(changes, lastChange, lastChange + '\n' + JSON.stringify({ id: entry.id, production: [], report,
  accepted_bounded_w6_groups: 38, unique_selected_green_names: 282, whole_clause_pass: false }));
const validation = { run_id: 'W5-2390-dialog-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  captured_files_verified: run.comparisons.length, separate_command_counts: [34, 15], retained_test_comparisons: relations.length, binding_attempts: entry.binding_attempts,
  scenario_counts: [6, 6, 6, 16], original_reds_bytes_mtimes_preserved: true, current_drift: entry.capture.current_drift_at_binding,
  accepted_bounded_w6_groups: 38, unique_selected_green_names: 282, historical_first_red_assertions: 41, findings: 31,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(root, 'validation-2390.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
