import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const path = 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/cron-scheduler-start-review-0920.json';
const report = JSON.parse(readFileSync(path, 'utf8')); const run = report.independent;
assert.equal(report.disposition.id, 'W5-CR-07'); assert.equal(report.disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED');
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 3); assert.deepEqual(run.captured_drift, []);
assert.equal(report.disposition.valid_new_first_red_count, 2); assert.equal(report.independent_whole_clause_acceptance, false);
assert.equal(report.current_whole_dependency_closure_accepted, false);
for (const anchor of run.anchors) assert.equal(readFileSync(anchor.log, 'utf8').split('\n')[anchor.line - 1], anchor.text);
const received = { coordination_id: 'W4-C35', disposition: report.disposition.status, review: report.review, report: path,
  independent_run: run.id, actual_started: run.started, actual_ended: run.ended, counts: run.counts, log: run.log,
  limits: report.disposition.limits, captured_candidate_only: true, whole_clause_acceptance: false };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + JSON.stringify(after)]);
const ledger = base + '/reviews/cron-scheduler-start-0920.jsonl'; const before = read(ledger)[0]; const entry = JSON.parse(before);
assert.equal(entry.status, 'FIXED_PENDING_REVIEW'); if (process.argv[2] !== 'clauses') assert.ok(!entry.independent_review_received_0935); entry.independent_review_received_0935 = received; update(ledger, before, entry);
for (const line of read(base + '/defects.jsonl')) { const row = JSON.parse(line); if (row.id !== entry.defect_id) continue;
  row.independent_review_received_0935 = received; row.repair_evidence = entry; update(base + '/defects.jsonl', line, row); }
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); if (!row.cron_scheduler_start_0920) continue;
  if (process.argv[2] === 'clauses' && row.subrequirement_id !== process.argv[3]) continue;
  row.cron_scheduler_start_0920.evidence = entry; update(base + '/clauses.jsonl', line, row); }
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) =>
  '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
