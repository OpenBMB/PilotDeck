import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8');
const names = ['cron-list-input-20261024', 'cron-list-input-20261024-b', 'cron-list-input-20261024-c', 'ao-plan-concurrent-queue-20261024'];
const runs = names.map((name, i) => {
  const path = join(artifacts, name, 'receipt.json'), r = JSON.parse(read(path));
  assert.equal(r.exit_code, 1); assert.equal(r.signal, null); assert.deepEqual(r.drift, []);
  assert.deepEqual(r.counts, { tests: i === 3 ? 1 : 3, pass: i === 1 || i === 2 ? 1 : 0,
    fail: i === 3 ? 1 : i === 0 ? 3 : 2, cancelled: 0, skipped: 0 });
  const manifest = JSON.parse(read(r.candidate));
  const drift = manifest.files.filter(f => !readFileSync(join(cwd, f)).equals(readFileSync(join(r.cwd, f))));
  assert.deepEqual(drift, i < 2 ? ['tests/nonfrontend-conformance/W5-cron-list-input-20261024.spec.ts'] : []);
  return { ...r, receipt: path, current_drift_at_registration: drift,
    classification: i === 0 ? 'RETAINED_FIXTURE_COMPARISON_FAILURE_TARGET_NOT_REACHED' : 'AUTHOR_EXECUTED_SUPPLEMENTAL_COUNTEREXAMPLE' };
});
const report = 'reviews/query-queue-boundaries-20261024.md';
const types = { roots: ['tests/nonfrontend-conformance/W5-cron-list-input-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-ao-plan-lifecycle-20261024.spec.ts'], diagnostics: 0, sources: 1365,
  noEmit: true, scope: 'Exactly two current test roots with existing SDK source path mapping' };
const common = { status: 'OPEN_AUTHOR_COUNTEREXAMPLE', supplemental: true, production_repair: false,
  original_global_findings_denominator_unchanged: true, report, focused_types: types, whole_clause_pass: false };
const findings = [
  { ...common, id: 'W5-CR-24', canonical_id: 'W5-CR-24', priority: 2,
    owner: 'Original Cron command/query owner; W4 independent review pending',
    summary: 'Cron public Runtime and Manager list retain caller query input through asynchronous storage reads; later includeHistory or limit changes the admitted result.',
    source: ['src/cron/runtime/CronRuntime.ts:354', 'src/cron/runtime/CronManager.ts:147', 'src/cron/tool/CronListTool.ts:22'],
    test: types.roots[0], receipts: [runs[1].receipt, runs[2].receipt],
    proven: 'Native task-read barrier holds after original records are read. Admitted includeHistory=true/limit1 becomes false/0: direct Runtime and scoped Manager omit recentRuns. With includeHistory left true and only limit changed to0,both return[]. Actual cron_list copies scalar query synchronously and returns original run-2 in both controls. Each selected3-case run1/3 exit1;task/history bytes unchanged,turns0,seed closes1 and query owner no additional close.',
    remaining: 'Local same-reference API input only; no wire mutation,foreign project data,persistence corruption or CAS failure. Global manager history path not executed by this finding. First0/3 fixture failure is not target evidence.' },
  { ...common, id: 'W5-AO-28', canonical_id: 'W5-AO-28', priority: 1,
    owner: 'DiscoveryPlanService W5 owner; no production repair in this supplement; W4 independent review pending',
    summary: 'Concurrent native DiscoveryPlanService queueCycleApply callers both pass the active guard and publish distinct applying tokens for one original cycle.',
    source: ['src/always-on/web/DiscoveryPlanService.ts:449', 'src/always-on/web/DiscoveryPlanService.ts:476', 'src/always-on/storage/WorkCycleStore.ts:196'],
    test: types.roots[1], receipt: runs[3].receipt,
    proven: 'After fixture setup,two original native readIndex calls delegate first and wait until both have read the same active cycle. All subsequent native read/write calls execute normally. Both public queue promises fulfill and append2 queued cycle-apply events with distinct tokens. Cold cycle is applying,linked plan completed,disposal/clear0. Assertion at-most-one accepted transition fails0/1 exit1. Prototype wrapper restored in finally and both calls terminal before red.',
    remaining: 'One process/two callers and controlled event sink; no real gateway apply/model/workspace effect or cross-process claim. Native mutation queue serializes writes but updateStatus unconditionally repeats applying; store single-write integrity is not an atomic state admission guarantee.' },
];
for (const row of read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse)) {
  assert.ok(!findings.some(f => f.id === row.id));
}
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, report), `# Query Input And Queue Admission Supplements

New supplemental W5-CR-24 and W5-AO-28. Cron query selection1/3 and isolated limit1/3;AO concurrent queue0/1,all exit1/cancel0/skip0. Two-root strict0 diagnostics/1365 sources. No production or W6 edits. Original67 issue and1096 accounting denominators remain unchanged;raw local defect rows now69 are not a replacement denominator.

Reuse before execution:original Cron0705/0715,1470 and repaired3470 named assertions cover cold/append/global started-order/zero limit/project scope,not a mutable input held across a native read. Runtime update CR16 and actual scalar-copy query tool are separate. Existing AO native service6/6 and lifecycle3/3 prove sequential applying refusal/retry/idempotent finalize;they do not serialize two active reads. AO07 is discovery-plan rerun claiming,not this Web plan cycle queue transition. AO15 concerns disappearing cycle acknowledgement,not two valid callers.

CR24:two original native histories and one original task,without scheduling/start. A delegated native task read is held after reading. Caller mutates includeHistory=true/limit1 to false/0. Runtime and scoped Manager omit recentRuns;actual cron_list retains original run-2. Successor changes only limit to0 while includeHistory remains true:Runtime and Manager return[],actual tool returns run-2. Native task/history bytes stay unchanged;submit/abort0,one seed-session close and no extra query-owner close. This is an admitted-query selection boundary,not persistence/CAS corruption or serialized wire input mutation. Global Manager path is not asserted here.

First${runs[0].receipt}0/3 failed the test's comparison against the in-memory create return because native normalization adds an own optional lastRunId field. Target assertions were not reached. Preserved successor-b compares against an original native task read and reaches the two intended selection reds plus passing tool control. Successor-c adds isolated limit mutation and runs only those three new names. Earlier candidate tests remain unchanged;current test adds those cases. Production source inputs match all candidates. No failed fixture is promoted into a product finding.

AO28:${runs[3].receipt}0/1. Both public queue calls use the original native WorkCycleStore.readIndex,held only after each has actually read active. No fabricated records or overridden update is used. Native per-index mutation tail serializes both updateStatus writes,but does not recheck expected active status. Both calls fulfill,each generates a different token and queued event;the cold durable cycle is applying and plan remains completed. Both operations finish and prototype observer restores before the intended admission-count red. No physical apply or downstream duplicate effect was executed. The result directly contradicts at-most-one queue admission for the same active transition within one process;it does not establish cross-process safety.

DiscoveryPlanService.ts ownership remains W5 per prior delegation. This supplement makes no production change under the active evidence-only instruction and does not alter AO26/AO27 frozen repair or pending W4 review. Cron command-owner disposition and W4 independent exact review remain queued locally. No cross-chat send,external permissions,new full suite or E04/E05 recount. Dependencies borrowed read-only;Windows USER_EXCLUDED_NOT_TESTED;parent acceptance0;whole_clause_pass=false.
`);
add(join(base, 'reviews/query-queue-boundaries-20261024.json'), JSON.stringify({ findings, runs, focused_types: types,
  original_issue_denominator: 67, original_accounting_denominator: 1096, denominators_changed: false,
  production_writes: 0, w6_writes: 0, whole_clause_pass: false }, null, 2));
append(join(base, 'runs.jsonl'), runs.map(r => ({ ...r, review_report: report })));
append(join(base, 'defects.jsonl'), findings);
append(join(base, 'coordination-requests.jsonl'), findings.map(f => ({ request_id: f.id + '-20261024',
  finding: f.id, status: f.status, report, receipts: f.receipts ?? [f.receipt],
  request: 'Preserve supplemental counterexample and original denominators;route exact source/behavior to original owner and W4. No production change made.',
  cross_chat_message_sent: false, whole_clause_pass: false })));
const supplementalPath = join(base, 'reviews/supplemental-findings-20261024.json');
const beforeSupplemental = read(supplementalPath).trimEnd(), supplemental = JSON.parse(beforeSupplemental);
supplemental.findings.push(...findings.map(f => f.id)); supplemental.raw_defects_jsonl_rows = 69;
replace(supplementalPath, beforeSupplemental, JSON.stringify(supplemental, null, 2));
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line), id = row.subrequirement_id;
  if (['cron/CALL/BEHAVIOR', 'cron/PROJECTION/BEHAVIOR', 'cron/CONF/BEHAVIOR',
    'always-on/CALL/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'].includes(id)) {
    row.query_queue_20261024 = { finding: id.startsWith('cron/') ? findings[0].id : findings[1].id,
      report, original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 query/queue checkpoint:new supplemental CR24 native Runtime/Manager query selection and isolated limit each1/3;actual tool2 controls pass,bytes unchanged/effects0. New AO28 concurrent native active reads produce2 fulfilled queue receipts/2 tokens0/1. First query fixture0/3 retained as target-not-reached. Strict two-root0/1365;no production/W6 writes.826 run rows/332 queue rows/69 raw defect rows/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ findings: findings.map(f => f.id), runs: 4, original_denominator: 67 }));
