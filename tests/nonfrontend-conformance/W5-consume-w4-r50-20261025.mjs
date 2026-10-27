import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const review = join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/wf03-example-goal-review-2246.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1003); assert.equal(rows('coordination-requests.jsonl').length, 482);
const source = json(review); assert.deepEqual(source.blocking_findings, []);
assert.deepEqual(source.runs.map(run => run.counts.pass), [1, 2, 1, 1, 1]);
let comparisons = 0, preserved = 0;
for (const item of [...source.additional_preservation, ...source.runs.flatMap(run => run.preservation)]) {
  assert.ok(readFileSync(item.source).equals(readFileSync(item.copy)), item.source);
  assert.equal(statSync(item.source).mtimeMs, item.mtime_ms); preserved++;
}
const executions = source.runs.map(run => {
  const receipt = join(dirname(run.cwd), 'receipt.json'), saved = json(receipt);
  for (const key of ['id', 'counts', 'command', 'started', 'ended', 'exit_code', 'passing']) assert.deepEqual(saved[key], run[key]);
  assert.equal(run.exit_code, 0); assert.equal(run.counts.fail + run.counts.cancelled + run.counts.skipped, 0);
  const manifest = json(join(dirname(run.cwd), 'candidate.json'));
  for (const item of manifest.source_stats) {
    assert.ok(readFileSync(join(run.cwd, item.file)).equals(readFileSync(join(run.author_root, item.file))), item.file);
    assert.equal(statSync(join(run.author_root, item.file)).mtimeMs, item.mtime_ms); comparisons++;
  }
  return { id: run.id, receipt, counts: run.counts, candidate_files: manifest.files.length,
    current_differences: manifest.files.filter(file => !existsSync(join(root, file)) || !readFileSync(join(run.cwd, file)).equals(readFileSync(join(root, file)))) };
});
const report = 'reviews/w4-r50-workflow-example-goal-consumed-20261025.md';
const result = { status: 'INDEPENDENT_FROZEN_R50_RECEIPTS_CONSUMED', review, executions,
  selected_input_comparisons: comparisons, preserved_entries: preserved,
  scope: 'Five separate W4 receipts1/1,2/2,1/1,1/1,1/1. WF03 completed output is cloned once before publication/append;late adapter mutation cannot change live/cold results,and clone refusal retains original Error/undefined with cold unknown and no replay. Example command-directory loading and actual JSON-stdin hook command independently verified. Goal invalid projection,queued valid successor,already-closed borrowed writer and same-process cold reconstruction are bounded refusal evidence only.',
  limits: 'No behavior rerun or new W5 run credit. Frozen candidate acceptance only;current differences enumerated. Original output alias red,example ENOTDIR red,3910 fixture/type failures and corrected baseline retained. No arbitrary injected-store isolation,definition-reference guarantee,full Goal/session-lifetime,process crash,physical release,wire/external effects or whole clause acceptance. R49 already received3980 and not rerun. Support prompt session/path/manifest-hook semantic gaps remain as documented by the later source audit.',
  behavior_runs_added: 0, whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 W4 R50 Workflow Example And Goal Receipts Consumed\n\n' + [result.status, result.scope, result.limits,
  comparisons + ' exact author-input comparisons and ' + preserved + ' preserved report/log/receipt copies checked;current differences recorded individually.',
  '1003 runs/483 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;Windows USER_EXCLUDED_NOT_TESTED. No production/other-owner edit,cross-chat send or external effects.'
].join('\n\n') + '\n');
let defects = 0, requests = 0, clauses = 0;
for (const name of ['defects.jsonl', 'coordination-requests.jsonl', 'clauses.jsonl']) {
  for (const before of read(join(base, name)).trimEnd().split('\n')) {
    const row = JSON.parse(before);
    const selected = name === 'defects.jsonl' ? row.id === 'W5-WF-03'
      : name === 'coordination-requests.jsonl' ? source.requests.includes(row.request_id)
        : ['authorized_output_repair_3920', 'goal_reconciliation_3980'].some(key => Object.hasOwn(row, key));
    if (!selected) continue;
    row.w4_r50_consumed_20261025 = { report, review, prior_status: row.status, current_full_closure_accepted: false, whole_clause_pass: false };
    if (name === 'defects.jsonl') { row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR'; defects++; }
    else if (name === 'coordination-requests.jsonl') { row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED'; requests++; }
    else clauses++;
    replace(join(base, name), before, JSON.stringify(row));
  }
}
assert.equal(defects, 1); assert.equal(requests, 3); assert.ok(clauses > 0);
const queue = join(base, 'coordination-requests.jsonl'), last = read(queue).trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-W4-R50-WORKFLOW-EXAMPLE-GOAL-CONSUMED-20261025', status: result.status,
  report, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false }));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W4 R50 consumed:WF03 output-admission repair,example command/hook repair and Goal native refusal;five separate frozen receipts,no rerun,current differences retained.1003 runs/483 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ comparisons, preserved, defects, requests, clauses, new_behavior_runs: 0 }));
