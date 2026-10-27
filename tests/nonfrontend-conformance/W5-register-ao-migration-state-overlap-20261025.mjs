import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1028); assert.equal(rows('coordination-requests.jsonl').length, 494);
const testFile = 'tests/nonfrontend-conformance/W5-ao-migration-state-overlap-20261025.spec.ts';
const runs = ['a', 'b', 'c'].map((suffix, index) => {
  const dir = join(artifacts, 'r3300-ao-migration-state-overlap-20261025-' + suffix);
  const run = json(join(dir, 'receipt.json')), files = json(join(dir, 'candidate.json')).files;
  const types = json(join(dir, 'focused-types-3810.json'));
  assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, index === 0 ? 1 : 0);
  const differences = files.filter(file => !readFileSync(join(dir, file)).equals(readFileSync(join(root, file))));
  assert.deepEqual(differences, index === 2 ? [] : [testFile]);
  return { ...run, receipt: join(dir, 'receipt.json'), captured_inputs: files.length, current_differences: differences,
    focused_types: types, new_unique_assertion_credit: index === 0 ? 0 : 1,
    classification: index === 0 ? 'PRELIMINARY_CHARACTERIZATION_LEGACY_HANDLE_FIXTURE_TYPE_FAILURE' : 'FINAL_AUTHOR_SELECTED_NATIVE_CHARACTERIZATION' };
});
assert.ok(runs[2].command.includes('--test-name-pattern=^W5 AO held native start'));
const sourceFiles = json(runs[0].candidate).files.filter(file => file.startsWith('src/'));
for (const file of sourceFiles) for (const run of runs.slice(1)) {
  assert.ok(readFileSync(join(runs[0].cwd, file)).equals(readFileSync(join(run.cwd, file))));
}
const report = 'reviews/ao-migration-state-overlap-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_LEGACY_MIGRATION_STATE_WRITER_OVERLAP_CHARACTERIZATION', runs,
  covered: 'First native migration holds its second original state read result after cycle index commit. Distinct native StateStore.markFireStarted acknowledges count4->5,new run/time. Releasing migration direct state write restores count4/legacy run and removes new start timestamp while linking original cycle/plan. Cold migration retry is no-write and cannot restore lost acknowledgment. Reverse scene holds StateStore original read,then native migration fully acknowledges cycle/plan/state linkage. Releasing start restores legacy currentWorkspace and loses activeWorkCycleId while retaining count5/new run/time. Explicit cold migration repairs pointer using the same original cycle and preserves count5;cycle/plan bytes/ns mtimes remain unchanged. Separate final-b1/1 and selected-c1/1,strict0/211 each;first scene not rerun in c.',
  source: 'WorkCycleStore.migrateFromLegacy serializes cycle mutations only;its state read/write bypasses DiscoveryStateStore.mutateState queue. State six mutators share their own path queue;that protects only participating writers. Prior2120 migration/create queue and AO31 state queue evidence remain correct within their stated scopes. This exposes an additional direct writer boundary rather than contradicting their narrow assertions.',
  invocation_boundary: 'Scoped rg over src/always-on,src and ui/server/discovery-plans.js found migration definition but no production caller. Direct native public method is locally executable and tested;do not claim actual Gateway startup/Scheduler follows this schedule. No migration hook/repair introduced. Owner must decide whether/how migration is invoked and coordinated with state writers.',
  fixture_history: 'a1/1 behavior had one strict fixture diagnostic:deprecated plan workspace omitted required handle. b adds legacy-handle and passes1/1 strict0/211. c adds reverse scene and selects it only1/1 strict0/211. All common production inputs unchanged;no extra unique credit for preliminary a. Original artifacts retained.',
  limits: 'One process,two actual native stores,controlled post-read barriers,fixed date. No cross-process AO requirement,OS crash/partial write,power loss,physical workspace apply/dispose,Gateway/model/provider effect or naturally occurring Scheduler budget violation demonstrated. Characterization passes assert observed outcomes,not safety or new canonical defect. No production repair authority. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Legacy Migration And State Writer Overlap\n\n' + [result.status,result.covered,result.source,result.invocation_boundary,result.fixture_history,result.limits,
  '1031 runs/495 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + runs.map(run => JSON.stringify({ ...run, review_report: report })).join('\n'));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-MIGRATION-STATE-OVERLAP-20261025', status: result.status, report,
  owner_disposition: 'MIGRATION_INVOCATION_AND_SHARED_STATE_WRITER_COORDINATION_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/PERSIST/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-07/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_migration_state_overlap_20261025 = { report, receipts: runs.slice(1).map(run => run.receipt), status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native migration/state writer overlap:b1/1 loses acknowledged count5->4;c selected1/1 restores legacy workspace after migration ack,cold migration repairs same cycle. Strict0/211 each;no production invocation established.1031 runs/495 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1031, coordination: 495, captured: runs.map(run => run.captured_inputs), linked, unique_new_assertions: 2 }));
