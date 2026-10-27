import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-query-boundary-c'); assert.equal(run.exit_code, 1);
const name = 'W5 0725 concurrent public Always-On reruns admit at most one execution for the same original ready plan';
assert.ok(run.failing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0725-ao-concurrent-rerun', defect_id: 'W5-AO-07', status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', assertions: [name],
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/AlwaysOnRuntime.ts:333', 'src/always-on/runtime/DiscoveryFire.ts:384', 'src/always-on/runtime/DiscoveryFire.ts:474'],
  test: 'tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts',
  actual: 'Two public same-runtime rerunPlan calls read original native ready plan before either claim. Barrier only delays original getRecord return, preserving both actual reads. Both then submit distinct concurrent-1.execute and concurrent-2.execute for the same plan/cycle. Both local phases finish/cleanup; original history contains both executions.',
  expected: 'Concurrent admissions of one original ready plan must admit at most one execution; competing attempt must refuse or wait and recheck the claim before effect.',
  remaining: 'No production repair; local deterministic read race only, no external model/business effect or cross-process transaction proof. Sequential AO03 unknown refusal remains independently valid and distinct.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false,
  independent_review: 'W4 pending', denominator: 'Added findings outside original67' };
const defect = { id: entry.defect_id, canonical_id: entry.defect_id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  summary: 'Concurrent public reruns execute the same original ready plan twice because status read and claim are not one admission owner.',
  source: entry.source, first_red: run.run_id, artifact: run.artifact, test: entry.test, assertions: entry.assertions,
  actual: entry.actual, expected: entry.expected, owner: 'W5 Always-On evidence; new production repair not authorized in this supplement',
  independent_review: 'W4 pending', note: 'Preserve first red outside original67; no changes to original six repair dispositions or production files.' };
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
