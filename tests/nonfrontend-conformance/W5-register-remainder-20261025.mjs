import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = path => readFileSync(path, 'utf8');
const rows = path => read(path).trimEnd().split('\n').map(JSON.parse);
const reports = { query: 'reviews/cron-global-partial-query-20261025.md', stop: 'reviews/cron-stop-failure-current-20261025.md',
  mapping: 'reviews/automation-boundaries-successor-20261025.md', desktop: 'reviews/w6-desktop-stable-reuse-20261025.md' };
const runs = ['cron-global-partial-query-20261025', 'cron-stop-failure-current-20261025'].map((name, i) => {
  const path = join(artifacts, 'W5', name, 'receipt.json'), row = JSON.parse(read(path));
  assert.equal(row.exit_code, i); assert.equal(row.signal, null);
  assert.deepEqual(row.counts, { tests: 2, pass: i === 0 ? 2 : 0, fail: i === 0 ? 0 : 2, cancelled: 0, skipped: 0 });
  assert.deepEqual(row.drift, []); assert.equal(row.focused_types.diagnostics, 0);
  const manifest = JSON.parse(read(row.candidate));
  assert.deepEqual(manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(row.cwd, file)))), []);
  return { ...row, receipt: path, review_report: i === 0 ? reports.query : reports.stop,
    classification: i === 0 ? 'AUTHOR_EXECUTED_BOUNDED_MID_QUERY_REFUSAL' : 'CURRENT_FROZEN_CR13_CLEANUP_COUNTEREXAMPLE' };
});
const original = rows(join(base, 'reviews/automation-boundaries-3900.jsonl'));
assert.equal(original.length, 26);
const clauses = new Map(rows(join(base, 'clauses.jsonl')).map(row => [row.subrequirement_id, row]));
const corrections = {
  TYPES: { evidence: ['reviews/enum-followup-20261024.md', 'reviews/config-lifecycle-rerun-20261024.md'],
    scope: 'Current enum refusal and config parser/loader/store controls are recorded. R59 separately reviewed four Cron schedule migration names;14-case author run is not independent14.',
    remaining: 'Full Module-v2/ACP/version/disconnect compatibility matrix and existing event-authority policies remain.' },
  PROJECTION: { evidence: ['reviews/automation-query-source-map-3580.md', 'reviews/ao-direct-observer-20261024.md'],
    scope: '1510/2890 same-sink/public projection and3380/3440/3570 cursor,eviction,authorization evidence remains bounded. Direct Cron/AO sink containment is separately recorded.',
    remaining: 'No default durable Cron/AO entity query source,declared retention/cross-source watermark or native append-loss query gap.' },
  RUNTIME: { evidence: [reports.stop, 'reviews/command-owner-repair-20261025.md', 'reviews/stable-owner-repair-20261024.md'],
    scope: 'Original Gateway/AgentLoop owns execution Context/Transcript/Request. New input repairs retain admitted identities;their frozen assertions do not certify complete execution ownership.',
    remaining: 'CR13 current frozen cleanup red persists. Physical release,other original lifecycle counterexamples and AO event/recovery policy remain.' },
  EXT: { evidence: ['reviews/cron-gateway-real-provider-2540.md', 'reviews/ao-gateway-real-provider-2570.md'],
    scope: 'Historical real-provider effects remain historical author evidence only;no new external action. R57/R58 local native writer evidence does not certify all provider profiles.',
    remaining: 'Exact nonauthor provider review and constrained Linux/OS/channel/physical resource profiles remain;Windows excluded.' },
  CODE: { evidence: ['reviews/cron-capacity-repair-20261025.md', 'reviews/command-owner-repair-20261025.md', reports.stop],
    scope: 'Recent localized deltas have strict focused checks and retained before-controls. Source ordering of locks and settlement reviewed within original owner files.',
    remaining: 'No full repository style/build signoff,multi-file atomicity or physical cleanup acceptance. Current CR13 red is not erased by unrelated green groups.' },
  'UNI-01': { evidence: ['reviews/cron-capacity-repair-20261025.md', 'reviews/cron-optional-lock-assembly-20261024.md'],
    scope: 'Cron Runtime/Fire/Store and AO Manager/Runtime/Fire/provider responsibilities remain distinct. R57/R58/R59 resolve writer-topology pending prose within same-host native scope.',
    remaining: 'Execution owner still owns physical effect/cancel/release;AO event receipt/gap policy and optional execution-lock capability declaration remain.' },
  'UNI-02': { evidence: ['reviews/automation-query-source-map-3580.md', 'reviews/ao-direct-observer-20261024.md'],
    scope: 'Shared live sink,original producer identities and direct synchronous observer refusal are bounded evidence;AO settled outcome reflects Gateway classification.',
    remaining: 'Live record is not durable commit confirmation. Durable event sequence,receipt and watermark mapping remain undeclared.' },
  'UNI-03': { evidence: ['reviews/cron-capacity-repair-20261025.md', 'reviews/ao-native-partial-4500.md', 'reviews/stable-owner-repair-20261024.md'],
    scope: 'R57 proves process CAS winner/conflict;R58 adds live-owner and migration schedules;R59 supplies three separate stable groups. AO same-process queue admission repair is separate from cross-process ownership.',
    remaining: 'Mixed old writers,cross-host/network FS,power-loss,multi-file transaction,AO partial-tail/index recovery and native event acknowledgement policies remain.' },
  'UNI-04': { evidence: ['reviews/cron-optional-lock-assembly-20261024.md', 'reviews/automation-config-watch-3110.md', 'reviews/ao-config-watch-3180.md'],
    scope: 'Native manager/provider selection and owned watcher replacement have bounded original evidence. Optional execution lock is consumed by native Fire but not listed in Runtime store manifest methods.',
    remaining: 'Full pre-factory graph/cycle/capability/version authority and all physical watcher/provider profiles remain original/shared owner obligations.' },
  'UNI-05': { evidence: ['reviews/command-owner-repair-20261025.md', 'reviews/stable-owner-repair-20261024.md'],
    scope: 'Admitted task/revision/stop/apply identities now have exact frozen original-counterexample successors. Cron cross-process expectedRevision is independently bounded by R57,not still an undecided topology.',
    remaining: 'Business eventId/child identity alone does not prove durable sequence/receipt/watermark or all operation/attempt linkage.' },
  'UNI-06': { evidence: [reports.query, 'reviews/cron-query-refusal-20261024.md', 'reviews/cron-global-query-input-20261024.md', 'reviews/automation-query-source-map-3580.md'],
    scope: 'New second-project task/history Error/undefined refusal2/2 preserves error,stops third-project reads and allows explicit full retry. Prior first-project and mutable-input scopes remain separate.',
    remaining: 'No atomic cross-project snapshot,query cancellation/drain policy,all wire compatibility or durable entity query completeness.' },
  'UNI-07': { evidence: [reports.stop, 'reviews/cron-capacity-repair-20261025.md', 'reviews/command-owner-repair-20261025.md'],
    scope: 'Pending native claim capacity and held stop drains have separate frozen4/4;new command ownership12/12. R57/R58 task/root locks replace historical unresolved writer prose.',
    remaining: 'CR13 current settled run failure retains session override and no close. AO dead-owner recovery,event-loss and physical cleanup remain;do not clear another live writer on that basis.' },
  'UNI-08': { evidence: [reports.query, reports.stop, 'reviews/ao-direct-observer-20261024.md', 'reviews/native-flush-refusal-3740.md'],
    scope: 'Named native/query/observer/flush controls establish only their assertions;current red and green groups are recorded independently.',
    remaining: 'Durable query,AO native event-loss/recovery,physical profiles,exact pending W4 repairs and old original residuals preclude whole-clause acceptance.' },
};
const mapping = original.map(row => {
  for (const item of row.exact_requirements) assert.equal(clauses.get(item.id)?.requirement, item.requirement);
  const suffix = row.parent_id.split('/')[1], correction = corrections[suffix]; assert.ok(correction);
  for (const path of correction.evidence) if (!Object.values(reports).includes(path)) assert.ok(existsSync(join(base, path)), path);
  const anchors = row.current_source_anchors.map(anchor => {
    const lines = read(join(cwd, anchor.path)).split('\n'), at = lines.findIndex(line => line.includes(anchor.text));
    assert.ok(at >= 0, anchor.path + ':' + anchor.text);
    return { ...anchor, line: at + 1, kind: 'LOCATED_CURRENT_SOURCE_ANCHOR_NOT_BEHAVIOR_PROOF' };
  });
  return { parent_id: row.parent_id, exact_requirements: row.exact_requirements,
    original_mapping: 'reviews/automation-boundaries-3900.jsonl#' + row.parent_id,
    current_source_anchors: anchors, ...correction, original_reds_preserved: true,
    whole_dependency_closure_accepted: false, whole_clause_pass: false };
});
assert.equal(mapping.flatMap(row => row.exact_requirements).length, 78);
const desktopFiles = ['apps/desktop/src/main.ts', 'tests/nonfrontend-conformance/W6-remediation-desktop-readiness-stop.spec.mjs'];
const desktopComparisons = desktopFiles.map(file => ({ file, comparisons: ['W6/remediation/repair03',
  'W5/private-review-5000/defect-review-1209-candidate', 'W5/r0503-w6-desktop-a'].map(root => {
  const path = join(artifacts, root, file); assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(path)));
  return { path, current_equal: true };
}) }));
const desktopReceiptPath = join(artifacts, 'W5/r0503-w6-desktop-a/receipt.json');
const desktopReceipt = JSON.parse(read(desktopReceiptPath)); assert.equal(desktopReceipt.exit_code, 0);
assert.ok(read(desktopReceipt.artifact).includes('ok 1 - W6 desktop readiness stops connection polling when the managed process exits'));
const w6 = { status: 'INDEPENDENT_BOUNDED_ORIGINAL_DEFECT_REUSE', id: 'W6-DESK-01', comparisons: desktopComparisons,
  reused_receipt: desktopReceiptPath, new_behavior_runs: 0, w6_writes: 0, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, items) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + items.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-global-partial-query-20261025.json'), JSON.stringify({ run: runs[0], production_writes: 0, whole_clause_pass: false }, null, 2));
add(join(base, reports.query), `# Global Query Mid-Read Refusal

New bounded2/2 exit0,cancel/skip0;809 frozen inputs drift0,strict0/1358. Receipt:${runs[0].receipt}. Existing query-refusal20261024 global case fails the first project;global-input20261024 tests selection/limit,not partial accumulation. This new fixture loads three native projects with real history,reads project0 fully,then makes project1 task/history read reject Error or undefined. Exact rejection survives,no project2 read,no automatic retry or partial success. Explicit retry after restoring original methods returns newest run2 at original global limit1. Native history bytes/mtime and Gateway effects0 remain unchanged through stop.

Controlled pre-read Port refusals,not filesystem EIO/disk corruption. No concurrent-write atomic snapshot,query cancellation/drain,wire transport or durable entity-source acceptance. Windows USER_EXCLUDED_NOT_TESTED;no production edits;whole_clause_pass=false.
`);
add(join(base, 'reviews/cron-stop-failure-current-20261025.json'), JSON.stringify({ run: runs[1], defect_id: 'W5-CR-13',
  disposition: 'CURRENT_FROZEN_COUNTEREXAMPLE_HISTORICAL_R30_RETAINED', production_writes: 0, whole_clause_pass: false }, null, 2));
add(join(base, reports.stop), `# Current CR13 Cleanup Counterexample

Two exact original1140 assertions executed after recent command/capacity repairs:0/2 exit1,cancel/skip0,809 frozen inputs drift0,strict0/1357. Receipt:${runs[1].receipt}. Both reach intended retained-override assertions after original fire failure settlement and preserved error aggregation. First records cold status running,active0,overrideRetained true,closes[]. Simultaneous scheduler undefined plus fire AggregateError ordering also survives before cleanup assertion fails. Original test unchanged;the already-green admitted-create control is not rerun.

Why this run:prior20261024 current-worktree1/3 red had no captured candidate,while Runtime subsequently changed. This run creates exact immutable source correspondence rather than assuming the old red applies to current bytes. Historical d3/3 and W4 R30 independently bounded acceptance stay preserved for that historical candidate. Current finishStop takes the native task lock,re-reads current record,and calls releaseTaskSession only when status is not running. After appendRun refusal the task remains running even though Fire has removed active ownership,so local override cleanup is skipped. Native live-other-writer protection remains required;do not infer it may be removed wholesale.

Ledger current disposition is reopened for this reproduced cleanup branch only;historical repair/independent fields remain. No new finding ID or original67/1096 recount. Original owner repair/current W4 disposition required under separate authorization;this evidence-only continuation makes no production change. Controlled local Gateway and native Port refusal,no physical process release or all cross-process failure schedules. Whole clause false;Windows USER_EXCLUDED_NOT_TESTED.
`);
add(join(base, 'reviews/automation-boundaries-successor-20261025.jsonl'), mapping.map(JSON.stringify).join('\n'));
add(join(base, reports.mapping), `# Automation Noncore Remainder Successor

26 parents/78 exact requirement texts matched to current clauses and their26 current source anchors. This supplements core12/36;no whole-clause acceptance or local-exhaustion claim. Source anchors are location evidence,not behavior tests. Per-parent scope/evidence/residuals in automation-boundaries-successor-20261025.jsonl supersede stale3900 descriptions only within stated scope.

Cron writer is user-decided and formally bounded independently by R57/R58/R59;its old unresolved-topology text is historical. New CR19/20–23/AO25 and earlier CR24/AO26–29 repairs remain author-fixed pending exact W4 review. Current frozen CR13 cleanup0/2 is now explicit,not hidden behind historical R30 green. New global partial-query2/2 adds second-project refusal;first-project refusal and query-input snapshots are distinct old groups. Existing enum/config/schedule,shared sink,pagination,authorization and flush controls remain reused,not rerun or relabeled universal completeness.

Remaining owner requirements:durable Cron/AO shared entity sources,retention/watermarks,native event-loss acknowledgement/query-gap contract,AO dead-owner recovery,physical resource profiles,full pre-factory assembly graph and optional native execution-lock capability declaration. AO30 linked-plan missing-ack interpretation remains pending. No default native durable automation source was found in inspected createLocalGateway source resolver;session/live/optional runtime-trace/model-stats sources are distinct. Native JSON/history bytes do not certify shared-query completeness. Cron multi-file atomicity and cross-host/old-writer/power-loss profiles are not accepted by bounded same-host CAS results.

W6 DESK01 selected source and fixture equal repair03,private1209,and prior W5 native-VM candidate;reuse original1/1 only. SDK02 hello cleanup was already source-reconciled in w6-retained-three-deltas-independent-20261024.md;current transport diff still only stream abandonment and embedded unchanged,no new review/run credit. QQ/HTTP avoided. No production/W6/cross-chat writes. Original67/1096;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(base, 'reviews/w6-desktop-stable-reuse-20261025.json'), JSON.stringify(w6, null, 2));
add(join(base, reports.desktop), `# Stable DESK01 Original Evidence Reuse

Current desktop main.ts and unchanged original remediation fixture are byte-equal to repair03,private1209,and W5 r0503-w6-desktop-a. Reused exact receipt:${desktopReceiptPath},1/1 exit0. No new behavior run. Source wrapper settles once,aborts its exact controller,unregisters managed-exit;probe finish clears timer,destroys current socket and removes abort listener. Delayed original callback sees settled/aborted and starts no new connection. Original first-red preserved.

The original VM fixture injects socket,timer and child-event behavior;its clearTimeout is a no-op and it directly invokes the saved timer callback after exit. It proves no extra connection after terminal managed exit,not actual timer-queue removal or physical OS/Electron process release. No installed desktop,real network/child process or Windows execution. Full-source equality is only these two files,not a rebuilt desktop closure. SDK02 was already reconciled in the retained-three-deltas report and is not counted again here. W6 author state unchanged,no actionable new issue in inspected region;whole_clause_pass=false.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-GLOBAL-PARTIAL-QUERY-20261025', report: reports.query, status: 'AUTHOR_BOUNDED_EVIDENCE', receipt: runs[0].receipt, whole_clause_pass: false },
  { request_id: 'W5-CR13-CURRENT-FROZEN-20261025', report: reports.stop, status: 'CURRENT_AUTHOR_COUNTEREXAMPLE_REPAIR_REQUIRED', receipt: runs[1].receipt, request: 'Consume exact current two cleanup reds without erasing historical d/R30. Native live-owner safety must remain;no production fix in this continuation.', whole_clause_pass: false },
  { request_id: 'W5-AUTOMATION-NONCORE-SUCCESSOR-20261025', report: reports.mapping, status: 'CURRENT_26_PARENT_78_TEXT_RECONCILIATION', whole_clause_pass: false },
  { request_id: 'W5-W6-DESK01-STABLE-REUSE-20261025', report: reports.desktop, status: w6.status, whole_clause_pass: false },
]);
const defectPath = join(base, 'defects.jsonl');
for (const line of read(defectPath).trimEnd().split('\n')) {
  const row = JSON.parse(line); if (row.id !== 'W5-CR-13') continue;
  row.status = 'CURRENT_AUTHOR_COUNTEREXAMPLE_REOPENED_CLEANUP_BRANCH';
  row.current_frozen_20261025 = { report: reports.stop, receipt: runs[1].receipt, candidate: runs[1].candidate,
    counts: runs[1].counts, focused_types: runs[1].focused_types, original_test_unchanged: true,
    historical_d_R30_preserved: true, whole_clause_pass: false };
  replace(defectPath, line, JSON.stringify(row));
}
const clausePath = join(base, 'clauses.jsonl');
for (const line of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  const parent = row.subrequirement_id.split('/').slice(0, 2).join('/');
  if (mapping.some(item => item.parent_id === parent)) {
    row.automation_noncore_successor_20261025 = { report: reports.mapping, exact_mapping: 'reviews/automation-boundaries-successor-20261025.jsonl#' + parent, whole_clause_pass: false };
  } else if (['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.current_cr13_20261025 = { report: reports.stop, receipt: runs[1].receipt, whole_clause_pass: false };
  } else continue;
  replace(clausePath, line, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 remainder checkpoint:new global second-project refusal2/2 strict0/1358,current frozen CR13 cleanup0/2 strict0/1357,each809 inputs drift0;original reds/d/R30 retained.26 noncore parents/78 texts+26 anchors reconciled;R57/R58/R59 delivered,11 recent repairs pending exact W4. DESK01 two files equal three retained candidates,original1/1 reused,no rerun.848 runs/352 queue/71 raw defects/531 clauses;original67/1096;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
