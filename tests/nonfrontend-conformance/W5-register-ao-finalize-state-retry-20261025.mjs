import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1020); assert.equal(rows('coordination-requests.jsonl').length, 490);
const testFile = 'tests/nonfrontend-conformance/W5-ao-finalize-state-retry-20261025.spec.ts';
const runs = ['a', 'b', 'c'].map((suffix, index) => {
  const dir = join(artifacts, 'r3300-ao-finalize-state-retry-20261025-' + suffix);
  const run = json(join(dir, 'receipt.json')), files = json(join(dir, 'candidate.json')).files;
  assert.equal(run.exit_code, index === 0 ? 1 : 0); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.counts, { tests: 2, pass: index === 0 ? 0 : 2, fail: index === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  const differences = files.filter(file => !readFileSync(join(dir, file)).equals(readFileSync(join(root, file))));
  assert.deepEqual(differences, index === 2 ? [] : [testFile]);
  return { ...run, receipt: join(dir, 'receipt.json'), captured_inputs: files.length, current_differences: differences,
    classification: index === 0 ? 'FIXTURE_FAILURE_ESM_NAMED_EXPORT_FAULT_NOT_INJECTED' : index === 1 ? 'PRELIMINARY_CHARACTERIZATION_FIXTURE_TYPES_PENDING' : 'FINAL_AUTHOR_CHARACTERIZATION',
    new_unique_assertion_credit: index === 2 ? 2 : 0,
    focused_types: index === 0 ? null : json(join(dir, 'focused-types-3810.json')) };
});
assert.equal(runs[1].focused_types.diagnostics, 6); assert.equal(runs[2].focused_types.diagnostics, 0);
const report = 'reviews/ao-finalize-state-retry-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_CLEANUP_REFUSAL_RETRY_CHARACTERIZATION', runs,
  covered: 'Actual public finalize and archive each execute two reason branches:original Error and undefined. Native StateStore.clearActiveWorkCycleId reads the retained pointer and reaches original writeFile boundary,which refuses before bytes. Callback captures/rethrows exact reason;service best-effort catch returns success. Cycle applied/archived and linked plan archived are cold-visible,while original state bytes/ns mtime retain pointer,budget4/run identity. Fresh service completed finalize does no cleanup/disposal/write,retains pointer and requeue refuses INVALID_STATE. Explicit direct native clear recovers. Fresh archive repeats disposal and state clear,removes pointer,and leaves archived plan bytes/ns mtime unchanged. Final2 named assertions/four reason samples;no duplicated b/c credit.',
  source: 'DiscoveryPlanService.updateCycleExecution only clears state if appliedNow or pendingPlans.length>0. Both become false after terminal cycle/plan writes even if the previous best-effort clear failed. archiveCycle has no analogous terminal cleanup guard and repeats borrowed disposal/clear. Native queue releases rejected state mutation;direct explicit clear succeeds. Whether residual pointer/cleanup retry acknowledgment is acceptable requires domain owner policy,not a new invented transaction requirement.',
  fixture_history: 'a0/2 is a fixture failure:replacing fs.promises.writeFile did not update the named ESM export imported by StateStore. b syncBuiltinESMExports hits intended original write boundary and passes2/2;strict reports6 fixture inference diagnostics. c adds explicit home/return types,passes2/2 and strict0/213. All common captured production files unchanged. One mistaken strict invocation before c receipt existed failed its precondition without writing a report/receipt;not product evidence.',
  limits: 'Controlled prewrite rejection,not native OS EIO,partial write,power loss,physical workspace cleanup,Gateway/real apply/provider effect. One process,service instances/native stores,fixed state date. No Scheduler downstream consequence or AO multiwriter guarantee. Best-effort service behavior is explicit in source;characterization does not assign canonical defect or repair authority. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };

// Reconcile already-executed selected successors with the historical exact-text audit.
const oldMapping = rows('reviews/nonautomation-exact-remainder-20261025.jsonl');
assert.equal(oldMapping.length, 139);
const clauses = new Map(rows('clauses.jsonl').map(row => [row.subrequirement_id, row]));
let exact = 0;
for (const row of oldMapping) for (const item of row.exact_requirements) {
  assert.equal(clauses.get(item.id)?.requirement, item.requirement); exact++;
}
assert.equal(exact, 417);
const successors = [
  { report: 'reviews/plugin-refresh-style-overlap-20261025.md', name: 'plugin-refresh-style-overlap-20261025', tests: 2,
    remaining: 'Full/style freshness publication policy pending;numeric registry generation is not independent output-style revision.' },
  { report: 'reviews/skills-import-source-window-20261025.md', name: 'skills-import-source-window-20261025', tests: 1,
    remaining: 'Returned validation describes pre-copy source;copied-bundle validity contract pending.' },
  { report: 'reviews/skills-partial-publication-20261025.md', name: 'skills-partial-publication-20261025', tests: 3,
    remaining: 'Controlled copy/body failure visibility and explicit recovery characterized;native OS crash/power-loss and transaction contract remain separate.' },
].map(item => {
  assert.ok(existsSync(join(base, item.report)));
  const receipt = join(artifacts, 'r3300-' + item.name + '-a/receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, item.tests); assert.deepEqual(run.drift, []);
  assert.ok(rows('runs.jsonl').some(row => row.run_id === run.run_id));
  return { ...item, receipt, evidence_status: 'EXISTING_REGISTERED_AUTHOR_EVIDENCE_NO_RERUN', new_coverage_credit: 0 };
});
const auditReport = 'reviews/nonautomation-remainder-successors-20261025.md';
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (file, values) => { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Native State Cleanup Retry\n\n' + [result.status, result.covered, result.source, result.fixture_history, result.limits,
  'Final c2/2 strict0/213,16 frozen inputs current-equal.1023 runs/492 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
add(join(base, auditReport.replace('.md', '.json')), JSON.stringify({ status: 'EXACT_139_PARENT_417_TEXT_CORRESPONDENCE_RECHECKED_SELECTED_SUCCESSORS_REUSED',
  prior_mapping: 'reviews/nonautomation-exact-remainder-20261025.jsonl', parents: 139, exact_texts: exact, successors,
  behavior_reruns: 0, full_current_source_closure_accepted: false, local_exhaustion_proven: false, whole_clause_pass: false }, null, 2));
add(join(base, auditReport), '# W5 Nonautomation Remainder Successors\n\n139-parent/417-text nonautomation audit already exists and still matches current clauses exactly. Together with existing38/114 automation audit this is177/531 text correspondence,not current behavior acceptance or local exhaustion. Earlier continuation wording that the139 parents had no exact audit is superseded by this located report. No E04/E05 accounting or broader execution repeated.\n\nThe prior audit explicitly left plugin full-refresh/style publication and skills copy/partial-write recovery locally executable. Three later already-registered reports supply those selected observations:plugin2/2,source-window1/1,partial-publication3/3. They were read/reused here with zero new coverage credit;no whole-parent acceptance or fresh full source correspondence. Their ordering/validation/recovery contracts and all limits remain. Per-file support semantics,other owner/environment obligations and original reds persist. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n');
append(join(base, 'runs.jsonl'), runs.map(run => ({ ...run, review_report: report })));
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-AO-FINALIZE-STATE-RETRY-20261025', status: result.status, report, owner_disposition: 'BEST_EFFORT_CLEAR_FAILURE_AND_TERMINAL_RETRY_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-NONAUTOMATION-REMAINDER-SUCCESSORS-20261025', status: 'EXISTING_TEXT_AUDIT_AND_SELECTED_SUCCESSORS_RECONCILED', report: auditReport, behavior_reruns: 0, whole_clause_pass: false, cross_chat_message_sent: false },
]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_finalize_state_retry_20261025 = { report, receipt: runs[2].receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native cleanup refusal/retry c2/2 strict0/213:finalize success leaves pointer and repeat skips cleanup;archive retry clears. Error/undefined exact,fixture a/b retained. Existing139/417 nonautomation audit rechecked,three later plugin/skills reports reused without rerun.1023 runs/492 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1023, coordination: 492, exact_nonautomation_texts: exact, selected_successors_reused: successors.length, linked }));
