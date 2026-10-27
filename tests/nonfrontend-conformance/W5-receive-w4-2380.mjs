import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R36-known-defect-2240-independent';
const read = file => readFileSync(file, 'utf8');
const review = JSON.parse(read(join(root, 'review.json'))), independent = JSON.parse(read(join(root, 'independent-runs.json'))),
  originals = JSON.parse(read(join(root, 'original-runs.json')));
assert.equal(review.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.deepEqual(review.blocking_findings, []);
assert.equal(independent.length, 11); assert.equal(originals.length, 8);
assert.equal(independent.slice(0, 10).reduce((sum, run) => sum + run.counts.pass, 0), 24);
assert.equal(independent[10].counts.pass, 12); assert.equal(originals.reduce((sum, run) => sum + run.counts.pass, 0), 11);
for (const run of [...independent, ...originals]) {
  assert.equal(run.exit_code, 0); assert.equal(run.counts.fail, 0); assert.equal(run.counts.cancelled, 0);
  assert.deepEqual(run.captured_drift, []); const log = read(run.log);
  assert.match(log, new RegExp('# pass ' + run.counts.pass + '\\n# fail 0'));
}
for (const history of review.histories) {
  for (const item of history.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.ok(readFileSync(item.original).equals(readFileSync(item.w4_copy)));
    assert.equal(statSync(item.original).mtimeMs, item.original_mtime_ms);
  }
  const run = originals.find(row => row.id === history.original_run);
  for (const item of history.mapping) assert.ok(read(run.log).includes(item.fresh_original_pass_anchor));
}
for (const item of review.production) assert.ok(readFileSync(join(cwd, item.file)).equals(readFileSync(item.copy)), item.file);
const report = 'reviews/W4-2240-received-2380.md';
const receipt = { id: 'W5-2380-W4-2240-RECEIVED', disposition: review.disposition, report,
  reviewer_report: review.report, reviewer_receipt: join(root, 'review.json'), reviewer_verified_at: review.verified_at,
  defects: review.defects, separate_focused_runs: independent.slice(0, 10).map(run => ({ id: run.id, counts: run.counts, log: run.log })),
  separate_original_workflow: { id: independent[10].id, counts: independent[10].counts, log: independent[10].log },
  exact_original_runs: originals.map(run => ({ id: run.id, counts: run.counts, log: run.log })),
  author_statement_correction: review.author_statement_correction, overlay_boundary: review.overlay_boundary,
  owner_status_preserved: 'FIXED_PENDING_REVIEW', pt01: 'W5-owned separate W4 dispatch pending',
  source_queue: ['W6-DIALOG-PUBLICATION-JOURNAL-583', 'W6-DIALOG-REGISTRATION-REENTRY-589', 'W6-DIALOG-PERSIST-ROLLBACK-592'],
  queue_limits: '586 source correspondence only. Compare frozen592 retained tests to583/589, run only distinct stable coverage once; accepted async cleanup evolving and excluded until stable delivery. No active-source chase.',
  selected_green_recount: false, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(receipt) + '\n');
add(join(base, report), '# W5 Receives W4 R36 Review 2380\n\nINDEPENDENTLY_VERIFIED_BOUNDED for CR14/WF02/AO16-AO21, no blocking findings in original scenes. Ten separate focused runs total24 passing assertions; separate original Workflow12/12; eight separate exact-original first-red runs total11 selected names. No synthetic aggregate run and no W5 recount. Logs/receipts/source equality and original red byte/mtime relations checked read-only.\n\n'
  + review.author_statement_correction + '\n\n' + review.overlay_boundary
  + '\n\nAO20 catch/log does not propagate exact reason; AO21 returns structured values, not Error identity. Missing claims remain non-atomic and retain prior state/snapshot; no rollback/crash/fsync/full closure acceptance. Four2240 roots equal delivered copies at receipt. W4 did not independently rerun typecheck. Original author FIXED_PENDING_REVIEW statuses retained with separate bounded independent review receipt. PT01 is excluded here, W5-owned and formally dispatched to W4.\n\n'
  + receipt.queue_limits + '\n\nLoader2370 c2/2/types0 bound: selected greens282, historical41 first-red assertions/31 findings/35 bounded W6 groups unchanged. Goal active.\n');
const defectsPath = join(base, 'defects.jsonl'); let count = 0;
for (const before of read(defectsPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); const disposition = review.defects.find(item => item.id === row.id); if (!disposition) continue;
  assert.equal(row.status, 'FIXED_PENDING_REVIEW'); assert.ok(!row.independent_review_2380); count++;
  row.independent_review_2380 = { report, reviewer_report: review.report, receipt: join(root, 'review.json'), disposition };
  replace(defectsPath, before, JSON.stringify(row));
}
assert.equal(count, 8);
const update = 'Checkpoint2380: loader2370 final c2/2/types0 bound, selected greens280 to282; a CJS/TLA load failure and b missing fixture apiKey retained. W4 R36 independent bounded receipt received for eight2240 defects: ten separate focused runs24 named total, separate original Workflow12/12, eight exact original runs11 original first-red names. AO21 original-test-unchanged overclaim corrected by appended receipt; original loops and expanded tests independently passed. Author status FIXED_PENDING_REVIEW retained with separate bounded independent evidence; PT01 alone awaits dispatched W4 review. W6 stable583/589/592 added queue;586 source-only, compare retained coverage and run distinct stable set once, async accepted cleanup evolving excluded. Historical41 first reds/31 findings/35 bounded W6 groups unchanged. Goal active, no production edit/current whole closure/parent acceptance.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const coordination = join(base, 'coordination-requests.jsonl'), last = read(coordination).trimEnd().split('\n').at(-1);
replace(coordination, last, last + '\n' + JSON.stringify({ request_id: receipt.id, status: receipt.disposition,
  report, reviewer_report: review.report, cross_chat_message_sent: false, w5_recount: false }) + '\n'
  + JSON.stringify({ request_id: 'W5-2380-W6-DIALOG-QUEUE', status: 'QUEUED_BY_USER_1434', groups: receipt.source_queue,
    limits: receipt.queue_limits, cross_chat_message_sent: false, whole_clause_pass: false }));
const changes = join(base, 'changes.jsonl'), lastChange = read(changes).trimEnd().split('\n').at(-1);
replace(changes, lastChange, lastChange + '\n' + JSON.stringify({ id: receipt.id, production: [], report,
  unique_selected_green_names: 282, historical_first_red_assertions: 41, findings: 31, whole_clause_pass: false }));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ received: 8, separate_runs: [10, 1, 8], counts: [24, 12, 11], selected_green_names: 282,
  current_whole_dependency_closure_accepted: false, goal_complete: false }));
