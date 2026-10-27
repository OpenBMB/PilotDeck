import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const reviewBase = join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1000); assert.equal(rows('coordination-requests.jsonl').length, 479);
const configs = [
  { name: 'owned-reconciliation-review-2346', pass: [1, 1, 11, 1, 3, 2], defects: ['W5-AO-23', 'W5-TASK-01'], field: 'owned_command_repair_4253' },
  { name: 'cron-command-review-0046', pass: [14, 4], defects: ['W5-CR-17', 'W5-CR-18'], field: 'cron_owned_command_repair_4640' },
  { name: 'ao-abort-review-0116', pass: [2], defects: ['W5-AO-24'], field: 'ao_abort_repair_4700' },
];
let comparisons = 0, preserved = 0;
const evidence = configs.map(config => {
  const review = join(reviewBase, config.name + '.json'), source = json(review), runs = source.runs ?? [source.run];
  assert.deepEqual(source.blocking_findings, []); assert.deepEqual(runs.map(run => run.counts.pass), config.pass);
  const preservation = [...source.preservation, ...runs.flatMap(run => run.preservation)];
  for (const item of preservation) {
    assert.ok(readFileSync(item.source).equals(readFileSync(item.copy)), item.source);
    assert.equal(statSync(item.source).mtimeMs, item.mtime_ms); preserved++;
  }
  return { review, report: join(reviewBase, config.name + '.md'), status: source.status,
    requests: source.requests ?? [source.request ?? source.request_id],
    runs: runs.map(run => {
      const receipt = join(dirname(run.cwd), 'receipt.json'), saved = json(receipt);
      for (const key of ['id', 'counts', 'command', 'started', 'ended', 'exit_code', 'passing']) assert.deepEqual(saved[key], run[key]);
      assert.equal(run.exit_code, 0); assert.equal(run.counts.fail + run.counts.cancelled + run.counts.skipped, 0);
      assert.deepEqual(run.captured_drift, []);
      const manifest = json(join(dirname(run.cwd), 'candidate.json'));
      for (const file of manifest.files) {
        assert.ok(readFileSync(join(run.cwd, file)).equals(readFileSync(join(run.author_root, file))), file); comparisons++;
      }
      return { id: run.id, receipt, counts: run.counts, cwd: run.cwd, candidate_files: manifest.files.length,
        current_differences: manifest.files.filter(file => !readFileSync(join(run.cwd, file)).equals(readFileSync(join(root, file)))) };
    }) };
});
const report = 'reviews/w4-command-backlog-consumed-20261025.md';
const result = { status: 'INDEPENDENT_FROZEN_COMMAND_REPAIR_RECEIPTS_CONSUMED', evidence,
  selected_input_comparisons: comparisons, preserved_entries: preserved,
  scope: 'R53 AO23/TASK01 owned command repair plus original controls,and bounded Cron tools/SOP/skills/support reconciliation;R55 CR17/18 scalar delete/run-now commands plus separate1050;R56 AO24 Runtime/Manager abort dispatch/receipt. Nine independent receipts remain separate;no rerun/new W5 run credit. Five current supplemental defect statuses now record exact independent repair scope.',
  current_boundary: 'R53 AO23/TASK01/control/SOP/skills selected inputs still equal. Older Cron and AO abort full closures now differ at enumerated later production files. Independent acceptance belongs to frozen candidates,not latest full dependency trees. R55 repaired methods coexist with later CR20-23 and native multiwriter changes;R56 later AO31/32 and composition deltas are not inherited.',
  remaining: 'Preserve original reds,author strict diagnostics and bounded limits. Controlled abort acknowledges facade request,not physical cancellation. Direct tools bypass ToolRuntime;SOP journal rename evidence is not transcript+journal transaction. Skills create refusal permits explicit external recovery only. Support embedded-language/source-semantic obligations remain local unfinished work. AO30,CR13,PL04,durable automation query/event-gap/dead-owner and environment profiles remain open.',
  behavior_runs_added: 0, whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n'
  + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n'
  + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 W4 Command Review Backlog Consumed\n\n' + [result.status, result.scope,
  'Separate receipts:R53 1/1,1/1,11/11,1/1,3/3,2/2;R55 14/14 and4/4;R56 2/2. All exact author input copies and preserved reports/source/log/receipt metadata checked.',
  result.current_boundary, result.remaining,
  '1000 runs/480 coordination/73 raw defects/531 subrequirements;no production/other-owner edit or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.'
].join('\n\n') + '\n');
let defects = 0, requests = 0, clauses = 0;
for (const name of ['defects.jsonl', 'coordination-requests.jsonl', 'clauses.jsonl']) {
  for (const before of read(join(base, name)).trimEnd().split('\n')) {
    const row = JSON.parse(before);
    const indices = configs.map((config, index) => ({ config, index })).filter(({ config, index }) =>
      name === 'defects.jsonl' ? config.defects.includes(row.id)
        : name === 'coordination-requests.jsonl' ? evidence[index].requests.includes(row.request_id)
          : Object.hasOwn(row, config.field));
    if (!indices.length) continue;
    row.w4_command_backlog_consumed_20261025 = { report, prior_status: row.status,
      reviews: indices.map(({ index }) => evidence[index].review), current_full_closure_accepted: false, whole_clause_pass: false };
    if (name === 'defects.jsonl') { row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR'; defects++; }
    else if (name === 'coordination-requests.jsonl') { row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED'; requests++; }
    else clauses++;
    replace(join(base, name), before, JSON.stringify(row));
  }
}
assert.equal(defects, 5); assert.equal(requests, 8); assert.ok(clauses > 0);
const queue = join(base, 'coordination-requests.jsonl'), last = read(queue).trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-W4-COMMAND-BACKLOG-CONSUMED-20261025', status: result.status,
  report, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false }));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W4 R53/R55/R56 command backlog consumed:nine separate receipts,AO23/TASK01/CR17/CR18/AO24 bounded independent statuses updated;current closure differences retained,no rerun.1000 runs/480 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ comparisons, preserved, defects_updated: defects, requests_updated: requests, clauses_linked: clauses,
  counts: [1000, 480, 73, 531], new_behavior_runs: 0 }));
