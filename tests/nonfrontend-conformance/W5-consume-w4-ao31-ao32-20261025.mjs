import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const review = join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/ao31-ao32-review-0255.json');
const source = json(review); assert.equal(source.status, 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR');
assert.deepEqual(source.blocking_findings, []);
assert.deepEqual(source.separate_runs.map(run => run.counts.pass), [3, 2, 6, 1, 6, 3]);
for (const run of source.separate_runs) {
  assert.equal(run.exit_code, 0); assert.equal(run.counts.fail + run.counts.cancelled + run.counts.skipped, 0);
  assert.deepEqual(run.captured_drift, []); assert.equal(run.owners_equal_author_repair, true);
  for (const file of ['src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/runtime/DiscoveryScheduler.ts']) {
    assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(run.cwd, file))), file);
  }
}
assert.equal(rows('runs.jsonl').length, 935); assert.equal(rows('coordination-requests.jsonl').length, 424);
const report = 'reviews/w4-ao31-ao32-consumed-20261025.md';
const result = { status: source.status, review, report, findings: ['W5-AO-31', 'W5-AO-32'],
  separate_runs: source.separate_runs.map(({ id, counts, cwd, log }) => ({ id, counts, cwd, log })),
  covered: 'Read-only consumption of W4 R61 independent AO31/AO32 two-file review. Six separate receipts retain3/3,2/2,6/6,1/1,6/6,3/3 and exact bounded scopes;not aggregated or counted as new W5 runs. Current two owner files equal all six independent candidates. Native same-process resolved-path mutation queue/fresh state plus selected under-lock gate/capacity schedules accepted within review scope;controls-b and late activity supply stage-specific successors. No actionable blocking finding.',
  remaining: 'Only AO31/AO32 current defect disposition changes from AUTHOR_FIXED_PENDING_W4 to INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR;historical author reports and red receipts stay unchanged. Controls-a dormancy/capacity could block before lock. Locked-read error identity was not asserted;preclaim identity was. No-op clear no-write source-inspected only. Raw write remains outside queue;no independent-process AO queue,aliases,crash atomicity,actual business effects or whole-clause acceptance. AO30/archive queue policy,dead-owner lock,event loss remain separate. Cron expectedRevision cross-process requirement remains mandatory. Windows USER_EXCLUDED_NOT_TESTED.',
  behavior_runs_added: 0, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 W4 AO31/AO32 Review Consumption\n\n${result.covered}\n\n${result.remaining}\n\nIndependent review:${review}.\n\n935 runs/425 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;no behavior rerun or production edit;goal ACTIVE.\n`);
const queue = join(base, 'coordination-requests.jsonl'), last = read(queue).trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-W4-AO31-AO32-CONSUMED-20261025', status: result.status,
  report, independent_review: review, behavior_runs_added: 0, whole_clause_pass: false }));
let defects = 0, clauses = 0;
for (const name of ['defects.jsonl', 'clauses.jsonl']) {
  for (const before of read(join(base, name)).trimEnd().split('\n')) {
    const row = JSON.parse(before);
    if (name === 'defects.jsonl' ? !result.findings.includes(row.id) : !row.ao31_ao32_author_repair_20261025) continue;
    assert.equal(row.w4_ao31_ao32_review_consumed_20261025, undefined);
    row.w4_ao31_ao32_review_consumed_20261025 = { report, independent_review: review, status: result.status,
      prior_status_preserved: row.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
    if (name === 'defects.jsonl') { defects++; assert.equal(row.status, 'AUTHOR_FIXED_PENDING_W4'); row.status = result.status; }
    else clauses++;
    replace(join(base, name), before, JSON.stringify(row));
  }
}
assert.equal(defects, 2); assert.equal(clauses, 7);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W4 R61 consumed:AO31/AO32 INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR,six separate receipts3/3,2/2,6/6,1/1,6/6,3/3;two current owner files equal,controls-a stage limitation retained.No behavior rerun.935 runs/425 queue/73 defects/531 clauses;other requirements open;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
