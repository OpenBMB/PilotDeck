import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const runs = read(base + '/runs.jsonl').map(JSON.parse); const repair = runs.find(row => row.run_id === 'W5-0503-query-boundary-l');
const regression = runs.find(row => row.run_id === 'W5-0503-local-cd');
for (const run of [repair, regression]) { assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); }
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const fixed = ['W5-CR-04', 'W5-AO-06', 'W5-AO-08', 'W5-AO-09']; const repaired = new Map();
for (const line of read(base + '/reviews/query-counterexamples-0725.jsonl')) {
  const entry = JSON.parse(line); if (!fixed.includes(entry.defect_id)) continue;
  for (const name of entry.assertions) assert.ok(repair.passing.some(value => value.endsWith(name)));
  entry.status = 'AUTHOR_COUNTEREXAMPLE_REPAIRED_PENDING_REVIEW'; entry.repair_evidence = { run_id: repair.run_id, artifact: repair.artifact, candidate: repair.candidate,
    regression_run_id: regression.run_id, report: 'reviews/query-repair-0800.md' };
  entry.remaining = 'Original first red preserved. User07:34 reaffirmed R4 repair authorization; repaired in original native storage owners. Selected repair/regression greens only; W4 review pending. No complete shape/platform/cross-process acceptance.';
  repaired.set(entry.id, entry); update(base + '/reviews/query-counterexamples-0725.jsonl', line, JSON.stringify(entry));
}
for (const line of read(base + '/defects.jsonl')) {
  const entry = JSON.parse(line); if (!fixed.includes(entry.id)) continue;
  entry.status = 'FIXED_PENDING_REVIEW'; entry.owner = 'W5 original native storage owners; R4 authorization reaffirmed07:34';
  entry.repair_evidence = [...repaired.values()].find(value => value.defect_id === entry.id).repair_evidence;
  update(base + '/defects.jsonl', line, JSON.stringify(entry));
}
const name = 'W5 0800 native query enum admission preserves supported records and refuses unsupported input without rewrite';
assert.ok(regression.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0800-native-query-admission', status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name],
  clauses: ['cron/PERSIST/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR'],
  source: ['src/cron/storage/CronTaskStore.ts', 'src/always-on/storage/AlwaysOnEventStore.ts', 'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/WorkCycleStore.ts'],
  test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts', covered: 'Cold native reads accept all seven declared plan statuses and five cycle statuses. Missing persisted status refuses without rewrite. Future event phase, invalid timestamp, empty run and missing event/project IDs refuse without rewrite; malformed JSON still skips before one valid event. Cron zero/negative bound returns none and positive1 preserves original run.',
  remaining: 'Selected enum and event required-field admission only, not complete record schema or optional-field validation. No cross-process/platform durability. cc fixture omitted updateStatus now argument, retained; corrected cd3/3 includes separate original cold-query regressions.',
  run_id: regression.run_id, artifact: regression.artifact, candidate: regression.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = read(ledger); assert.equal(old.length, 97);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of read(base + '/clauses.jsonl')) {
  const row = JSON.parse(line); let changed = false;
  for (const value of row.query_counterexamples_0725?.evidence ?? []) if (repaired.has(value.id)) { Object.assign(value, repaired.get(value.id)); changed = true; }
  if (entry.clauses.includes(row.subrequirement_id)) { row.continuation_0503.evidence.push(entry); changed = true; }
  if (changed) update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const selected = process.argv[2];
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => selected === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
