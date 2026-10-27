import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const run = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse).find(row => row.run_id === 'W5-0503-query-boundary-g');
assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
const name = 'W5 0745 Always-On manager stop fences every project before awaiting the first admitted original run';
assert.ok(run.failing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0745-ao-manager-stop-admission', defect_id: 'W5-AO-11', status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', assertions: [name],
  clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/AlwaysOnManager.ts:187', 'src/always-on/runtime/AlwaysOnRuntime.ts:314'],
  test: 'tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts',
  actual: 'Manager stop waits project one original execute iterator before invoking stop on project two. During the pending stop, public rerunPlan for project two dispatches both original-parent.execute and original-parent.report and completes instead of refusing. Native stores and one shared Gateway; all original work is released/settled and overrides cleaned before the final assertion.',
  expected: 'A manager shutdown must fence admissions in every owned project before waiting for an admitted project run, so later-project public rerun during stop returns not_ready without Gateway dispatch.',
  remaining: 'No production repair. Two configured native projects and deterministic in-process iterator delay; no scheduled timer admission, cross-process shutdown or hung iterator/deadline claim. Separate single-runtime drain greens and detached phase-event AO10 remain valid within their own bounds.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false,
  independent_review: 'W4 pending', denominator: 'Added findings outside original67' };
const defect = { id: entry.defect_id, canonical_id: entry.defect_id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  summary: 'Always-On manager serial stop leaves later projects accepting public reruns while an earlier project drains.',
  source: entry.source, first_red: run.run_id, artifact: run.artifact, test: entry.test, assertions: entry.assertions,
  actual: entry.actual, expected: entry.expected, owner: 'W5 Always-On evidence; new production repair not authorized in this supplement',
  independent_review: 'W4 pending', note: 'Preserve first red outside original67; original six repair dispositions unchanged; no production edit.' };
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
