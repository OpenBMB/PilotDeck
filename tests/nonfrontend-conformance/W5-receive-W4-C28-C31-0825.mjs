import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const reports = [ ['W4-C28', 'lifecycle-review-0755', 4], ['W4-C29', 'query-review-0800', 8], ['W4-C30', 'admission-drain-review-0805', 6], ['W4-C31', 'supplement-review-0810', 2] ];
const received = new Map();
for (const [coordination_id, name, count] of reports) {
  const path = 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/' + name + '.json'; const report = JSON.parse(readFileSync(path, 'utf8'));
  const run = report.independent; assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, count); assert.deepEqual(run.captured_drift, []);
  assert.equal(report.whole_clause_acceptance, false); assert.equal(report.current_whole_dependency_closure_accepted, false);
  for (const anchor of run.anchors) assert.equal(readFileSync(anchor.log, 'utf8').split('\n')[anchor.line - 1], anchor.text);
  for (const disposition of report.dispositions ?? []) {
    assert.equal(disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.equal(disposition.whole_clause_acceptance, false);
    received.set(disposition.id, { coordination_id, disposition: disposition.status, report: path, review: report.review,
      independent_run: run.id, actual_started: run.started, actual_ended: run.ended, actual_counts: run.counts, log: run.log,
      limits: disposition.limits ?? disposition.boundary, captured_candidate_only: true, whole_clause_acceptance: false });
  }
  if (coordination_id === 'W4-C31') { assert.equal(run.named_assertions.length, 1); assert.equal(run.file_container_count, 1); }
}
assert.equal(received.size, 8);
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
for (const line of read(base + '/defects.jsonl')) { const row = JSON.parse(line); if (!received.has(row.id)) continue;
  assert.equal(row.status, 'FIXED_PENDING_REVIEW'); row.independent_review_received_0825 = received.get(row.id); update(base + '/defects.jsonl', line, JSON.stringify(row)); }
const entries = new Map();
for (const line of read(base + '/reviews/query-counterexamples-0725.jsonl')) { const row = JSON.parse(line); if (!received.has(row.defect_id)) continue;
  row.independent_review_received_0825 = received.get(row.defect_id); entries.set(row.id, row); update(base + '/reviews/query-counterexamples-0725.jsonl', line, JSON.stringify(row)); }
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); let changed = false;
  if (process.argv[2] === 'clauses' && row.subrequirement_id !== process.argv[3]) continue;
  for (const entry of row.query_counterexamples_0725?.evidence ?? []) if (entries.has(entry.id)) { Object.assign(entry, entries.get(entry.id)); changed = true; }
  if (changed) update(base + '/clauses.jsonl', line, JSON.stringify(row)); }
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
