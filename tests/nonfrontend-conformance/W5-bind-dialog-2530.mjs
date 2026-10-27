import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen617-a';
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
assert.deepEqual(run.executions.map(item => [item.exit_code, item.passing.length]), [[0, 8], [0, 6], [0, 13], [0, 3], [0, 2], [0, 15]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const item of run.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
const groups = [
  ['598', 'preparation-drain', 'W6-DIALOG-PREPARATION-DRAIN-598', 8],
  ['602', 'settlement-drain', 'W6-DIALOG-SETTLEMENT-DRAIN-602', 6],
  ['605', 'poll-drain', 'W6-DIALOG-POLL-DRAIN-605', 13],
  ['607', 'cleanup-stages', 'W6-DIALOG-CLEANUP-STAGES-607', 3],
  ['617', 'failed-preparation-listener', 'W6-DIALOG-FAILED-PREPARATION-LISTENER-617', 2],
];
const relations = groups.map(([snapshot, name, request, count], index) => {
  const file = 'tests/nonfrontend-conformance/W6-remediation-dialog-' + name + '.spec.ts';
  assert.ok(readFileSync(join(author, 'repair' + snapshot, file)).equals(readFileSync(join(root, file))), file);
  return { request, author_snapshot: 'repair' + snapshot, tested_snapshot: 'repair617', file,
    exact_test_bytes_equal: true, count, command_index: index, assertions: run.executions[index].passing };
});
const red = join(root, 'cancel-emitter-red-2530.log');
assert.match(read(red), /# pass 0\n# fail 1/);
assert.match(read(red), /tool rejected while its admitted original store.remove was still pending/);
const report = 'reviews/w6-dialog-drain-2530.md';
const entry = { id: 'W5-2530-W6-DIALOG-DRAIN', disposition: 'ACCEPTED_BOUNDED_EVIDENCE_WITH_SEPARATE_OPEN_COMBINATION',
  run_id: run.run_id, artifact: run.artifact, source: run.source, report,
  actual_separate_command_counts: [8, 6, 13, 3, 2, 15], relations,
  original_reds: run.preserved, captured_files: run.comparisons.length,
  current_drift_at_binding: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))).map(({ file }) => file),
  covered: 'Preparation8 waits admitted put/rollback and exact errors without repeated cleanup. Settlement6 waits held remove for accepted answer/abort/unload. Poll13 waits physical renew/take before owner release, prevents late read after terminal, and avoids stored-answer self-drain. Cleanup3 attempts later completed stages despite owner/journal errors, preserving single identity or ordered aggregate. Listener2 removes native AbortSignal listeners even if failed preparation rollback rejects. Separate SDK/wire/original15 preserves one handoff, scope/generation/lease identity, retry receipts and original cleanup-error behavior.',
  profile: 'Five distinct serial focused commands plus one affected SDK/wire/original command on one frozen617 selected import closure. Controlled store/owner I/O gates; actual loopback WebSocket and copied native journal dependencies where imported. No force-exit, provider call, shared build or generated output mutation. Five tests exactly equal their named author snapshots, behavior evaluated on617 only. Author aggregate66 not rerun or independently claimed.',
  remaining: 'New W5-2530-W6-CANCEL-EMITTER-DRAIN remains OPEN_CONFIRMED: cancelled event emitter failure bypasses held settlement. Named success/failure store cases accepted only within their asserted profiles. Permanent I/O has no cancellation Port; owner release false/unknown acknowledgement, external committed rejected put, conditional same-ID replacement, crash and pending disconnect remain outside acceptance. No independent compiler run; author source/SDK build6170/0 stays author evidence.',
  counting: 'Bounded W6 groups38 to43. W5 selected greens298 and historical41 first-red assertions/31 W5 findings unchanged; separate new cross-owner finding1 and red assertion1. No synthetic47/47 behavioral run.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, w5_green_red_recount: false };
const finding = { id: 'W5-2530-W6-CANCEL-EMITTER-DRAIN', owner: 'W6', status: 'OPEN_CONFIRMED',
  source: 'src/gateway/user-dialog/GatewayUserDialogChannel.ts', frozen_candidate: run.source,
  test: 'tests/nonfrontend-conformance/W5-dialog-cancel-emitter-drain-2530.spec.mjs', artifact: red,
  observed: 'After bus consumes abort and starts held original store.remove, user_dialog_cancelled emitter throws. cancel catch directly rejects tool before held cleanup completes. Exact emitter failure is preserved; store cleanup eventually completes once after release.',
  expected: 'Tool terminal settlement must retain the admitted cleanup drain even if cancellation notification throws; preserve original emitter/cleanup failure semantics without duplicate cleanup.',
  report, whole_clause_pass: false, cross_chat_message_sent: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
add(join(base, 'reviews/w6-dialog-drain-2530.jsonl'), JSON.stringify(entry));
add(join(base, 'reviews/w6-dialog-cancel-emitter-2530.jsonl'), JSON.stringify(finding));
add(join(base, report), '# W5 Dialog Drain Review 2530\n\n' + entry.disposition + '. Five bounded groups598/602/605/607/617 independently exercised on one stable frozen617 copy. Actual six separate normal-exit commands8/8,6/6,13/13,3/3,2/2 and15/15. No synthetic aggregate pass or independent66/66 claim.\n\n' + entry.covered + '\n\n' + entry.profile + '\n\nSeven original red/intermediate logs preserve exact bytes and mtimes:5930/2,5954/6,5977/8,6010/6,6030/4,6060/3,6161/2. All795 copied files equal frozen source. Current generated SDK dependencies drift: ' + entry.current_drift_at_binding.join(', ') + '.\n\nAdditional counterexample0/1, normal exit1: cancellation emitter throws while original remove is held; the tool rejects early. Exact emitter error, one cleanup and eventual removal are verified before asserting no early completion. Failure log: ' + red + '. Original W6 owner retained; no production change or cross-chat send.\n\n' + entry.remaining + '\n\n' + entry.counting + '\n');
const runPath = join(base, 'runs.jsonl');
const beforeRun = read(runPath).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id);
assert.ok(beforeRun); run.independent_disposition = entry.disposition; run.review_report = report;
assert.equal(read(runPath).trimEnd().split('\n').at(-1), beforeRun);
const redRun = { run_id: 'W5-2530-cancel-emitter-red', exit_code: 1, expected_failure: true,
  command: ['node', '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=10000', finding.test],
  cwd, frozen_candidate: run.source, artifact: red, test: finding.test, pass: 0, fail: 1,
  finding: finding.id, classification: 'INDEPENDENT_CROSS_OWNER_COUNTEREXAMPLE', whole_clause_pass: false };
replace(runPath, beforeRun, JSON.stringify(run) + '\n' + JSON.stringify(redRun));
const reviewRequest = { request_id: entry.id, source_requests: groups.map(row => row[2]),
  status: entry.disposition, run_id: run.run_id, report, actual_separate_command_counts: entry.actual_separate_command_counts,
  cross_chat_message_sent: false, whole_clause_pass: false };
const coordinationFile = join(base, 'coordination-requests.jsonl');
const pendingLast = JSON.stringify({ request_id: finding.id, status: finding.status, owner: 'W6; coordinator dispatch only',
  requested_action: 'Review original cancel catch direct rejection before settlement drain; preserve emitter error semantics and test cleanup success/failure without duplicate settlement.',
  test: finding.test, artifact: red, frozen_candidate: run.source, report, cross_chat_message_sent: false, whole_clause_pass: false });
const lastCoordination = read(coordinationFile).trimEnd().split('\n').at(-1);
replace(coordinationFile, lastCoordination, lastCoordination + '\n' + JSON.stringify(reviewRequest) + '\n' + pendingLast);
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report, accepted_bounded_w6_groups: 43,
  unique_selected_green_names: 298, cross_owner_open_finding: finding.id, whole_clause_pass: false });
const update = 'Checkpoint2530: stable frozen617 independent dialog groups598/602/605/607/617 bounded, six separate commands8/6/13/3/2/15 all exit0;795 copied files equal source/five exact retained test relations/seven red logs preserved. W6 bounded groups38 to43, W5 selected greens298/historical41 first reds/31 W5 findings unchanged. Additional cross-owner red0/1 confirms cancelled emitter failure rejects tool before held store cleanup; OPEN W5-2530-W6-CANCEL-EMITTER-DRAIN recorded for W6 coordinator dispatch. No whole lifecycle/current closure acceptance or production edit. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2530.json'), JSON.stringify({ exit_code: 0, captured_files: 795, retained_test_relations: 5,
  separate_counts: entry.actual_separate_command_counts, original_logs_preserved: 7, cross_owner_red: { pass: 0, fail: 1, finding: finding.id },
  accepted_bounded_w6_groups: 43, unique_selected_green_names: 298, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ report, separate_counts: entry.actual_separate_command_counts, finding: finding.id, status: finding.status }));
