import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 967); assert.equal(rows('coordination-requests.jsonl').length, 455);
const runs = ['a', 'b', 'c'].map(suffix => {
  const dir = join(artifacts, 'r3300-cron-gateway-stale-snapshot-20261025-' + suffix);
  const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json'));
  assert.equal(run.exit_code, suffix === 'c' ? 0 : 1); assert.deepEqual(run.drift, []);
  assert.equal(types.diagnostics, 0); assert.equal(types.sources, 1491);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  return { ...run, receipt, focused_types: types,
    evidence_classification: suffix === 'c' ? 'AUTHOR_EXECUTED_PUBLIC_GATEWAY_UPDATE_FENCES_STALE_SCHEDULER' : 'EXCLUDED_FIXTURE_FAILURE' };
});
const final = runs[2], candidate = json(final.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(final.cwd, file))), file);
const diagnostic = JSON.parse(read(final.artifact).split('\n').find(line => line.startsWith('# {"pids"')).slice(2));
assert.equal(new Set(diagnostic.pids).size, 2);
assert.deepEqual({ ...diagnostic, pids: [] }, { pids: [], snapshotRevision: 0, committedRevision: 1,
  staleUpdate: 'conflict', nativeExecutionLockEntered: true, submits: 0, coldRuns: 0, workersExited: 2 });
const report = 'reviews/cron-gateway-stale-snapshot-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_PUBLIC_GATEWAY_UPDATE_FENCES_STALE_SCHEDULER', runs, diagnostic,
  frozen_inputs: candidate.files.length,
  covered: 'Two actual local Gateway/ProjectAutomationBundle/native Manager processes share private home/project. Scheduler process advances injected clock2026->2100 and holds already-read scheduled revision0 snapshot. Other Gateway public cronUpdate expectedRevision0 commits revised future message/schedule revision1, then repeated expectedRevision0 receives explicit conflict; editor stops/exits0. Release original stale snapshot: native execution lock operation is entered with no competing owner, but Fire matchesScheduledSnapshot rejects revision0 against stored revision1. Wait original operation return; scheduler public list sees revised scheduled revision1/history[], submits0/aborts0, and scheduler stops/exits0. Cold store retains revision1/message/future nextRunAt, no lastRunId and no history.',
  fixture_history: 'a0/1 strict0: injected executionFinished resolved during startup prepareTaskSessions native lock before intended tick. Early stop observed one abort on transient Fire registration. b restricts signal to clock2100 so waits intended native execution operation; all business/exit assertions passed, final nextRunAt comparison failed only .000Z versus Z normalization. c changes expected nextRunAt to Date.toISOString;1/1 strict0. Originals preserved. Neither fixture is product red/green or production repair.',
  reuse: 'Existing public Gateway two-writer update CAS and dual-scheduler same-snapshot claim are reused, not rerun. This adds the previously absent ordering: successful public edit occurs after another process reads scheduled snapshot but before execution lock. Demonstrates revision fencing beyond mere execution-lock contention.',
  remaining: 'Explicit public-for-tests Manager tick, injected clock and native list-result barrier; controlled borrowed Gateway would fail any turn submission. No actual Router/provider/channel/timer execution. One same-host local filesystem upgraded-provider task; no cross-host/network filesystem/old writer/crash or parent/shared-closure acceptance. Windows USER_EXCLUDED_NOT_TESTED. Multiwriter expectedRevision requirement stays mandatory.',
  whole_clause_pass: false, local_exhaustion_proven: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Public Gateway Update Fences Stale Scheduler\n\n' + [result.covered,
  'Final c1/1 strict0/1491; ' + candidate.files.length + ' frozen inputs current-equal. PIDs ' + diagnostic.pids.join(',') + '.',
  result.fixture_history, result.reuse, result.remaining,
  '970 runs/456 coordination/73 raw defects/531 clauses; original67/1096 unchanged. Goal ACTIVE; whole_clause_pass=false; local exhaustion not proven.'].join('\n\n') + '\n');
append('runs.jsonl', runs.map(run => ({ ...run, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-GATEWAY-STALE-SNAPSHOT-20261025', status: result.status, report,
  cross_chat_message_sent: false, whole_clause_pass: false }]);
const selectors = ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-03/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'];
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!selectors.includes(row.subrequirement_id)) continue;
  row.cron_gateway_stale_snapshot_20261025 = { report, receipt: final.receipt, assertions: final.passing,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, selectors.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 public Gateway edit/stale scheduler checkpoint:editor commits revision1 after other process reads revision0;old Fire enters native execution lock but refuses revision mismatch,submits0/history0,original edited task retained,both processes exited.Final c1/1 strict0/1491;two fixture failures preserved.970 runs/456 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 970, coordination: 456, frozen_inputs: candidate.files.length, diagnostic }));
