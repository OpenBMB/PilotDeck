import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8');
const report = 'reviews/ao-direct-observer-20261024.md';
const runs = ['', '-b'].map((suffix, i) => {
  const root = join(artifacts, 'ao-direct-observer-20261024' + suffix), path = join(root, 'receipt.json');
  const r = JSON.parse(read(path));
  assert.equal(r.exit_code, i === 0 ? 1 : 0); assert.equal(r.signal, null); assert.deepEqual(r.drift, []);
  assert.deepEqual(r.counts, { tests: 2, pass: i === 0 ? 0 : 2, fail: i === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.equal(r.focused_types.diagnostics, 0);
  const manifest = JSON.parse(read(r.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(r.cwd, file))));
  assert.deepEqual(drift, i === 0 ? ['tests/nonfrontend-conformance/W5-ao-direct-observer-20261024.spec.ts'] : []);
  return { ...r, run_id: r.run_id + (i === 0 ? '-fixture-a' : '-b'), original_receipt_run_id: r.run_id,
    receipt: path, current_drift_at_registration: drift, review_report: report,
    classification: i === 0 ? 'RETAINED_FIXTURE_WRONG_EVENT_ORDER' : 'AUTHOR_EXECUTED_BOUNDED_DIRECT_OBSERVER' };
});
const defects = read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse);
const openIds = ['W5-CR-19', 'W5-CR-20', 'W5-CR-21', 'W5-CR-22', 'W5-CR-23', 'W5-AO-25'];
assert.ok(openIds.every(id => defects.find(row => row.id === id)?.status === 'OPEN_AUTHOR_COUNTEREXAMPLE'));
const fixedIds = ['W5-CR-24', 'W5-AO-26', 'W5-AO-27', 'W5-AO-28', 'W5-AO-29'];
assert.ok(fixedIds.every(id => defects.find(row => row.id === id)?.status === 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW'));
const priorCore = read(join(base, 'reviews/automation-core-disposition-3770.jsonl')).trimEnd().split('\n').map(JSON.parse);
assert.equal(priorCore.length, 12);
const requirementSources = new Map(read(join(base, 'clauses.jsonl')).trimEnd().split('\n').map(JSON.parse).map(row => [row.subrequirement_id, row]));
for (const row of priorCore) for (const requirement of row.exact_requirements) assert.equal(requirementSources.get(requirement.id)?.requirement, requirement.requirement);
const writerReceipts = ['cron-multiwriter-20261024/local-receipt.json', 'cron-multiwriter-20261024/linux-receipt.json',
  'cron-live-owner-20261024/mac-final/receipt.json', 'cron-live-owner-20261024/linux-receipt.json'].map((file, i) => {
  const r = JSON.parse(read(join(artifacts, file))); assert.equal(r.exit_code, 0);
  assert.deepEqual(r.counts, { tests: i < 2 ? 19 : 23, pass: i < 2 ? 19 : 23, fail: 0, cancelled: 0, skipped: 0 });
  return { receipt: join(artifacts, file), run_id: r.run_id, counts: r.counts, historical_frozen_candidate: r.candidate };
});
for (const name of ['cron-multiwriter-20261024', 'cron-live-owner-20261024']) {
  const v = JSON.parse(read(join(artifacts, name, 'verification.json'))); assert.deepEqual(v.drift, []); assert.deepEqual(v.diagnostics, []);
}
const coreReport = 'reviews/automation-core-successor-20261024.md';
const core = priorCore.map(row => ({ parent_id: row.parent_id, exact_requirements: row.exact_requirements,
  prior_bounded_mapping: 'reviews/automation-core-disposition-3770.jsonl#' + row.parent_id,
  historical_group_ids_preserved: row.remaining_group_ids,
  successor_evidence: row.parent_id.startsWith('cron/')
    ? ['reviews/cron-multiwriter-20261024.md', 'reviews/cron-live-owner-20261024.md',
      'reviews/stable-owner-repair-20261024.md', 'reviews/cron-global-query-input-20261024.md', 'reviews/cron-query-refusal-20261024.md']
    : ['reviews/stable-owner-repair-20261024.md', report, 'reviews/ao-plan-settlement-20261024.md'],
  open_counterexamples: row.parent_id.startsWith('cron/') ? openIds.filter(id => id.startsWith('W5-CR')) : ['W5-AO-25'],
  remaining_owner_contracts: row.remaining_group_ids.filter(id => id !== 'CRON-WRITER-TOPOLOGY'),
  writer_disposition: row.remaining_group_ids.includes('CRON-WRITER-TOPOLOGY')
    ? 'USER_DECIDED_MULTIWRITER_IMPLEMENTED_AUTHOR_FROZEN_W4_REVIEW_PENDING' : undefined,
  source_receipt_limit: 'Selected current boundaries and historical frozen receipts only;no universal full-source equality or whole clause proof.',
  whole_clause_pass: false }));
const summary = { id: 'W5-AUTOMATION-CORE-SUCCESSOR-20261024', report: coreReport,
  status: 'CURRENT_REMAINDER_RECONCILIATION_NOT_COMPLETION', core, writer_receipts: writerReceipts,
  original_issue_denominator: 67, original_accounting_denominator: 1096,
  open_counterexamples: openIds, author_fixed_pending_w4: fixedIds, contract_pending: ['W5-AO-30'],
  next_local_actions: [
    'Continue exact audit of unbound public storage/error/config branches against named evidence;do not rerun successful groups for linkage.',
    'AO plan/cycle native missing-ack policy and durable entity source/watermark/event-loss contracts remain owner decisions.',
    'Cron native optional execution-lock capability manifest remains source declaration gap;default behavior support does not certify full authority graph.',
    'Preserve all six open new counterexamples under current no-production-edit continuation;do not silently convert known reds into environment blockers.',
    'Continue stable W6 original-defect exact source/receipt reuse outside current QQ/HTTP modifications.'
  ],
  local_exhaustion_proven: false, new_behavior_runs_for_core_reconciliation: 0,
  production_writes: 0, w6_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-direct-observer-20261024.json'), JSON.stringify({ runs, new_defects: [],
  covered: 'Direct injected sink Error/undefined on actual standalone native apply phase;success and unknown preserve original result,status,event presence,session close,override removal and lock release. No retry after stop.',
  reuse: '3590 contains downstream failure behind RuntimeEntityStore;0730 contains onTurnEvent/phase-append refusal;Cron direct observer1/1 is another producer. None proves this direct AO record catch.',
  limits: 'Controlled terminal turn,empty snapshot diff,no real model/apply filesystem effect. Best-effort record containment only;no strict deliver acceptance,async sink rejection,dropped-record query completeness or physical provider release.',
  production_writes: 0, w6_writes: 0, whole_clause_pass: false }, null, 2));
add(join(base, report), `# Direct Always-On Observation Refusal

Final group2/2 exit0/cancel0/skip0 at ${runs[1].receipt}.833 frozen inputs,drift0,sole-root strict0 diagnostics/1363 sources. Each completed/result_unknown case executes both original Error and undefined synchronous direct sink refusals. No production changes,new defect or whole-clause acceptance.

Reuse first:3590 uses RuntimeEntityStore which catches downstream emit;0730 tests onTurnEvent and advisory append refusal. This directly injects RuntimeObservationSink into actual standalone apply and reaches RuntimeObservation.record catch. Success returns no error and cold cycle active;unknown returns exact controlled result_unknown error and cold cycle result_unknown. Exactly one correlated always-on.phase.settled record is attempted,with original project/session/child-run ID and confirmed/result_unknown phase. Native phase events contain apply_started plus apply_completed/run_failed respectively. One submit/close,override absent,discovery lock absent. stop settles;late apply refuses before another submit/record/close.

Initial fixture0/2 at ${runs[0].receipt} assumed chronological readEvents order. Actual reader sorts descending by timestamp. Successor changes only phase presence assertion to sorted set;both failed logs remain,no product ordering defect inferred. Raw receipts share original run_id;ledger fixture-a/b suffixes distinguish them explicitly. No real model or workspace changes;controlled terminal facade and empty native snapshot diff. No async sink misuse,strict deliver,downstream durability or complete observation-history acceptance. Windows USER_EXCLUDED_NOT_TESTED;original67/1096 unchanged.
`);
add(join(base, 'reviews/automation-core-successor-20261024.json'), JSON.stringify(summary, null, 2));
add(join(base, coreReport), `# Automation Core Current Remainder

This successor retains3770's12 parents/36 exact requirement texts and verifies each against current clauses.jsonl. It reconciles current dispositions without rewriting original requirements or old reports. No broad suite or new behavior run for this mapping;local exhaustion and whole-clause completion remain unproven. Original67/1096 unchanged.

CRON-WRITER-TOPOLOGY is no longer a pending product choice. User explicitly requires multiple independent Gateway/process writers and cross-process expectedRevision CAS. Frozen storage19/19 macOS/Linux and live-owner23/23 macOS/Linux receipts are verified separately with original zero-drift/type verification. One revision0 winner plus conflict,live-owner preservation,SIGKILL recovery and current-record migration are bounded author evidence;W4 independent review remains pending. Those old candidates are immutable and not claimed current full-tree equal after query snapshots. Current lock code still covers native read/mutate/write and task execution lifetime. Same-host local SQLite filesystem boundary remains;no mixed old writer,cross-host/fsync/Windows proof.

Current author-fixed awaiting W4:CR24 query snapshot,AO26 input status,AO27 read-error preservation,AO28 same-process multi-instance queue admission,AO29 partial finalize retry. Current CR24 scoped6/6 and global2/2 plus query refusal4/4 are distinct bounded groups. AO26/27 prior6/6 and combined AO13/13 retain their own candidates. Direct AO observer2/2 adds record-catch containment only.

Still-open supplemental author counterexamples are CR19 maxConcurrentRuns oversubscription during asynchronous claim;CR20 post-commit create telemetry rejection;CR21 create command mutation;CR22 Manager/update-tool mutation;CR23 Runtime/Manager stop mutation;AO25 standalone/direct apply input mutation. These are local verified product counterexamples,not universal environment blockers. Current continuation prohibits new production edits;their original reports/reds remain in defects.jsonl. AO30 deletion-as-archived-absence versus missing acknowledgement remains contract-pending and separate from repaired AO29.

Remaining concrete owner requirements:durable Cron/AO entity-query sources,retention and cross-source watermarks;native event-loss acknowledgement/query-gap policy;AO dead-owner lock recovery;physical release diagnostics;full pre-factory graph authority;native optional task-execution-lock capability declaration. Existing version/config/watcher/pagination/authorization evidence is not absent. Old3770/3720 writer-pending prose is historical;its other owner/environment limits remain. Twelve parent rows link bounded new reports and preserve original remaining-group IDs. Evidence links do not accept arbitrary input/output,all branch/field combinations or all platforms. No cross-chat send or W6 writes;Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-AO-DIRECT-OBSERVER-20261024', report, receipt: runs[1].receipt,
    status: 'AUTHOR_BOUNDED_EVIDENCE_W4_REVIEW_PENDING', request: 'Review exact direct AO observer containment with original wrong-order fixture retained;no durable history acceptance.', whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: summary.id, report: coreReport, status: summary.status,
    request: 'Consume current automation remainder map;writer decision resolved and implemented pending W4,other explicit reds/contracts remain open.', whole_clause_pass: false, cross_chat_message_sent: false }
]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['always-on/CALL/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.direct_observer_20261024 = { report, receipt: runs[1].receipt, counts: '2/2 exit0', limits: 'Synchronous best-effort direct sink only', whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 AO observer/core checkpoint:direct native standalone apply observer Error/undefined success+unknown2/2,833 inputs drift0 strict0/1363;initial wrong event-order fixture0/2 retained.12 core parents/36 requirements reconciled;Cron writer decision implemented with frozen19/19+23/23 macOS/Linux,W4 pending;CR19-23/AO25 remain author reds,AO30 contract pending.840 runs/346 queue/71 raw defects/531 clauses;original67/1096 unchanged;no production/W6 edits;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
