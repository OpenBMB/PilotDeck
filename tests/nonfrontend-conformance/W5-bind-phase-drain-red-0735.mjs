import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-query-boundary-f'); assert.equal(run.exit_code, 1);
const name = 'W5 0735 Always-On public stop waits original admitted phase event writes before reporting drained';
assert.ok(run.failing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0735-ao-phase-event-drain', defect_id: 'W5-AO-10', status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', assertions: [name],
  clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/DiscoveryFire.ts:235', 'src/always-on/runtime/AlwaysOnRuntime.ts:314'],
  test: 'tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts',
  actual: 'Six original admitted phase-event append promises remain held after public rerun completion; public runtime.stop resolves before their release. Releasing the gate then awaits every original native append successfully, excluding failed-I/O or leftover-test-resource explanations.',
  expected: 'Lifecycle drain completion must await admitted original phase-event writes, or explicitly expose incomplete event persistence rather than report full drain.',
  remaining: 'No production repair. Deterministic delayed native append only, no SIGKILL data-loss experiment, power-loss durability or provider flush API proof. Prior advisory failures preserve business success but do not establish event drain.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false,
  independent_review: 'W4 pending', denominator: 'Added findings outside original67' };
const defect = { id: entry.defect_id, canonical_id: entry.defect_id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  summary: 'Always-On stop does not drain admitted phase-event persistence promises detached by emitEvent.',
  source: entry.source, first_red: run.run_id, artifact: run.artifact, test: entry.test, assertions: entry.assertions,
  actual: entry.actual, expected: entry.expected, owner: 'W5 Always-On evidence; new production repair not authorized in this supplement',
  independent_review: 'W4 pending', note: 'Preserve first red outside original67; original six repair dispositions unchanged; no production edit.' };
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
for (const [path, value] of [[base + '/defects.jsonl', defect], [base + '/reviews/query-counterexamples-0725.jsonl', entry]]) {
  const old = readFileSync(path, 'utf8').trim().split('\n'); assert.ok(!old.map(JSON.parse).some(row => row.id === value.id));
  update(path, old.at(-1), old.at(-1) + '\n' + JSON.stringify(value));
}
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.query_counterexamples_0725 ??= { report: 'reviews/query-counterexamples-0725.md', evidence: [], original_remaining_preserved: row.remaining, whole_clause_pass: false };
  row.query_counterexamples_0725.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
