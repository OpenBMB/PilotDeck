import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1018); assert.equal(rows('coordination-requests.jsonl').length, 489);
const runs = ['a', 'b'].map((suffix, index) => {
  const dir = join(artifacts, 'r3300-ao-state-queued-day-20261025-' + suffix);
  const run = json(join(dir, 'receipt.json')), types = json(join(dir, 'focused-types-3810.json'));
  assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  const files = json(join(dir, 'candidate.json')).files;
  const currentDifferences = files.filter(file => !readFileSync(join(dir, file)).equals(readFileSync(join(root, file))));
  assert.deepEqual(currentDifferences, index ? [] : ['tests/nonfrontend-conformance/W5-ao-state-queued-day-20261025.spec.ts']);
  return { ...run, receipt: join(dir, 'receipt.json'), focused_types: types, files, current_differences: currentDifferences };
});
assert.ok(runs[1].command.some(arg => arg === '--test-name-pattern=^W5 actual AO scheduler'));
const commonDelta = runs[0].files.filter(file => file.startsWith('src/') && !readFileSync(join(runs[0].cwd, file)).equals(readFileSync(join(runs[1].cwd, file))));
assert.deepEqual(commonDelta, []);
const report = 'reviews/ao-state-queued-day-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_QUEUED_DAY_BUDGET_CHARACTERIZATION', runs, common_production_delta: commonDelta,
  covered: 'Direct native state scene1/1:next-day markFireStarted holds its original read while an old-day clearDormant queues behind it. Start acknowledges next-day count1;queued clear rereads current file with old now,normalizes day backwards and persists old-day count0 while retaining new-day run/start timestamp. Cold next-day read returns count0. Separate selected actual Scheduler scene1/1 uses parsed dailyBudget1/cooldown0 and real discovery lock/native stores. Held markFireStarted read admits old-day clearActiveWorkCycleId into queue;first controlled Fire completes with count0. Same Scheduler admits a second Fire,then count1 blocks third tick. Both lock and pending calls drain. No first direct-case rerun in b.',
  source_review: 'mutateState reads fresh committed storage inside queue but captures caller now before queue wait. read resets budget whenever persisted day differs from supplied day,including backwards. clearDormant/clearActiveWorkCycleId then write normalized state when clearing an existing field. markFireCompleted also reads with supplied time. Serialization prevents stale object overwrite but does not establish monotonic budget day. Existing normalization and prelock UTC-refresh tests cover distinct sequential/evaluation schedules.',
  interpretation: 'Passing characterization asserts observed budget loss,not daily-budget safety. Owner must define clock/day semantics across delayed state operations and ensure cleanup cannot erase a newer-day budget. No new canonical defect,production repair or AO cross-process contract assigned. The explicit old-day argument models delayed caller time;no claim that this exact ordering has been observed in a real UI/OS clock.',
  limits: 'One process/two native store instances/fixed injected Dates. Scheduler uses controlled Fire delegating native completion;no DiscoveryFire phases,real Gateway/model/tool/provider/workspace effects. No real midnight timer,clock synchronization,backward wall-clock policy,cross-process or crash durability proof. b captures expanded import closure because it adds Scheduler;common production inputs unchanged. Author evidence pending independent review;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Native Queued-Day Budget\n\n' + [result.status,
  result.covered, result.source_review, result.interpretation, result.limits,
  'Separate a1/1 strict0/209 and selected-b1/1 strict0/1366;source correspondence recorded individually.1020 runs/490 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effects.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + runs.map(({ files, ...run }) => JSON.stringify({ ...run, review_report: report })).join('\n'));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-QUEUED-DAY-BUDGET-20261025', status: result.status,
  report, owner_disposition: 'DELAYED_CALLER_DAY_VS_NEWER_BUDGET_ORDERING_PENDING', independent_review: 'NOT_DISPATCHED',
  whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/PERSIST/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/CONF/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_queued_day_budget_20261025 = { report, receipts: runs.map(run => run.receipt), status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO queued-day native1/1 +selected Scheduler1/1:old-day cleanup resets committed new-day count1->0;actual dailyBudget1 admits2 controlled Fires,third blocks. Strict0/209 and0/1366;characterization,clock/day owner policy pending.1020 runs/490 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1020, coordination: 490, files: runs.map(run => run.files.length), linked, production_delta: commonDelta }));
