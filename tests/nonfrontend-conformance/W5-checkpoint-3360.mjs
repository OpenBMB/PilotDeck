import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = f => readFileSync(f, 'utf8'), json = f => JSON.parse(read(f));
const lines = name => read(join(base, name)).trimEnd().split('\n');
const clauses = lines('clauses.jsonl').map(JSON.parse), runs = lines('runs.jsonl').map(JSON.parse), queue = lines('coordination-requests.jsonl').map(JSON.parse);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531);
assert.equal(new Set(runs.map(r => r.run_id)).size, runs.length);
const expected = [['W5-3290-lifecycle693-a', 7, 0], ['W5-3290-lifecycle695-a', 1, 0],
  ['W5-3300-storage-boundaries-a', 3, 0], ['W5-3300-standalone-3320-a', 0, 2],
  ['W5-3300-standalone-3320-b', 0, 2], ['W5-3300-history-order-3340-a', 0, 1]];
for (const [id, pass, fail] of expected) {
  const r = runs.find(r => r.run_id === id); assert.ok(r, id);
  assert.deepEqual(r, json(r.receipt)); assert.equal(r.counts.pass, pass); assert.equal(r.counts.fail, fail);
  assert.deepEqual(r.drift, []); assert.ok(existsSync(r.artifact));
}
for (const id of ['W5-AO-22', 'W5-CR-15']) assert.equal(lines('defects.jsonl').map(JSON.parse).filter(r => r.id === id).length, 1);
for (const key of ['storage_boundaries_3300', 'standalone_drain_3330', 'cron_history_order_3350']) {
  const selected = clauses.filter(r => r[key]); assert.equal(selected.length, key === 'cron_history_order_3350' ? 3 : 4);
  for (const row of selected) { assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); }
}
const helpers = ['W5-review-automation-lifecycle-3210.mjs', 'W5-run-minimal-3300.mjs', 'W5-bind-storage-waiters-3310.mjs',
  'W5-bind-standalone-red-3330.mjs', 'W5-bind-history-red-3350.mjs', 'W5-checkpoint-3360.mjs'];
for (const name of helpers) {
  const result = spawnSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', name)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}
const scoped = [...helpers.map(n => join(cwd, 'tests/nonfrontend-conformance', n)),
  ...['W5-automation-storage-boundaries-3300.spec.ts', 'W5-standalone-apply-drain-3320.spec.ts', 'W5-cron-history-order-3340.spec.ts'].map(n => join(cwd, 'tests/nonfrontend-conformance', n)),
  ...['storage-boundaries-3310.md', 'w6-waiters-independent-3310.md', 'standalone-drain-3330.md', 'cron-history-order-3350.md'].map(n => join(base, 'reviews', n))];
for (const f of scoped) assert.ok(!/[\t ]+$/m.test(read(f)), f);
const disk = statfsSync(artifacts), available = disk.bavail * disk.bsize; assert.ok(available >= 10 * 1024 ** 3);
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const reviewFile = join(base, 'reviews/w6-waiters-independent-3310.jsonl'), before = read(reviewFile).trimEnd(), review = JSON.parse(before);
review.source_requests = ['W6-AUTOMATION-STOP-WAITERS-694', 'W6-AUTOMATION-MULTIPLE-CLEANUP-695'];
review.dispatch = 'Coordinator19:46 exact minimal693+695 independent review;completed3290 captures registered3310';
replace(reviewFile, before, JSON.stringify(review));
const validation = { id: 'W5-3360-CHECKPOINT', status: 'FOCUSED_REGISTRATION_CHECK_PASSED',
  clauses: clauses.length, unique_runs: runs.length, queue_rows_before: queue.length, run_receipts_checked: expected.length,
  new_requirement_links: 11, syntax_checks: helpers.length, scoped_whitespace_files: scoped.length, available_bytes: available,
  selected_w5_green_names: 325, bounded_w6_groups: 60, original_historical_first_red_assertions: 41, original_historical_findings: 31,
  continuation_boundary_counterexamples: 3, continuation_new_findings: 2, provider_sends: 10,
  whole_clause_pass: false, goal_complete: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/checkpoint-3360.jsonl'), JSON.stringify(validation));
add(join(base, 'reviews/remaining-handoff-3360.md'), `# W5 Natural Boundary Handoff3360

Goal ACTIVE and original scope retained. Coordinator batch-wide disk pause has been lifted for existing-scope minimum validation;single serial runner,small emitted-runtime candidates and>=10GiB before artifact creation/execution remain. Earlier source reports' dispatch/disk-pending wording is historical and superseded only by exact later deliveries. No production repair,cross-chat message,shared dependency/build mutation,commit,push,deploy or real channel send in this continuation.

## Finished Since3280

3310 registered frozen6937/7 and695 new multiple-cleanup1/1 separately,one independently bounded W6 group59 to60.19:46 formal dispatch satisfied. Prior68910/6912 acceptance not inherited;original686/688/692 and2830 unchanged. The exact source request for695 is W6-AUTOMATION-MULTIPLE-CLEANUP-695,correcting3310 structured metadata spelling only. Current production is not a full dependency closure certification.

3300 native discovery/read-only extraction,startup history-only discovery and direct AO state normalization/writeback3/3,strict sole-root noEmit0/1358. Registered3310,three W5 names322 to325. Snapshot37 source/package/test files196100 bytes. No migration-byte-preservation/cross-process/scheduler inference.

3320 standalone a0/2 retained with one fixture typing diagnostic;b0/2 strict types0/1488. Original first apply red retained and b confirms same native fallback ownership failure. Event b refines the contract to explicit bundle.stop rather than requiring apply completion itself to drain. Exact gate observations show stopped=true while original submit/close or event appends remain held;after release all operations and native appends settle.3330 records W5-AO-22 plus standalone AO10 coverage supplement. Full Gateway/router shutdown unproved.

3340 native Cron manager history0/1,strict types0/1355;3350 records W5-CR-15. Loaded project history appended in completion order yields limit3[00:30,00:20,00:10] versus limit1[00:20]. No effect or history rewrite.0715's original sorted-input acceptance remains bounded. No production repair.

Counts:325 selected W5 green names,60 independently bounded W6 repair groups,provider sends10. Original historical41 first-red assertions31 findings stay as that checkpoint;this continuation separately adds3 valid boundary counterexamples and2 new findings(AO22/CR15),with standalone event coverage related to existing AO10. Do not silently relabel historical totals or original67/1096. Current ledger has${runs.length} unique runs/531 clauses before this metadata-only checkpoint. No synthetic aggregate suite.

## Exact Completed Candidates Pending W4

3300 request W5-3310-STORAGE-3300: /Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-storage-boundaries-a/{candidate.json,receipt.json,test.log};test tests/nonfrontend-conformance/W5-automation-storage-boundaries-3300.spec.ts;3 exact names,report reviews/storage-boundaries-3310.md. This is the only new green candidate added by this continuation.

Existing actual-provider candidates remain separately pending based on current W5 queue and W4 receipt search:no new send needed.2540 Cron:/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-cron-gateway-real-provider-a/candidate.json,report reviews/cron-gateway-real-provider-2540.md.2570 AO:/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-gateway-real-provider-b/candidate.json,report reviews/ao-gateway-real-provider-2570.md. Reuse frozen author runs;do not assume review or rerun provider requests.

2920/2950/3030/3060 accepted exact W4 R41 via3160;3000/3110 R42 via3200;3180 R43 via3230. Historical pending rows for those captures do not represent outstanding review. Neither3320 nor3340 is a green candidate;they are original counterexamples requiring unique owner dispatch and independent disposition.

## Owner Requests And Minimum Next Steps

W5-3330-STANDALONE-OWNER: coordinator select one owner for W5-AO-22 admitted fallback apply and AO10 standalone event drain. Exact a/b roots /Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-standalone-3320-{a,b};report reviews/standalone-drain-3330.md. Native createApplyHandler and W6-owned ProjectAutomationBundle boundary must be reconciled without duplicate repairs. Next minimum is review frozen owner delivery against original tests;do not repair production in this continuation. Full Gateway shutdown with original close/router remains a distinct local test only if needed by the owner contract.

W5-3350-CRON-HISTORY-ORDER: coordinator dispatch Cron owner to choose consistent public history ordering and bound semantics. Exact root /Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-history-order-3340-a;report reviews/cron-history-order-3350.md. Next minimum independent review retains the unchanged original red and a sorted-input control;no whole scheduler/provider suite.

Manifest reconciliation remains open:3280 actual Port/class AST inventory has18 implemented control links,12 declared and6 omitted Cron links(runtime listTasks/runTaskNow;manager updateTask/deleteTask/stopTask/runTaskNow). Static omission is not an executed call failure. Coordinator may assign W5 native Cron metadata owner to reconcile complete provided Port declaration with contract module-entity-contract.zh.md:159-174. Minimum local remaining assertion,after inspecting original local-bo evidence,is actual manager/runtime assembly values versus AST-derived public controls;no method behavior rerun or production metadata edit here. AO control inventory is complete for its three controls only,not full owner graph.

Local query/source requirements remain broader than3300/3340:declared source/completeness propagation,retention/watermarks and cold versus process-local semantics. Existing2890 exact Gateway assertions already prove live producer identity,approved projection,foreign project/session isolation,memory_history_process_local and cold unavailable/no resend;2920/3030 prove native durable control/history at separate APIs. Minimum next work is source/contract mapping of those existing public results to UNI06,then execute only uncovered assertions. Contract target cursor/watermarks are explicitly pending(module-entity-contract.zh.md:262-272,341-346);do not invent a production API or claim N/A. Physical teardown after actual close refusal and multi-file atomicity/distributed writers remain unproved;first inspect existing phase cleanup tests and native consumer before selecting a minimal held/failing original-resource case.

## W6 Review Queue

Latest assigned693+695 is DONE bounded3310. No additional frozen W6 independent delivery was found for697. Read next-scope-source-697.md:four original A2A host/adapter names are proposed for W6 next execution,plus distinct remote-commit/lost HTTP acknowledgement;this is a scope/source request,not a stable candidate for W5 to execute or accept. Await coordinator/frozen delivery,avoid current QQ/HTTP changes. No repeat of accepted689/691,693/695,663/668/669 or E01-E03/8/91;E04/E05 accounting untouched.

## Actual Environment And User Decisions

Provider and jinan40 Linux profiles are authorized. Earlier2500/2540/2570 actual model runs and2450/2480 Linux watcher/recovery already exist;no generic authorization blocker. Remaining constrained Linux task profile needs concrete approved executable/rootfs/config from existing execution owner:NodeSandboxPort constrained policy is darwin-only and prior jinan40 PATH lacks nsjail/bwrap. Request W5-2510-LINUX-TASK-SANDBOX-PROFILE names those exact prerequisites;no install/shared service change.2650 provider dual-failure remains W3 repair/W2 rereview per17:04 coordination;W4 has separately accepted2720 consumer,not whole group. Do not rerun simple child or provider tests while no changed frozen prerequisite exists.

Windows USER_EXCLUDED_NOT_TESTED,never PASS/N/A. No new human approval question is pending for these authorized local minimum tests. Required external decisions are coordinator owner dispatch/manifest contract reconciliation and provider sandbox configuration;not generic user permission. Other original cross-owner requests remain open under their corrected owners. Goal completion is unproven and no goal status mutation is made.
`);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-3360-NATURAL-BOUNDARY', status: 'HANDOFF_UPDATED_GOAL_ACTIVE', report: 'reviews/remaining-handoff-3360.md',
    completed_w4_pending: ['W5-3310-STORAGE-3300'], completed_w6: ['W5-3310-W6-WAITERS-693-695'],
    owner_dispatch: ['W5-3330-STANDALONE-OWNER', 'W5-3350-CRON-HISTORY-ORDER'],
    source_only_w6: 'next-scope-source-697;no independent frozen delivery', no_user_permission_blocker: true, cross_chat_message_sent: false },
  { request_id: 'W5-3360-MANIFEST-METADATA-OWNER', status: 'SOURCE_GAP_OWNER_RECONCILIATION_REQUESTED',
    report: 'reviews/automation-manifest-inventory-3280.md', request: 'Coordinator assign native Cron manifest owner to reconcile six omitted provided-method links against existing assembly contract. Static gap only;no production edit or executed method failure claimed.',
    original_behavior_acceptance_preserved: true, cross_chat_message_sent: false, whole_clause_pass: false },
]);
append(join(base, 'changes.jsonl'), [{ ...validation, production: [], report: 'reviews/remaining-handoff-3360.md' }]);
const update = 'Checkpoint3360: focused registration check0:531 clauses/'+runs.length+' unique runs,six exact new receipts,11 attachments,six helper syntax/scoped whitespace checks. Natural-boundary handoff reviews/remaining-handoff-3360.md lists exact3300 W4 candidate,completed693+695,AO22/AO10/CR15 unique owner requests,manifest six-method reconciliation and concrete authorized provider/Linux prerequisites.325 W5/60 W6/provider10;3 continuation boundary reds/2 findings outside historical41/31;original67/1096/2830 retained. No new runner/production/send;goal ACTIVE.';
for (const n of ['status.md', 'handoff.md']) { const f = join(base, n), heading = read(f).split('\n')[0]; replace(f, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
console.log(JSON.stringify(validation));
