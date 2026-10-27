import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const reviewBase = join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1006); assert.equal(rows('coordination-requests.jsonl').length, 484);
const configs = [
  { name: 'cron-multiwriter-review-1446', pass: 5, request: 'W5-CRON-MULTIWRITER-20261024' },
  { name: 'cron-live-owner-review-1636', pass: 4, request: 'W5-CRON-LIVE-OWNER-20261024' },
];
let preserved = 0;
const evidence = configs.map(config => {
  const review = join(reviewBase, config.name + '.json'), source = json(review), receipt = json(source.receipt);
  assert.deepEqual(source.independent_counts, { tests: config.pass, pass: config.pass, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(receipt.counts, source.independent_counts); assert.equal(receipt.exit_code, 0);
  assert.equal(receipt.shared_input_bytes_and_mtimes_unchanged, true);
  const currentDifferences = [];
  for (const item of receipt.preserved_inputs) {
    assert.ok(readFileSync(item.source).equals(readFileSync(item.target)), item.source);
    assert.equal(statSync(item.source).mtimeMs, item.mtime_ms); preserved++;
    if (item.target.startsWith(receipt.candidate + '/')) {
      const file = relative(receipt.candidate, item.target);
      if (!existsSync(join(root, file)) || !readFileSync(item.target).equals(readFileSync(join(root, file)))) currentDifferences.push(file);
    }
  }
  return { review, receipt: source.receipt, status: source.status, counts: receipt.counts,
    preserved_entries: receipt.preserved_inputs.length, current_differences: currentDifferences,
    original_counterexample_rerun: false, whole_clause_pass: false };
});
const report = 'reviews/w4-cron-writer-reviews-consumed-20261025.md';
const result = { status: 'INDEPENDENT_FROZEN_CRON_WRITER_REPAIRS_CONSUMED', evidence, preserved_entries: preserved,
  scope: 'R57 storage5/5 and R58 live-owner successor4/4 remain separate independent receipts. Root SQLite mutex fences read/revision/write across native processes;one revision0 update succeeds,competitor conflicts,and expectedRevision1 succeeds to2. R58 adds task ownership across claim/history/delivery/terminal mutation,and native startup/stop/recovery/migration protections. R57 historical runtime findings are superseded only within the R58 repaired candidate and executed schedules.',
  current_boundary: 'Previously registered cron-writer-current-requirement-20261025 records7 selected current-equal files and4 current-equal methods. Full captured closures now differ as enumerated here. Do not convert frozen independent acceptance or selected method correspondence into all-current/full-Gateway acceptance. Current author multiwriter rerun request remains separately pending.',
  limits: 'Upgraded native writers sharing one host/local filesystem. No mixed old/new,cross-host,network filesystem,power-loss,arbitrary JSON publication crash,multi-file atomicity or real delivery claim. JSON effects are not SQLite transactions. CR13 cleanup failure remains open. Optional-capability-free injected stores are outside native guarantees. Original3550 dual-entry gate is preserved and not rerun;R58 original deletion branch was not reached in the red and is not claimed red. Windows USER_EXCLUDED_NOT_TESTED.',
  behavior_runs_added: 0, whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 W4 Cron Writer Reviews Consumed\n\n' + [result.status, result.scope, result.current_boundary, result.limits,
  preserved + ' exact author/reviewer input copies and author mtimes checked;no behavior rerun or new W5 run credit.',
  '1006 runs/485 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;no production/other-owner edit,cross-chat send or external action.'
].join('\n\n') + '\n');
const queue = join(base, 'coordination-requests.jsonl');
let updated = 0;
for (const before of read(queue).trimEnd().split('\n')) {
  const row = JSON.parse(before), index = configs.findIndex(config => config.request === row.request_id);
  if (index < 0) continue;
  row.w4_writer_review_consumed_20261025 = { report, review: evidence[index].review, prior_status: row.status,
    current_full_closure_accepted: false, whole_clause_pass: false };
  row.status = evidence[index].status;
  replace(queue, before, JSON.stringify(row)); updated++;
}
assert.equal(updated, 2);
const last = read(queue).trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-W4-CRON-WRITER-REVIEWS-CONSUMED-20261025', status: result.status,
  report, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false }));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W4 Cron R57 storage5/5 and R58 live-owner4/4 consumed;original two author-pending requests now reflect bounded independent results. R58 supersedes R57 runtime findings only in exact scope;current closure differences/CR13 remain.1006 runs/485 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ preserved, requests_updated: updated, new_behavior_runs: 0 }));
