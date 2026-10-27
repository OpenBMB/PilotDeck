import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1010); assert.equal(rows('coordination-requests.jsonl').length, 487);
const runs = ['a', 'b'].map((suffix, index) => {
  const artifact = join(artifacts, 'r3300-ao-finalize-overlap-20261025-' + suffix);
  const run = json(join(artifact, 'receipt.json')), types = json(join(artifact, 'focused-types-3810.json'));
  assert.deepEqual(run.counts, { tests: index + 1, pass: index + 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  const files = json(join(artifact, 'candidate.json')).files;
  const currentDifferences = files.filter(file => !readFileSync(join(artifact, file)).equals(readFileSync(join(root, file))));
  assert.deepEqual(currentDifferences, index ? [] : ['tests/nonfrontend-conformance/W5-ao-finalize-overlap-20261025.spec.ts']);
  return { ...run, receipt: join(artifact, 'receipt.json'), focused_types: types, files, current_differences: currentDifferences };
});
assert.deepEqual(runs[0].files, runs[1].files);
const productionDelta = runs[1].files.filter(file => file.startsWith('src/') && !readFileSync(join(runs[0].cwd, file)).equals(readFileSync(join(runs[1].cwd, file))));
assert.deepEqual(productionDelta, []);
const report = 'reviews/ao-finalize-overlap-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_PUBLIC_NATIVE_FINALIZATION_OVERLAP_CHARACTERIZATION', runs,
  selected_run: runs[1].run_id, production_delta: productionDelta,
  covered: 'Two independent DiscoveryPlanService instances finalize one queued native cycle using the same execution token. Both completed callers enter identical workspace-disposal callbacks before either native cycle/index/state changes. Releasing second then first gives two fulfilled applied acknowledgments,two disposal calls and two native state-clear calls,one original queue event. Cold cycle applied/plan archived/pointer absent,budget/run retained. Later sequential duplicate has no writes/cleanup. Separate held native read returns original applying snapshot to failed finalization after completed finalization has acknowledged applied,archived plan and cleared state. Late failure then changes current cycle back to active;plan/state bytes+mtime remain completed values,and explicit requeue refuses INVALID_STATE.',
  lineage: 'Plan-lifecycle20261024 proved sequential repeated finalize only and explicitly left overlapping transitions unproved. Stale-finalize-token20261025 used different generations in sequence;this successor uses the same original token and overlapping native reads/cleanup. Archive-queue and partial-finalize evidence remain separate. a1/1 and b2/2 are successful characterization executions;first case repeated in b receives no additional coverage credit.',
  interpretation: 'Per-store mutation queues do not fence the service read/check/cleanup/update transition. Sequential idempotence does not establish concurrent cleanup-once or terminal-state monotonicity. These passing tests assert observed behavior,not desired concurrency safety. Domain owner must disposition allowed result ordering/receipt and cleanup ownership before repair;no new unconditional canonical defect or production edit.',
  limits: 'Same process/native files with held original read and controlled cleanup callbacks. Callback entry is not physical workspace deletion or release proof;no business apply/Gateway/AgentLoop/model/provider call. Not cross-process AO CAS,crash recovery or a Cron requirement extension. No specification of arbitrary conflicting terminal result precedence. Original reds and parent denominators retained;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Public Native Finalization Overlap\n\n' + [result.status + ';selected b2/2 strict0/213;16 frozen inputs current-equal.',
  result.covered, result.lineage, result.interpretation, result.limits,
  '1012 runs/488 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;no production/other-owner edit,cross-chat send or external effects.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + runs.map(({ files, ...run }) => JSON.stringify({ ...run, review_report: report })).join('\n'));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-FINALIZATION-OVERLAP-20261025', status: result.status,
  report, selected_receipt: runs[1].receipt, owner_disposition: 'RESULT_ORDERING_AND_CLEANUP_OWNERSHIP_PENDING',
  independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/PERSIST/BOUNDARY', 'always-on/ENTITY/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_finalization_overlap_20261025 = { report, receipt: runs[1].receipt, status: result.status,
    physical_cleanup_tested: false, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO concurrent native finalize selected-b2/2 strict0/213:duplicate completed calls enter cleanup twice;held failed snapshot changes applied->active after plan archived/state cleared. Characterization,owner policy pending;no production delta.1012 runs/488 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1012, coordination: 488, files: runs[1].files.length, linked, production_delta: productionDelta }));
