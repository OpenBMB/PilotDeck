import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const reviewPath = join(workspace, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/cr13-pl04-review-0655.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const review = json(reviewPath), report = 'reviews/w4-r65-consumed-20261025.md';
assert.equal(review.status, 'INDEPENDENTLY_VERIFIED_BOUNDED_CR13_PL04_REPAIR'); assert.deepEqual(review.blocking_findings, []);
assert.equal(review.separate_runs.length, 4);
const receipts = review.separate_runs.map((run, index) => {
  const root = join(review.artifact, run.key), receipt = join(root, 'receipt.json'), actual = json(receipt), manifest = json(join(root, 'candidate.json'));
  assert.deepEqual(actual, run); assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, index === 0 ? 3 : 1);
  for (const key of ['fail', 'cancelled', 'skipped']) assert.equal(run.counts[key], 0);
  assert.deepEqual(run.captured_drift, []);
  const log = read(run.log); for (const name of run.passing) assert.ok(log.includes(name));
  const currentDrift = [], authorDiff = [];
  for (const file of manifest.files) {
    const captured = readFileSync(join(manifest.candidate, file));
    if (!captured.equals(readFileSync(join(workspace, file)))) currentDrift.push(file);
    if (!captured.equals(readFileSync(join(run.author, file)))) authorDiff.push(file);
  }
  assert.deepEqual(authorDiff, []);
  return { id: run.id, key: run.key, receipt, artifact: run.log, candidate: join(root, 'candidate.json'), counts: run.counts,
    captured_inputs: manifest.files.length, current_drift_at_consumption: currentDrift, author_input_differences: authorDiff };
});
const evidence = { status: review.status, reviewer: 'W4', review: reviewPath, review_markdown: reviewPath.replace('.json', '.md'), receipts,
  covered: 'CR13 unchanged original1140 independently3/3:stop waits admitted creation,clears original/local overrides and closes controlled sessions even when terminal append refuses,then preserves existing original failure aggregation. Separate native two-process live-owner control1/1 preserves another process running task/history/session until original owner finishes. PL04 unchanged4290 independently1/1 fences all three late public Runtime contribution acquisitions during admitted refresh/disposal. Separate original1730 lease control1/1 retains exact old generation until both original leases release.',
  scope: 'Consumes four exact independent W4 receipts separately;zero new behavior execution,no combined green count. Historical cleanup2 0/2,plugin4290 0/1,d/R30 and original3550 remain preserved. Optional exclusive lock capability must honor callback exclusion;no-capability fallback is source-only in W4. No physical Gateway disposal,arbitrary cleanup failure aggregation,full current dependency closure,Linux independent profile or whole-clause acceptance. Author typechecks not independently repeated.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W4 R65 Consumed\n\n' + [evidence.status, evidence.covered, evidence.scope,
  'Receipt/input correspondence:' + JSON.stringify(receipts.map(({ key, counts, captured_inputs, current_drift_at_consumption }) => ({ key, counts, captured_inputs, current_drift_at_consumption }))),
  'W5 author repair reports and W4 reports/artifacts remain untouched. Two exact author pending requests and defects now point to independent bounded disposition.1071 run rows/523 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
let defects = 0;
for (const before of read(join(base, 'defects.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['W5-CR-13', 'W5-PL-04'].includes(row.id)) continue;
  assert.equal(row.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
  row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR'; row.independent_r65_20261025 = { report, reviewer: 'W4', review: reviewPath,
    receipts: receipts.filter(item => row.id === 'W5-CR-13' ? ['cleanup', 'live_owner'].includes(item.key) : ['admission', 'lease'].includes(item.key)), whole_clause_pass: false };
  replace(join(base, 'defects.jsonl'), before, JSON.stringify(row)); defects++;
}
assert.equal(defects, 2);
let requests = 0;
const queue = read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n'); assert.equal(queue.length, 522);
for (const before of queue) {
  const row = JSON.parse(before); if (!['W5-CR-13-REPAIR-20261025', 'W5-PL-04-REPAIR-20261025'].includes(row.request_id)) continue;
  row.historical_author_status = row.status; row.status = review.status; row.independent_review = { reviewer: 'W4', report, review: reviewPath, whole_clause_pass: false };
  replace(join(base, 'coordination-requests.jsonl'), before, JSON.stringify(row)); requests++;
}
assert.equal(requests, 2);
append('coordination-requests.jsonl', { request_id: 'W5-W4-R65-CONSUMED-20261025', status: review.status, report, behavior_runs_added: 0,
  whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!row.authorized_stop_plugin_repair_20261025) continue;
  row.w4_r65_consumed_20261025 = { report, review: reviewPath, status: review.status, original_remaining_preserved: true, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.ok(linked > 0);
append('changes.jsonl', { id: 'W5-W4-R65-CONSUMED-20261025', report, defects, requests, linked, production: [], behavior_runs_added: 0, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W4 R65 consumed:CR13 cleanup3/3+separate native live-owner1/1;PL04 admission1/1+separate original lease1/1 independently bounded,no blocking findings. Two defects/repair requests updated,zero reruns;author reports preserved.1071 run rows/523 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ receipts: receipts.length, defects, requests, linked, currentDrift: receipts.map(item => ({ key: item.key, drift: item.current_drift_at_consumption })) }));
