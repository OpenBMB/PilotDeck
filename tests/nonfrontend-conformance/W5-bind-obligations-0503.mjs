import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const rows = readFileSync(join(base, 'runs.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const definitions = [
  ['cron-native-controls', [0], 'f', ['cron/CALL/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts'], 'Native run-now/stop/delete and exact original session ownership.', 'Other control variants and real Gateway resource teardown remain open.'],
  ['cron-admission-rollback', [1], 'f', ['cron/LIFE/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts'], 'Selected-store admission failure preserves error and removes override.', 'Cleanup failure and external provider resources are untested.'],
  ['cron-terminal-failure', [2], 'h', ['cron/PERSIST/BEHAVIOR'], ['src/cron/runtime/CronFire.ts', 'src/cron/runtime/CronRuntime.ts'], 'Failed terminal append leaves claim; reconstructed runtime marks unknown without replay.', 'No abrupt killed-process or fsync guarantee.'],
  ['cron-rename-failure', [3], 'h', ['cron/PERSIST/BEHAVIOR'], ['src/cron/storage/CronTaskStore.ts'], 'Exact-path EIO preserves original bytes, cleans temporary file and permits next mutation.', 'Windows copy fallback and power-loss behavior unexecuted.'],
  ['ao-leases', [4], 'h', ['always-on/LIFE/BEHAVIOR'], ['src/always-on/runtime/ChannelLeaseRegistry.ts'], 'Project/channel/writer isolation, expiry, busy/idle and removal.', 'Registry is process-local; no durable or adapter-wide claim.'],
  ['ao-native-apply', [5], 'i', ['always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts'], 'Unknown cycle before effect, exact .apply abort, cleanup and retry refusal.', 'Injected Gateway only; no business apply or publication.'],
  ['ao-discovery-outcomes', [6], 'j', ['always-on/CALL/BEHAVIOR'], ['src/always-on/runtime/DiscoveryFire.ts'], 'No-plan and empty-terminal unknown history/state, exact contexts removed.', 'Successful plan-to-fresh-workspace full composition remains locally executable.'],
  ['ao-lock', [7], 'f', ['always-on/LIFE/BEHAVIOR'], ['src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/DiscoveryFire.ts'], 'Real exclusive lock and pre-fire state; second scheduler blocked; failure releases.', 'Cross-process contention and scheduled-timer drain differ from direct tick.'],
  ['ao-watcher', [8], 'f', ['always-on/LIFE/BEHAVIOR'], ['src/always-on/runtime/SignalWatcher.ts'], 'Ignore/debounce/close/cancel and no late callback on injected watch handle.', 'Native recursive watching and Linux resource behavior unexecuted.'],
  ['ao-tools', [9], 'g', ['always-on/CALL/BEHAVIOR'], ['src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'src/always-on/tool/AlwaysOnWorkspaceTool.ts'], 'Exact context, persisted plan and duplicate-plan/workspace refusal.', 'Provider injected; partial multi-file failure and concrete workspace creation open.'],
  ['cron-recovery', [10], 'a', ['cron/LIFE/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts'], 'Two reconstructed runtimes, one original unknown history, no replay.', 'Simulated interrupted state; not killed-process crash.'],
  ['cron-shutdown', [11], 'a', ['cron/LIFE/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts'], 'Original iterator drain/shared promise/exact abort and late admission refused.', 'Physical Gateway provider resource drain unexecuted.'],
  ['cron-migration', [12], 'b', ['cron/PERSIST/BEHAVIOR'], ['src/cron/storage/CronStoreMigration.ts'], 'Repeated actual migration rehomes original task/run/event without duplicate.', 'Future-schema migration fails separately; cross-process/partial failure open.'],
  ['cron-future-migration', [13], 'a', ['cron/PERSIST/BEHAVIOR'], ['src/cron/storage/CronStoreMigration.ts'], 'Counterexample: future schema rewritten to v1 and unknown fields lost.', 'W5-CR-02 requires separately authorized production repair.'],
  ['ao-migration', [14], 'a', ['always-on/PERSIST/BEHAVIOR'], ['src/always-on/storage/WorkCycleStore.ts'], 'Executed legacy linkage persists one cycle across fresh instances.', 'Partial multi-file write failure and cross-process migration unexecuted.'],
  ['ao-state-query', [15], 'a', ['always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], ['src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/storage/AlwaysOnEventStore.ts'], 'Cold state/history identity, day budget reset, since/limit and future version refusal.', 'Malformed event semantics, retention and durable completeness open.'],
  ['ao-unknown-refusal', [16], 'a', ['always-on/LIFE/BEHAVIOR'], ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts'], 'Unknown plan/cycle refuse public retry with zero Gateway submits.', 'All future enum/schema variants remain separate.'],
  ['config-gates', [17], 'a', ['cron/CONF/BEHAVIOR', 'always-on/CONF/BEHAVIOR'], ['src/cron/config/parseCronConfig.ts', 'src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryGates.ts'], 'Named default/diagnostic and ordered gate cases.', 'Full consumer binding and alternate runtime profiles open.'],
  ['cron-observation', [18], 'a', ['cron/PROJECTION/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts', 'src/agent/runtime/observation/EntityTracking.ts'], 'Actual mutation emits exact identity/revision into queryable same process sink.', 'Durable/cold-process query completeness, authorization/retention open.'],
  ['ao-composed-rerun', [19], 'e', ['always-on/ENTITY/BEHAVIOR', 'always-on/PROJECTION/BEHAVIOR'], ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts'], 'Execution/report exact phase IDs, original parent history, report, store linkage and same sink query.', 'Reuses existing workspace; fresh four-phase composition open.'],
  ['assembly', [20], 'c', ['cron/MAN/BEHAVIOR', 'always-on/MAN/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'], 'Selected structural version/scope and missing abortTurn rejection.', 'Full module graph versions/capabilities/activation rollback belongs to W1; local declared fields remain reviewable.'],
  ['cron-tool-error', [21], 'c', ['cron/CALL/BEHAVIOR'], ['src/cron/tool/CronUpdateTool.ts'], 'Original control error and context project override.', 'No network/HTTP path claim.'],
  ['cron-future-status', [22], 'c', ['cron/TYPES/BEHAVIOR'], ['src/cron/storage/CronTaskStore.ts'], 'Counterexample: future persisted status becomes scheduled.', 'W5-CR-03 requires separately authorized production repair.'],
];

const obligations = definitions.map(([id, indices, suffix, clauses, source, covered, remaining]) => {
  const run = rows.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.ok(run);
  const assertions = indices.map(index => names[index]);
  for (const name of assertions) assert.ok([...run.passing, ...run.failing].some(line => line.endsWith(name)), name);
  const failed = assertions.some(name => run.failing.some(line => line.endsWith(name)));
  return { id: 'W5-0503-' + id, status: failed ? 'CONFIRMED_PRODUCTION_COUNTEREXAMPLE' : 'AUTHOR_EXECUTED_BOUNDED',
    clauses, assertions, test: spec, source, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
    covered, remaining, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = [];
const add = (path, body) => patches.push('*** Add File: ' + join(cwd, path) + '\n' + body.split('\n').map(line => '+' + line).join('\n'));
const update = (path, oldLine, newLine) => patches.push('*** Update File: ' + join(cwd, path) + '\n@@\n-' + oldLine + '\n+' + newLine);
add(base + '/reviews/local-obligations-0503.jsonl', obligations.map(JSON.stringify).join('\n'));
const clausePath = base + '/clauses.jsonl';
for (const line of readFileSync(clausePath, 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = obligations.filter(entry => entry.clauses.includes(row.subrequirement_id));
  if (!selected.length) continue;
  assert.ok(!row.continuation_0503);
  row.continuation_0503 = { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false,
    evidence: selected.map(({ id, assertions, test, source, run_id, artifact, covered, remaining, status }) => ({ id, assertions, test, source, run_id, artifact, covered, remaining, status })),
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  update(clausePath, line, JSON.stringify(row));
}
const defects = [
  { id: 'W5-CR-02', source: 'src/cron/storage/CronStoreMigration.ts:131', expected: 'Unsupported future schema must not be destructively rewritten.', actual: 'schemaVersion 999 becomes 1 and future field disappears.', obligation: 'cron-future-migration', first_red: 'W5-0503-local-a' },
  { id: 'W5-CR-03', source: 'src/cron/storage/CronTaskStore.ts:221', expected: 'Unknown persisted task status must remain non-admissible or fail closed.', actual: 'future-status normalizes to scheduled.', obligation: 'cron-future-status', first_red: 'W5-0503-local-c' },
].map(entry => ({ ...entry, canonical_id: entry.id, status: 'CONFIRMED_OPEN_NO_PRODUCTION_REPAIR_AUTHORITY',
  owner: 'W5 cron production owner; repair authorization separate', independent_review: 'W4 pending',
  test: spec, artifact: obligations.find(row => row.id === 'W5-0503-' + entry.obligation).artifact,
  note: 'Original first red and copied source preserved. No production changes in this continuation.' }));
for (const [path, additions] of [
  [base + '/defects.jsonl', defects],
  [base + '/coordination-requests.jsonl', defects.map(defect => ({ request_id: defect.id + '-REPAIR',
    source_obligation_id: defect.id, owner_wave: 'W5', status: 'CONFIRMED_OPEN_NO_PRODUCTION_REPAIR_AUTHORITY',
    files: [defect.source], assertion: defect.expected, first_red: defect.first_red, artifact: defect.artifact,
    scope_note: 'W5-owned written coordination only; no external message sent. Independent disposition remains W4.' }))],
]) {
  const lines = readFileSync(path, 'utf8').trim().split('\n'); const last = lines.at(-1);
  assert.ok(!lines.some(line => additions.some(row => line.includes(row.id ?? row.request_id))));
  update(path, last, [last, ...additions.map(JSON.stringify)].join('\n+'));
}
for (const runId of ['W5-0503-w6-b', 'W5-0503-w6-next-a']) {
  const path = base + '/runs.jsonl'; const line = readFileSync(path, 'utf8').trim().split('\n').find(line => JSON.parse(line).run_id === runId);
  const run = JSON.parse(line); assert.equal(run.exit_code, 0);
  run.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; run.author_approval_required = false;
  run.review_report = runId === 'W5-0503-w6-b' ? 'reviews/W6/cli02-cli03-0503.md' : 'reviews/W6/search-picker-0503.md';
  update(path, line, JSON.stringify(run));
}
for (const entry of obligations) { assert.ok(existsSync(entry.artifact)); assert.ok(existsSync(entry.candidate)); }
const combined = new Map();
for (const patch of patches) {
  const newline = patch.indexOf('\n'); const header = patch.slice(0, newline);
  if (combined.has(header)) combined.set(header, combined.get(header) + '\n' + patch.slice(newline + 1));
  else combined.set(header, patch);
}
console.log('*** Begin Patch\n' + [...combined.values()].join('\n') + '\n*** End Patch');
