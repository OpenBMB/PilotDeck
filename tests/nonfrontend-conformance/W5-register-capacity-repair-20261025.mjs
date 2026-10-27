import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-capacity-repair-20261024';
const read = path => readFileSync(path, 'utf8');
const report = 'reviews/cron-capacity-repair-20261025.md';
const runs = ['', 'final', 'before-control'].map((mode, i) => {
  const path = join(root, mode, 'receipt.json'), row = JSON.parse(read(path));
  assert.equal(row.exit_code, i === 1 ? 0 : 1);
  assert.deepEqual(row.counts, { tests: i === 2 ? 1 : 4, pass: i === 0 ? 3 : i === 1 ? 4 : 0,
    fail: i === 1 ? 0 : 1, cancelled: 0, skipped: 0 });
  return { ...row, run_id: 'W5-CRON-CAPACITY-REPAIR-20261025-' + (mode || 'fixture-a'),
    original_receipt_run_id: row.run_id, receipt: path, review_report: report,
    registration_classification: i === 0 ? 'RETAINED_FIXTURE_PROVIDER_RETURN_SHAPE' : row.classification };
});
const final = JSON.parse(read(runs[1].candidate));
assert.deepEqual(final.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(final.candidate, file)))), []);
assert.equal(runs[1].focused_types.diagnostics, 0);
const owners = ['src/cron/runtime/CronFire.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'];
const diffs = owners.map(file => {
  const result = spawnSync('diff', ['-u', '--label', 'before/' + file, '--label', 'after/' + file,
    join(root, 'before', file), join(final.candidate, file)], { encoding: 'utf8' });
  assert.equal(result.status, 1); return result.stdout;
}).join('');
const w4Reports = ['cron-multiwriter-review-1446', 'cron-live-owner-review-1636', 'followup-stable-review-1847'];
const w4 = w4Reports.map(name => {
  const path = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5', name + '.json');
  return { path, ...JSON.parse(read(path)) };
});
assert.equal(w4[1].status, 'INDEPENDENTLY_VERIFIED_NATIVE_LIVE_OWNER_REPAIR_BOUNDED');
let patch = '*** Begin Patch\n';
function add(path, content) {
  assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
    + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(root, 'delta.patch'), diffs);
const summary = { id: 'W5-CRON-CAPACITY-REPAIR-20261025', status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  authority: 'Latest human delegation23:55: original R4 and22:55/23:25 same-owner repair authorization remains valid;next unit must repair confirmed production defect.',
  correction: 'No later human read-only/stop instruction established. Earlier no-production continuation was an over-broad carryover from original review scope,not a current repair prohibition.',
  production: owners, delta: join(root, 'delta.patch'), before: join(root, 'before'), runs,
  exact_change: 'Count CronFire pending promises,including native asynchronous claim,for local scheduler and Manager aggregate capacity;preserve active count API and existing task/root lock protocol.',
  existing_ao_delivery: ['reviews/ao-plan-service-repair-20261024.md', 'reviews/stable-owner-repair-20261024.md'],
  cron_writer_independent_reports: w4.map(row => ({ path: row.path, status: row.status ?? row.disposition })),
  still_open: ['W5-CR-20', 'W5-CR-21', 'W5-CR-22', 'W5-CR-23', 'W5-AO-25'],
  contract_pending: ['W5-AO-30'], original_issue_denominator: 67, original_accounting_denominator: 1096,
  w6_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false };
add(join(base, 'reviews/cron-capacity-repair-20261025.json'), JSON.stringify(summary, null, 2));
add(join(base, report), `# Cron Capacity Repair And W4 Handoff

Latest human delegation23:55 renews original R4/22:55/23:25 same-owner production repair authorization. No later human read-only or stop instruction was established. Prior continuation's no-production label was an over-broad carryover and does not govern this authorized repair. This unit repairs confirmed CR19;no new-boundary search.

Three localized owner-file changes: CronFire exposes pending promise count;CronRuntime scheduler uses it;CronManager aggregates it across projects. A run is counted synchronously after admission and remains counted through lock acquisition,claim,turn,history,delivery and settlement. Existing active count remains zero before lock acquisition. Native task/root locking and expectedRevision comparison remain unchanged. This is process-local configured capacity,not globally shared capacity across independent Gateway processes.

Frozen candidate ${runs[1].candidate};receipt ${runs[1].receipt}:4/4 exit0,no cancel/skip,810 inputs drift0,strict0 diagnostics/1360 sources. Unchanged original CR19 now submits1,active1,running1,history1 with maxConcurrentRuns1. Existing pending-claim success/refusal stop controls2/2 remain exact. New two-project Manager control holds the first acquisition,defers the second,then rejects the first and verifies the second makes progress. Same new fixture against preserved three-file pre-repair sources0/1 fails at second-project deferral,${runs[2].receipt}. Original CR19 red remains untouched.

Initial successor3/4 exit1 and one type diagnostic are retained at ${runs[0].receipt}:new fixture returned bare store instead of required {paths,taskStore},so setup/shutdown failed before intended capacity assertions. Successor only corrects provider return shape;production unchanged between fixture/final. Original and final receipts had the same raw run_id;ledger explicitly records fixture-a/final identity suffixes. All sessions/runners terminal.

W4 review entry: exact delta ${join(root, 'delta.patch')},preserved before ${join(root, 'before')},final candidate/receipt above. Review CR19 original assertion plus Manager rejection-release control and existing drain controls. No independent acceptance claimed. AO26/AO27 were already repaired with two localized DiscoveryPlanService hunks and frozen6/6 at ao-plan-service-repair-20261024/receipt.json. AO28/AO29 and CR24 are already in stable-owner-repair-20261024 with AO13/13,Cron6/6 and three-root strict0/1366;their original reds remain. These are ready entries,not unimplemented repairs. Exact reports are reviews/ao-plan-service-repair-20261024.md and reviews/stable-owner-repair-20261024.md.

Cron writer correction supersedes automation-core-successor-20261024's stale pending-W4 wording. R57 formally independently verified four real-process storage schedules plus one alias/root scope control5/5;R58 separately verified native live-owner startup/recovery/migration and child-held four-boundary control4/4,closing both R57 runtime findings within that scope;R59 supplied2120 1/1,4420 2/2,and four schedule cases4/4 separately,with603 R58 inputs equal to the supplied stable candidate. Reuse exact W4 reports:${w4Reports.join(', ')}. The author's fifth two-CronFire single-claim assertion remains author-only;R58/R59 do not replace it. Independent Linux/full19/full23/typecheck,Windows,cross-host/network FS,power-loss and whole-clause acceptance are not asserted. The configured writer requirement is resolved and delivered within upgraded same-host/local-FS bounds,not generically awaiting W4. This new capacity candidate is separately pending W4 and does not turn old writer reviews into current full-tree acceptance.

CR20–23/AO25 remain open repair work;AO30 remains contract-pending. Original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false. No W6 edit or cross-chat send.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: summary.id, status: summary.status, report,
  candidate: runs[1].candidate, receipt: runs[1].receipt,
  request: 'W4 exact review ready:CR19 minimal pending-capacity repair,unchanged original regression,new Manager before-control red/final green,and existing drain controls. AO26/27 plus CR24/AO28/29 delivered at linked frozen reports. R57/R58/R59 are already bounded independent writer deliveries.',
  whole_clause_pass: false, cross_chat_message_sent: false }]);
const defectPath = join(base, 'defects.jsonl');
for (const line of read(defectPath).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.id !== 'W5-CR-19') continue;
  row.status = summary.status; row.production_repair = true; row.repair_authorized = true;
  row.capacity_repair_20261025 = { report, candidate: runs[1].candidate, receipt: runs[1].receipt,
    delta: summary.delta, before: summary.before, counts: runs[1].counts, focused_types: runs[1].focused_types,
    before_control: runs[2].receipt, original_red_preserved: true, whole_clause_pass: false };
  replace(defectPath, line, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 authorized repair checkpoint:CR19 pending-capacity owner repair4/4,810 frozen inputs drift0 strict0/1360;before-control0/1 and initial provider-shape3/4 retained. AO26/27 andCR24/AO28/29 already delivered,exact frozen links in reviews/cron-capacity-repair-20261025.md. Cron writer R57/R58/R59 formally bounded independent delivery,no blanket pending-W4. New CR19 candidate separately W4 review ready.843 runs/347 queue/71 raw defects/531 clauses;original67/1096;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
const corePath = join(base, 'reviews/automation-core-successor-20261024.md'), title = read(corePath).split('\n')[0];
replace(corePath, title, title + '\n\nCurrent correction: reviews/cron-capacity-repair-20261025.md supersedes this report\'s no-production continuation,writer pending-W4,and open CR19 wording. Latest human23:55 authorization renewed;CR19 repaired4/4,AO26/27 andCR24/AO28/29 already delivered;writer R57/R58/R59 formally bounded independent. Historical content below retained.');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
