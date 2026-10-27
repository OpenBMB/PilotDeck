import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-query-boundary-e'); assert.equal(run.exit_code, 1);
const name = 'W5 0730 public Always-On apply refuses unknown persisted cycle status before Gateway effect and source rewrite';
assert.ok(run.failing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0730-ao-cycle-enum', defect_id: 'W5-AO-09', status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', assertions: [name],
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR'],
  source: ['src/always-on/storage/WorkCycleStore.ts:33', 'src/always-on/runtime/DiscoveryFire.ts:277', 'src/always-on/runtime/DiscoveryFire.ts:317'],
  test: 'tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts',
  actual: 'Native schemaVersion1 cycle index containing future-cycle-status is accepted by public applyCycle. One apply Gateway request sees already-rewritten result_unknown; success restores future enum but original index bytes differ. Local project file remains unchanged and override releases.',
  expected: 'Unknown persisted cycle enum must refuse before apply dispatch or source rewrite, retaining original unsupported state for reconciliation.',
  remaining: 'No production repair. Local real diff generation plus injected Gateway only, no actual project apply; other known cycle statuses and cross-process admission require separate proof.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false,
  independent_review: 'W4 pending', denominator: 'Added findings outside original67' };
const defect = { id: entry.defect_id, canonical_id: entry.defect_id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  summary: 'Public apply accepts unknown persisted cycle status, rewrites uncertainty and dispatches original apply effect.',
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
