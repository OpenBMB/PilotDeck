import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const options = {
  CR08: ['R25-cron-runtime-start-d-independent', 'cron-runtime-start-0940', 'cron_runtime_start_0940', 4, 1],
  CR09: ['R26-cron-scheduler-tick-d-independent', 'cron-scheduler-tick-0955', 'cron_scheduler_tick_0955', 4, 1],
  CR10: ['R27-cron-runtime-admission-b-independent', 'cron-runtime-admission-1010', 'cron_runtime_admission_1010', 2, 2],
  CR11: ['R28-cron-recalculation-c-independent', 'cron-recalculation-1040', 'cron_recalculation_1040', 2, 1],
  CR12: ['R29-cron-mutation-drain-d-independent', 'cron-mutation-drain-1100', 'cron_mutation_drain_1100', 4, 1],
};
const [id, group, field, count, reds] = options[process.argv[2]];
const path = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/independent-reviews/' + id + '/review.json';
const report = JSON.parse(readFileSync(path, 'utf8')); const run = report.independent;
assert.equal(report.defect, 'W5-' + process.argv[2].replace(/^CR/, 'CR-'));
assert.equal(report.status, process.argv[2] + '_INDEPENDENTLY_VERIFIED_BOUNDED');
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, count); assert.deepEqual(run.captured_drift, []);
assert.equal(report.valid_first_red_count, reds); assert.equal(report.whole_clause_acceptance, false);
assert.equal(report.current_whole_dependency_closure_accepted, false); assert.deepEqual(report.blocking_findings, []);
for (const anchor of run.anchors) assert.equal(readFileSync(anchor.log, 'utf8').split('\n')[anchor.line - 1], anchor.text);
const received = { independent_id: id, disposition: report.status, review: report.review, report: path,
  independent_run: run.id, actual_started: run.started, actual_ended: run.ended, counts: run.counts, log: run.log,
  limits: report.limits, captured_candidate_only: true, whole_clause_acceptance: false, no_synthetic_W4_coordination_id: true };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + JSON.stringify(after)]);
const ledger = base + '/reviews/' + group + '.jsonl'; const before = read(ledger)[0]; const entry = JSON.parse(before);
assert.equal(entry.status, 'FIXED_PENDING_REVIEW'); if (process.argv[3] !== 'clauses') assert.ok(!entry.independent_review_received_1020);
entry.independent_review_received_1020 = received; update(ledger, before, entry);
for (const line of read(base + '/defects.jsonl')) { const row = JSON.parse(line); if (row.id !== entry.defect_id) continue;
  row.independent_review_received_1020 = received; row.repair_evidence = entry; update(base + '/defects.jsonl', line, row); }
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); if (!row[field]) continue;
  if (process.argv[3] === 'clauses' && row.subrequirement_id !== process.argv[4]) continue;
  row[field].evidence = entry; update(base + '/clauses.jsonl', line, row); }
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[3] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) =>
  '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
