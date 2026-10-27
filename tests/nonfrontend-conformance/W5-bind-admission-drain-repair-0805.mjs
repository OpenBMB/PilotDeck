import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const runs = read(base + '/runs.jsonl').map(JSON.parse); const repair = runs.find(row => row.run_id === 'W5-0503-query-boundary-m');
const regression = runs.find(row => row.run_id === 'W5-0503-local-ce');
for (const run of [repair, regression]) { assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); }
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const fixed = ['W5-AO-07', 'W5-AO-10']; const repaired = new Map();
for (const line of read(base + '/reviews/query-counterexamples-0725.jsonl')) {
  const entry = JSON.parse(line); if (!fixed.includes(entry.defect_id)) continue;
  for (const name of entry.assertions) assert.ok(repair.passing.some(value => value.endsWith(name)));
  entry.status = 'AUTHOR_COUNTEREXAMPLE_REPAIRED_PENDING_REVIEW'; entry.repair_evidence = { run_id: repair.run_id, artifact: repair.artifact, candidate: repair.candidate,
    regression_run_id: regression.run_id, report: 'reviews/admission-drain-repair-0805.md' };
  entry.remaining = 'Original first red preserved. R4 authorization reaffirmed07:34. Same-process original plan admission and owned advisory event drain repaired; W4 review pending. No cross-process lock, forced deadline or durable event success on refusal claim.';
  repaired.set(entry.id, entry); update(base + '/reviews/query-counterexamples-0725.jsonl', line, JSON.stringify(entry));
}
for (const line of read(base + '/defects.jsonl')) {
  const entry = JSON.parse(line); if (!fixed.includes(entry.id)) continue;
  entry.status = 'FIXED_PENDING_REVIEW'; entry.owner = 'W5 original DiscoveryFire/AlwaysOnRuntime owners; R4 authorization reaffirmed07:34';
  entry.repair_evidence = [...repaired.values()].find(value => value.defect_id === entry.id).repair_evidence;
  update(base + '/defects.jsonl', line, JSON.stringify(entry));
}
const entries = [
  { id: 'W5-0805-ao-rerun-exclusive-reentry', assertions: ['W5 0805 same native plan rerun is exclusive across runtimes and failure releases admission for original retry'],
    clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'],
    covered: 'Two runtime instances share one native plan path. First original read held then rejects original Error; second instance refuses concurrent same plan without dispatch. Once failure settles, second retries original ready plan successfully, exactly execute/report and one original history. Admission is released in finally.',
    remaining: 'Same-process path/plan lock only; no cross-process exclusion or storage-provider physical identity beyond canonical paths. No automatic replay after executing/result_unknown claim.' },
  { id: 'W5-0805-ao-event-refusal-drain', assertions: ['W5 0805 Always-On stop drains all admitted advisory event refusals and preserves original business history'],
    clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'All original phase appends held and later reject. Public rerun completes business success; stop stays pending until every original append settles. Original plan completed_no_report and one executed history/no fabricated business error survive. Prior success-delay counterexample now passes separately.',
    remaining: 'Advisory rejected writes remain observation loss, not durable success. No forced cancellation, deadline/fsync/kill or provider flush guarantee.' },
].map(entry => ({ ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', source: ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'],
  test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts', run_id: regression.run_id, artifact: regression.artifact, candidate: regression.candidate,
  whole_clause_pass: false, independent_review: 'W4 pending' }));
for (const entry of entries) for (const name of entry.assertions) assert.ok(regression.passing.some(value => value.endsWith(name)));
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = read(ledger); assert.equal(old.length, 98);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of read(base + '/clauses.jsonl')) {
  const row = JSON.parse(line); let changed = false;
  for (const value of row.query_counterexamples_0725?.evidence ?? []) if (repaired.has(value.id)) { Object.assign(value, repaired.get(value.id)); changed = true; }
  const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id));
  if (selected.length) { row.continuation_0503.evidence.push(...selected); changed = true; }
  if (changed) update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
