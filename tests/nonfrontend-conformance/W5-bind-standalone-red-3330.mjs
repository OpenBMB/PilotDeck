import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const d = statfsSync(artifacts); assert.ok(d.bavail * d.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'); let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const report = 'reviews/standalone-drain-3330.md', captured = [], runs = [];
const existing = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
for (const suffix of ['a', 'b']) {
  const root = join(artifacts, 'r3300-standalone-3320-' + suffix), file = join(root, 'receipt.json');
  const before = read(file).trimEnd(), run = JSON.parse(before), candidate = JSON.parse(read(run.candidate));
  assert.equal(run.exit_code, 1); assert.deepEqual(run.counts, { tests: 2, pass: 0, fail: 2, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.ok(!existing.some(r => r.run_id === run.run_id));
  const log = read(run.artifact); for (const line of run.failing) assert.ok(log.split('\n').includes(line));
  const observations = log.split('\n').filter(l => /^# \{"(parent|beforeRelease)":/.test(l)).map(l => JSON.parse(l.slice(2)));
  assert.equal(observations.length, 2);
  assert.equal(observations[0].duringSubmit.stopped, true); assert.equal(observations[0].duringSubmit.settled, false);
  assert.equal(observations[0].duringSubmit.lock, true); assert.equal(observations[0].duringSubmit.override, true);
  assert.equal(observations[0].duringClose.stopped, true); assert.equal(observations[0].duringClose.lock, true);
  assert.equal(observations[1].beforeRelease.settled, true); assert.equal(observations[1].beforeRelease.persisted, 0);
  assert.equal(observations[1].persistedAfterRelease, 2);
  if (suffix === 'b') assert.equal(observations[1].beforeRelease.stopped, true);
  const sourceFiles = candidate.files.filter(f => f.startsWith('src/'));
  for (const f of sourceFiles) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
  run.review_report = report; run.receipt = file;
  run.independent_disposition = suffix === 'a' ? 'PRESERVED_INITIAL_COUNTEREXAMPLE_WITH_FIXTURE_TYPE_DIAGNOSTIC' : 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED';
  replace(file, before, JSON.stringify(run, null, 2)); runs.push(run);
  captured.push({ run_id: run.run_id, receipt: file, candidate: run.candidate, artifact: run.artifact,
    counts: run.counts, observations, captured_files: candidate.files.length, current_source_drift: [],
    test_drift: !readFileSync(join(root, candidate.tests[0])).equals(readFileSync(join(cwd, candidate.tests[0]))) });
}
append(join(base, 'runs.jsonl'), runs);
const finding = { id: 'W5-AO-22', canonical_id: 'W5-AO-22', status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  summary: 'Disabled-AO native standalone apply remains active with original lock/override or held close after ProjectAutomationBundle.stop settles.',
  owner: 'Coordinator selects one production owner;W6 bundle lifecycle and W5 standalone provider boundary require reconciliation',
  source: ['src/cli/ProjectAutomationBundle.ts', 'src/always-on/runtime/createApplyHandler.ts'],
  test: 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts',
  assertions: [runs[1].failing[0].replace(/^not ok \d+ - /, '')], first_red: runs[0].run_id, confirmation: runs[1].run_id,
  artifact: runs[0].artifact, report, production_repair: false, whole_clause_pass: false,
  limits: 'Native bundle/default fallback plus controlled narrow turn;not full Gateway/router shutdown. Initial a typing-only extra addPlan argument corrected in b,production files equal.' };
assert.ok(!read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse).some(r => r.id === finding.id));
append(join(base, 'defects.jsonl'), [finding]);
const evidence = { id: 'W5-3330-STANDALONE-DRAIN', status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', report, captured,
  new_finding: finding.id, event_relation: 'W5-AO-10 standalone coverage supplement;previous enabled-runtime bounded acceptance unchanged',
  original_historical_first_red_assertions: 41, original_historical_findings: 31,
  additional_valid_boundary_counterexamples: 2, additional_findings: 1,
  focused_type_diagnostics: 0, focused_type_sources: 1488, selected_w5_green_names: 325, bounded_w6_groups: 60,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/standalone-drain-3330.jsonl'), JSON.stringify(evidence));
add(join(base, report), `# W5 Standalone Apply Drain Counterexamples3330

AUTHOR_COUNTEREXAMPLE_UNREPAIRED. Native disabled-AO bundle/default standalone fallback3320 b0/2 exit1,fail2,cancel/skip0,drift0;focused workspace strict noEmit0/1488. Original a0/2 retained with its one fixture-only extra addPlan argument diagnostic. No production edit. W5 selected greens325/W6 independent groups60/provider sends10 unchanged. Historical41 first-red assertions31 findings remain the original checkpoint;this supplement adds two valid boundary counterexamples and one new finding W5-AO-22. The event boundary supplements existing AO10 rather than duplicating that finding.

## Admitted Apply Ownership

The public fallback used is the exact control published by ProjectAutomationBundle.start with config:{} and no enabled Cron/AO managers. It calls native createApplyHandler,selected native stores,DiscoveryFire,workspace diff and native discovery lock. A controlled narrow turn facade holds submit and then original closeSession. This does not construct a full Gateway/router or use a captured reference to admit work after stop.

Both a and b observe stop settled during held submit while apply remains pending,control unpublished,original discovery lock held and exact session override present. During held close,stop remains settled,apply pending,lock held and override already removed in original DiscoveryFire ordering. After releasing close,the original .apply child/session resolves result_unknown,close count1,lock and override release,cycle remains uncertain,original plan index bytes/planIds unchanged and project file remains before. Tests release/await every operation in finally before asserting the intended red. This preserves the original failure as operation ownership evidence,not a cleanup hang or model cancellation claim.

The a first named assertion is the original counterexample;its JS runtime reaches all identity/storage assertions despite TypeScript rejecting an extra ignored addPlan argument. b removes only that argument for this scenario and repeats the same failure. Both exact source captures remain preserved.

## Original Event Persistence

The second b assertion selects only eventStore.appendEvent and holds each original event Promise before delegating to native AlwaysOnEventStore. Public standalone apply completes,then bundle.stop completes while apply_started and apply_completed are both held and native readEvents returns0. Releasing the gate awaits both native appends and readEvents returns the exact two phases. The b red explicitly requires bundle.stop to await those admitted writes. a initially asserted apply completion itself should drain events;that stronger contract is retained as an observed ordering but excluded as an independent defect claim. No event rejection,data-loss,SIGKILL,power-loss or full application-shutdown proof is inferred.

Source relation3150 remains exact:per-call fire is local to createApplyHandler and no active registry/drain handle reaches the bundle;generation stop only visits enabled managers. DiscoveryFire retains pending events locally;standalone handler never calls drainEvents. Existing enabled-runtime AO10 repair and independent bounded review remain intact. The new fallback coverage gap cannot be closed with enabled-runtime evidence.

## Owner Request And Remaining Proof

Coordinator must dispatch one owner for W5-AO-22 and standalone AO10 supplement,keeping bundle lifecycle and native provider ownership explicit. W5 makes no production repair here. An owner delivery must retain original tests/first-red captures and define how the published fallback exposes admitted-operation/event drain without confusing not_configured abort/rerun. W5 can then independently review the frozen repair after dispatch. Full Gateway shutdown and admission through old references remain separate unproved behaviors;no broad shutdown leak claim.

19:46 W6 dispatch is satisfied by3310 frozen6937/7 and6951/1;689/691 history not inherited. Original67/1096,2830 and all first reds retained. Windows USER_EXCLUDED_NOT_TESTED. All runs single runner,minimal emitted-runtime closure,cache disabled,borrowed dependencies read-only,>=10GiB gates. No cross-chat messages,channel sends,build or shared dependency mutation. Goal ACTIVE.
`);
const clauses = join(base, 'clauses.jsonl'); let links = 0;
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.standalone_drain_3330 = { report, evidence: 'reviews/standalone-drain-3330.jsonl', finding: finding.id,
    event_relation: evidence.event_relation, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); links++;
}
assert.equal(links, 4);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-3330-STANDALONE-OWNER', status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPATCH_REQUESTED', report, finding: finding.id,
    event_supplement: 'W5-AO-10 standalone path only', captures: captured.map(r => r.receipt),
    request: 'Coordinator dispatch one exact owner for fallback admitted apply and event drain;W5 no production repair. Preserve a/b tests/TAP/source and old enabled-runtime acceptance.', cross_chat_message_sent: false },
  { request_id: 'W5-3330-1946-W6-DISPATCH-SATISFIED', status: 'ACCEPTED_BOUNDED_REPAIR', report: 'reviews/w6-waiters-independent-3310.md',
    source_requests: ['W6-AUTOMATION-STOP-WAITERS-694', 'W6-AUTOMATION-MULTIPLE-CLEANUP-695'], runs: ['W5-3290-lifecycle693-a', 'W5-3290-lifecycle695-a'],
    historical_689_691_acceptance_inherited: false, original_67_1096_preserved: true, cross_chat_message_sent: false },
]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], report, new_green_names: 0, new_findings: 1,
  additional_boundary_counterexamples: 2, original_historical_first_red_assertions: 41, original_historical_findings: 31,
  selected_w5_green_names: 325, bounded_w6_groups: 60, whole_clause_pass: false }]);
const update = 'Checkpoint3330: standalone3320 b0/2/types0/1488 preserves a0/2/one fixture-type diagnostic. Native disabled-AO bundle.stop settles during held original submit/close;separate selected native event appends remain held after apply+stop until release. New W5-AO-22 owner dispatch requested;event supplements AO10 standalone coverage,enabled acceptance intact. Two additional boundary counterexamples outside historical41/31;325 W5/60 W6/provider10 unchanged.19:46 frozen693+695 dispatch satisfied3310.3300 exact W4 pending;full Gateway shutdown and remaining named gaps open;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(artifacts, 'r3300-standalone-3320-b/typecheck-3330.json'), JSON.stringify({ diagnostics: 0, sources: 1488, root: finding.test, profile: 'Workspace strict/noEmit sole root;frozen runtime separate' }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
console.log(JSON.stringify({ captured: captured.map(r => r.run_id), links, new_finding: finding.id, new_greens: 0 }));
