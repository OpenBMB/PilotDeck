import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/stable-owner-repair-20261024';
const read = path => readFileSync(path, 'utf8');
const names = ['queue-before', 'ao', 'ao-b', 'cron'];
const runs = names.map((name, index) => {
  const path = join(root, name, 'receipt.json'), r = JSON.parse(read(path));
  assert.equal(r.exit_code, index < 2 ? 1 : 0); assert.equal(r.signal, null);
  assert.deepEqual(r.counts, { tests: [1, 15, 13, 6][index], pass: [0, 13, 13, 6][index],
    fail: [1, 2, 0, 0][index], cancelled: 0, skipped: 0 });
  assert.deepEqual(r.drift, index === 0 ? ['src/always-on/web/DiscoveryPlanService.ts'] : []);
  const manifest = JSON.parse(read(r.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(r.cwd, file))));
  assert.deepEqual(drift, r.drift);
  return { ...r, receipt: path, review_report: 'reviews/stable-owner-repair-20261024.md',
    registration_classification: index === 0 ? 'RETAINED_BEFORE_REPAIR_COUNTEREXAMPLE'
      : index === 1 ? 'RETAINED_SELECTOR_OVERREACH_WITH_TWO_CONTRACT_PENDING_REDS'
        : 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW' };
});
const types = JSON.parse(read(join(root, 'types/receipt.json')));
assert.equal(types.diagnostics, 0); assert.deepEqual(types.drift, []);
const production = ['src/always-on/web/DiscoveryPlanService.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'];
const diffs = production.map(file => {
  const result = spawnSync('diff', ['-u', '--label', 'before/' + file, '--label', 'after/' + file,
    join(root, 'before', file), join(cwd, file)], { encoding: 'utf8' });
  assert.equal(result.status, 1); return result.stdout;
});
writeFileSync(join(root, 'delta.patch'), diffs.join(''));
const report = 'reviews/stable-owner-repair-20261024.md';
const ids = ['W5-CR-24', 'W5-AO-28', 'W5-AO-29'];
const repair = { status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW', report,
  authority: 'Coordinator latest23:25 delegation: prioritize confirmed same-owner minimal repairs; original R4/R5/R6 authorization retained',
  production, before: join(root, 'before'), delta: join(root, 'delta.patch'),
  ao_candidate: runs[2].candidate, ao_receipt: runs[2].receipt,
  cron_candidate: runs[3].candidate, cron_receipt: runs[3].receipt,
  types_receipt: join(root, 'types/receipt.json'), focused_types: types,
  original_reds_preserved: true, contract_pending: ['W5-AO-30'],
  whole_clause_pass: false, independent_acceptance: false };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/stable-owner-repair-20261024.json'), JSON.stringify({ ...repair, findings: ids, runs,
  original_issue_denominator: 67, original_accounting_denominator: 1096, denominators_changed: false,
  w6_writes: 0, cross_chat_message_sent: false }, null, 2));
add(join(base, report), `# Stable Owner Repair Delivery

CR24, AO28 and AO29 are AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW under the coordinator's latest23:25 same-owner repair delegation. Production owners are only CronRuntime.ts, CronManager.ts and DiscoveryPlanService.ts. Before sources and delta.patch: ${root}. Original67/1096 unchanged; whole_clause_pass=false. Original supplemental reds remain immutable.

CR24: Runtime snapshots includeHistory/limit before native task read. Manager snapshots projectKey/includeHistory/limit before runtime resolution and reuses that command in scoped/global paths. Existing global sort/Infinity behavior is preserved. Original selection and isolated-limit receipts each1/3 exit1 map to the unchanged six-case fixture at ${runs[3].receipt}:6/6 exit0,604 frozen inputs,drift0. Runtime/Manager/tool each retain original run-2,task/history bytes unchanged,turns0,seed close1. Global path is source-reviewed only in this successor.

AO28: module-level per-project-directory/cycle promise queue orders admission across independent service instances. Guard, native applying commit and event publication share that queue. Rejection drains the queue without replay;cleanup deletes only its own tail. Original concurrent-queue0/1 retained. Successor fixture holds the first actual native read without requiring two reads to enter the serialized region. It uses two separate service instances. The exact same successor fixture against saved before source still reproduces two fulfilled calls/two tokens0/1 at ${runs[0].receipt};after repair one fulfills and one rejects INVALID_STATE with one token. This is one-process admission only,not cross-process Always-On locking or archive/finalize serialization.

AO29: applied terminal status no longer prevents a completed explicit retry from archiving remaining linked plans. Native cycle transition and workspace disposal run only during applying;successful duplicate after fully settled completion remains byte-stable with no repeated cleanup. Original partial retry1/2 exit1 maps to final AO13/13 at ${runs[2].receipt}. Error and undefined original plan-write refusals remain exact;retry archives the linked plan with disposal1/clear1. Archive control remains disposal2/clear1. No automatic replay or physical workspace effect claim. AO30 deletion-as-archived-absence versus missing-ack uncertainty remains CONTRACT_PENDING;no policy change made.

AO26/AO27 prior delivery remains ${join(base, 'reviews/ao-plan-service-repair-20261024.md')}:577 frozen inputs6/6 exit0. Both repaired behaviors and added controls also pass in this combined current AO13/13 candidate,578 frozen inputs. Do not replace the prior original2/4 failures or claim W4 acceptance.

One initial combined run accidentally included AO30 because an unanchored negative lookahead matched an empty suffix;it records13 pass/2 contract-pending fail at ${runs[1].receipt}. Positive explicit selectors produce final13/13 with fail/cancel/skip0;the failed selection artifact is retained. The first inline types attempt lacked type-only dependencies in the historical behavior manifest (AO23 diagnostics, Cron missing tsconfig);those raw outputs are not product failures. No green behavior rerun was needed for type repair. A separate frozen three-root dependency closure805 inputs checks0 diagnostics/1366 sources at ${repair.types_receipt},drift0 and behavior candidates unchanged. Borrowed node_modules bytes are not independently frozen.

Native Cron multiwriter requirement is explicit:multiple independent Gateway/process writers sharing pilotHome/project must use cross-process expectedRevision CAS. Existing cron-multiwriter-20261024 and cron-live-owner-20261024 final macOS/Linux evidence remains separate and pending independent review;this query repair does not replace that support. No old CAS greens rerun.

W4 exact review is queued locally;no cross-chat message,W6 code write,platform ack or production-effect acceptance. W6 saved-channel receipts remain historical binding evidence only. Windows USER_EXCLUDED_NOT_TESTED. Parent/global acceptance0;goal ACTIVE.
`);
const defects = join(base, 'defects.jsonl');
for (const line of read(defects).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (ids.includes(row.id)) {
    row.status = repair.status; row.production_repair = true; row.repair_authorized = true;
    row.stable_owner_repair_20261024 = { ...repair, production: row.id === 'W5-CR-24' ? production.slice(1) : production.slice(0, 1) };
    replace(defects, line, JSON.stringify(row));
  } else if (['W5-AO-26', 'W5-AO-27'].includes(row.id)) {
    row.stable_owner_successor_20261024 = { report, receipt: runs[2].receipt, counts: '13/13 exit0', whole_clause_pass: false };
    replace(defects, line, JSON.stringify(row));
  }
}
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), ids.map(id => ({ request_id: id + '-STABLE-REPAIR-20261024',
  finding: id, status: repair.status, report,
  request: 'W4 independently review exact frozen successor and before/red mapping within listed owner files;AO30 stays contract-pending.',
  receipt: id === 'W5-CR-24' ? runs[3].receipt : runs[2].receipt, cross_chat_message_sent: false, whole_clause_pass: false })));
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.plan_service_20261024 || row.query_queue_20261024) {
    row.stable_owner_repair_20261024 = { report, findings: ids, status: repair.status,
      ao_receipt: runs[2].receipt, cron_receipt: runs[3].receipt, contract_pending: ['W5-AO-30'], whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 stable-owner repair checkpoint:authorized CR24 input snapshots,AO28 same-process multi-instance queue admission,andAO29 partial finalize explicit retry repaired. Frozen AO13/13 andCron6/6 exit0,drift0;separate frozen three-root types0/1366. Before-control0/1 and initial AO selector13/15 retained. AO26/AO27 prior6/6 explicitly delivered,current combined controls pass;AO30 contract pending.834 runs/340 queue/71 raw defects/531 clauses;original67/1096 unchanged;W4 exact review pending;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ findings: ids, status: repair.status, runs: 4 }));
