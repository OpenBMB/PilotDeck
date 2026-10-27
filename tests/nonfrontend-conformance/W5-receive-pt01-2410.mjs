import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const receipt = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/pt01-repair-review-1434.json');
const read = file => readFileSync(file, 'utf8'), review = JSON.parse(read(receipt));
assert.equal(review.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.deepEqual(review.blocking_findings, []);
assert.equal(review.implementation_owner, 'W5'); assert.equal(review.defect, 'W5-PT-01');
assert.deepEqual(review.independent_runs.map(run => run.counts.pass), [2, 5, 2, 3]);
for (const run of review.independent_runs) {
  assert.equal(run.exit_code, 0); assert.equal(run.counts.fail, 0); assert.equal(run.counts.cancelled, 0);
  assert.deepEqual(run.captured_drift, []);
  assert.match(read(run.log), new RegExp('# pass ' + run.counts.pass + '\\n# fail 0'));
  assert.ok(readFileSync(join(cwd, review.production_repair)).equals(readFileSync(join(run.snapshot, review.production_repair))));
  for (const file of review.comparisons.find(item => item.id === run.id).imported_context_equals_current) {
    assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.snapshot, file))), file);
  }
}
assert.ok(read(review.independent_runs[0].log).includes(review.original_first_red.fresh_pass_anchor));
for (const item of review.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.ok(readFileSync(item.original).equals(readFileSync(item.w4_copy)));
  assert.equal(statSync(item.original).mtimeMs, item.mtime);
}
for (const { file } of review.unchanged_contexts) {
  assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(review.original_first_red.receipt.cwd, file))), file);
}
const report = 'reviews/W4-pt01-received-2410.md';
const entry = { id: 'W5-2410-W4-PT01-RECEIVED', disposition: review.disposition, defect: review.defect,
  reviewer_receipt: receipt, reviewer_report: review.report, reviewer_verified_at: review.verified_at,
  separate_runs: review.independent_runs.map(run => ({ id: run.id, counts: run.counts, log: run.log })),
  verified: review.verified, limits: review.limits, owner_status_preserved: 'FIXED_PENDING_REVIEW',
  counting: review.counting, report, w5_selected_green_recount: false, whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false, cross_chat_message_sent: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, report), '# W5 Receives W4 PT01 Review 2410\n\nINDEPENDENTLY_VERIFIED_BOUNDED for W5-PT-01, no blocking implementation finding in requested scenarios. Separate actual runs2/2,5/5,2/2,3/3; no synthetic12/12 suite, new W5 name recount or repeated2240 review. Read-only checked logs/counts, current owner/imported context equality, original five inputs bytes/mtimes and unchanged native handler/runtime.\n\n'
  + review.verified.join('\n\n') + '\n\n' + review.limits.join('\n\n')
  + '\n\nOriginal first-red remains one failed stale-refresh name plus one passing identity control. Author FIXED_PENDING_REVIEW preserved with separate independent receipt. All nine2240/PT01 repairs now have bounded W4 independent evidence; no complete current closure, whole clause or parent Goal acceptance. Cron2400 adds3 names to285; historical41 first reds/31 findings/38 bounded W6 groups unchanged. Goal active.\n');
const defectsPath = join(base, 'defects.jsonl');
const beforeDefect = read(defectsPath).trimEnd().split('\n').find(line => JSON.parse(line).id === review.defect);
const defect = JSON.parse(beforeDefect); assert.equal(defect.status, 'FIXED_PENDING_REVIEW'); assert.ok(!defect.independent_review_2410);
defect.independent_review_2410 = { report, reviewer_report: review.report, receipt, disposition: review.disposition };
replace(defectsPath, beforeDefect, JSON.stringify(defect));
const update = 'Checkpoint2410: Cron config2400 a3/3/types0,771 captured files equal at binding, parser fatal/numeric boundaries and original loader/store failure-retention/next-runtime publication bound to3 clauses. Selected names282 to285; historical41 first-red assertions/31 findings/38 W6 bounded groups retained. W4 PT01 R37 receipt received: actual separate2/5/2/3 normal runs, original five inputs bytes/mtimes preserved, owner/imported contexts equal current, no independent types/full closure. All nine2240/PT01 author statuses FIXED_PENDING_REVIEW now carry bounded independent W4 evidence.2390 dialog frozen59234/15 accepted bounded with first binder ENOENT preserved; normal accepted async cleanup evolving excluded. Goal active, no production edit/whole clause/current full closure/parent acceptance.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
for (const [name, row] of [
  ['coordination-requests.jsonl', { request_id: entry.id, responds_to: review.request_id, status: entry.disposition,
    report, reviewer_report: review.report, cross_chat_message_sent: false, w5_recount: false }],
  ['changes.jsonl', { id: entry.id, production: [], report, unique_selected_green_names: 285,
    historical_first_red_assertions: 41, findings: 31, whole_clause_pass: false }],
]) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row));
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ received: review.defect, separate_counts: [2, 5, 2, 3], w5_recount: false }));
