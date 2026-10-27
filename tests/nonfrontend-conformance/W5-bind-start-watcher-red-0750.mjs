import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const first = runs.find(row => row.run_id === 'W5-0503-query-boundary-h'); const run = runs.find(row => row.run_id === 'W5-0503-query-boundary-i');
const name = 'W5 0750 Always-On scheduler stopped during native dormancy restore does not acquire a late watcher';
for (const selected of [first, run]) { assert.equal(selected.exit_code, 1); assert.deepEqual(selected.drift, []); assert.ok(selected.failing.some(line => line.endsWith(name))); }
const entry = { id: 'W5-0750-ao-start-late-watcher', defect_id: 'W5-AO-12', status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', assertions: [name],
  clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/DiscoveryScheduler.ts:48', 'src/always-on/runtime/DiscoveryScheduler.ts:212', 'src/always-on/runtime/SignalWatcher.ts:43'],
  test: 'tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts',
  actual: 'Scheduler start holds original native dormant-state read after decoding. Public stop resolves with zero watcher acquisitions. Releasing the original read lets maybeRestoreDormancy acquire one watcher after stop. runTickOnce still refuses/no fire. A second stop closes that late watcher, and builtin watch binding is restored before the final zero-late-acquisition assertion fails.',
  expected: 'Once scheduler stop completes, a pending original startup read must not create a new owned watcher; startup and stop must coordinate or recheck stopped before resource acquisition.',
  remaining: 'Native persisted state plus delayed read, fake fs.watch acquisition counter, no real OS watcher leak/resource exhaustion proof. h first red used a dynamically sufficient but incomplete typed dependency object; i adds required native cycleStore and removes unused sessionCatalog, retains the same valid late-acquisition failure. No production repair.',
  run_id: first.run_id, artifact: first.artifact, candidate: first.candidate, confirmation: { run_id: run.run_id, artifact: run.artifact, candidate: run.candidate },
  whole_clause_pass: false, independent_review: 'W4 pending', denominator: 'Added findings outside original67' };
const defect = { id: entry.defect_id, canonical_id: entry.defect_id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  summary: 'Always-On scheduler pending dormancy restore acquires a watcher after stop has resolved.', source: entry.source,
  first_red: first.run_id, artifact: first.artifact, confirmation: entry.confirmation, test: entry.test, assertions: entry.assertions,
  actual: entry.actual, expected: entry.expected, owner: 'W5 Always-On evidence; new production repair not authorized in this supplement',
  independent_review: 'W4 pending', note: 'Preserve first red outside original67 and typed confirmation; original six repair dispositions unchanged; no production edit.' };
const patches = new Map(); const update = (path, before, after) => {
  patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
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
