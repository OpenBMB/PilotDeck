import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/command-owner-repair-20261025';
const read = path => readFileSync(path, 'utf8');
const report = 'reviews/command-owner-repair-20261025.md';
const runs = ['final', 'final-b', 'before-control'].map((mode, i) => {
  const path = join(root, mode, 'receipt.json'), row = JSON.parse(read(path));
  assert.equal(row.exit_code, i === 1 ? 0 : 1);
  assert.deepEqual(row.counts, { tests: i === 2 ? 1 : 12, pass: i === 0 ? 11 : i === 1 ? 12 : 0,
    fail: i === 1 ? 0 : 1, cancelled: 0, skipped: 0 });
  return { ...row, receipt: path, review_report: report,
    registration_classification: i === 0 ? 'RETAINED_FIXTURE_NORMALIZED_OPTIONAL_FIELD_AND_TWO_INFERENCE_DIAGNOSTICS' : row.classification };
});
const final = JSON.parse(read(runs[1].candidate));
assert.deepEqual(final.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(final.candidate, file)))), []);
assert.equal(runs[1].focused_types.diagnostics, 0);
const owners = ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/createApplyHandler.ts'];
const diffs = owners.map(file => {
  const result = spawnSync('diff', ['-u', '--label', 'before/' + file, '--label', 'after/' + file,
    join(root, 'before', file), join(final.candidate, file)], { encoding: 'utf8' });
  assert.equal(result.status, 1); return result.stdout;
}).join('');
const ids = ['W5-CR-20', 'W5-CR-21', 'W5-CR-22', 'W5-CR-23', 'W5-AO-25'];
const summary = { id: 'W5-COMMAND-OWNER-REPAIR-20261025', status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  authority: 'Latest human23:55 delegation renews R4/22:55/23:25 original-owner repair authorization.',
  findings: ids, production: owners, delta: join(root, 'delta.patch'), before: join(root, 'before'), runs,
  prior_capacity_report: 'reviews/cron-capacity-repair-20261025.md',
  existing_ao_delivery: ['reviews/ao-plan-service-repair-20261024.md', 'reviews/stable-owner-repair-20261024.md'],
  original_reds_preserved: true, contract_pending: ['W5-AO-30'], original_issue_denominator: 67,
  original_accounting_denominator: 1096, w6_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(root, 'delta.patch'), diffs);
add(join(base, 'reviews/command-owner-repair-20261025.json'), JSON.stringify(summary, null, 2));
add(join(base, report), `# Confirmed Command Owner Repairs

Latest human23:55 delegation explicitly requests confirmed same-owner production repairs under original R4/22:55/23:25 authorization. This successor repairs CR20–23 andAO25 within four original owner files. No new boundary search or shared protocol change.

CR20:contain synchronous task-created telemetry Error/undefined after native putTask commit,log original reason,and continue scheduler poke,entity observation and original business result. The prior characterization deliberately asserted rejection before its final intended red;it remains unchanged and is not mislabeled as a repaired green. New successor asserts resolved original task,cold one scheduled revision0,one telemetry attempt,no turn,one close/override clear after stop. Same successor against saved pre-repair source0/1 fails with exact original telemetry Error. Undefined is covered by final successor,not inferred reached in the first-Error before-control.

CR21:deep-snapshot create input before Runtime's deferred control and Manager's first await,including nested schedule. CR22:Manager deep-snapshots update before resolving project/task;the downstream Runtime already clones update. Actual create/update tools delegate synchronously and now reach the snapshot before yielding. CR23:Runtime and Manager capture stop task/run/project scalars before deferral/resolution. AO25:standalone handler captures project/name/cycle before deferred execution;enabled runtime captures before native cycle read and uses admitted root/name thereafter. All four input test files and assertions are unchanged from their original frozen red/control candidates.

Final frozen ${runs[1].candidate};receipt ${runs[1].receipt}:12/12 exit0,cancel/skip0,951 inputs drift0,strict0 diagnostics/1495 sources. Breakdown:create3,update2,stop3,AO apply3(including prior passing Manager control),telemetry successor1(with Error/undefined). No synthetic aggregate with prior capacity4/4 or AO6/13 controls. Pre-repair telemetry successor ${runs[2].receipt}:0/1 exit1,strict0,only four owner substitutions. Initial12-case run11/12 and two inference diagnostics retained at ${runs[0].receipt}:new telemetry fixture compared a returned task lacking own lastRunId with a cold normalized task containing lastRunId:undefined. Successor makes that existing normalization explicit and adds home/store annotations;production bytes unchanged between these runs.

W4 ready:exact four-file delta ${summary.delta},before sources ${summary.before},final candidate and receipt above;original CR20–23/AO25 reds remain registered. CR19 separately delivered in reviews/cron-capacity-repair-20261025.md with4/4 and before-control0/1. This final candidate retains CR19's exact pending-count lines and CronFire bytes;no capacity semantic edit occurred after its4/4. Earlier capacity frozen candidate is historical and its Runtime/Manager full bytes now differ by this separate command delta;no stale full-tree-equality claim. AO26/27 already delivered at reviews/ao-plan-service-repair-20261024.md(6/6),CR24/AO28/AO29 at reviews/stable-owner-repair-20261024.md(AO13/13,Cron6/6,strict0/1366). Those snapshots remain immutable and individually reviewable.

Cron writer R57/R58/R59 remain formally delivered within their exact independent scopes detailed in the capacity handoff;this new command candidate is separately pending W4. No independent Linux/current full-tree/all-clause acceptance,async telemetry contract,wire mutation or real model/provider/channel effect. Existing originals,including CR13 and other older open owner requirements,are not closed by this subset. AO30 linked-plan missing-ack policy remains contract-pending and untouched. Windows USER_EXCLUDED_NOT_TESTED;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false. No W6 edit or cross-chat send.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: summary.id, status: summary.status, report,
  candidate: runs[1].candidate, receipt: runs[1].receipt, delta: summary.delta,
  request: 'W4 exact repair review ready:CR20–23/AO25 four-file minimal owner delta,unchanged input counterexamples12-case final,CR20 successor before-control,and original reds. Prior CR19/AO26/27/CR24/AO28/29 delivered separately;do not regress R57/R58/R59 disposition.',
  whole_clause_pass: false, cross_chat_message_sent: false }]);
const defectPath = join(base, 'defects.jsonl');
for (const line of read(defectPath).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (!ids.includes(row.id)) continue;
  assert.equal(row.status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
  row.status = summary.status; row.production_repair = true; row.repair_authorized = true;
  row.command_owner_repair_20261025 = { report, candidate: runs[1].candidate, receipt: runs[1].receipt,
    delta: summary.delta, before: summary.before, counts: runs[1].counts, focused_types: runs[1].focused_types,
    original_red_preserved: true, independent_acceptance: false, whole_clause_pass: false };
  replace(defectPath, line, JSON.stringify(row));
}
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (!['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.command_owner_repair_20261025 = { report, receipt: runs[1].receipt, status: summary.status, whole_clause_pass: false };
  replace(clauses, line, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 command-owner repair checkpoint:authorized CR20–23/AO25 repaired12/12,951 frozen inputs drift0 strict0/1495;CR20 successor pre-repair0/1 and initial normalization11/12 retained. CR19 separately4/4;AO26/27 andCR24/AO28/29 already frozen and W4-ready. R57/R58/R59 writer bounded deliveries preserved;all new repairs pending exact W4.846 runs/348 queue/71 raw defects/531 clauses;original67/1096;AO30 contract pending;older residuals unchanged;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
const corePath = join(base, 'reviews/automation-core-successor-20261024.json');
const oldCore = read(corePath), core = JSON.parse(oldCore);
core.current_successor_20261025 = { report, capacity_report: summary.prior_capacity_report,
  all_six_new_open_counterexamples_now_author_fixed_pending_w4: true,
  production_authorization: summary.authority, writer_independent_delivery: 'R57/R58/R59 bounded independent scope already delivered;not generically pending W4',
  historical_prose_below_superseded: true, whole_clause_pass: false };
replace(corePath, oldCore.trimEnd(), JSON.stringify(core, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
