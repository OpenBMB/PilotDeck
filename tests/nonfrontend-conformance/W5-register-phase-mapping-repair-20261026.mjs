import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const ledger = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const report = 'reviews/ao-durable-phase-session-repair-20261026.md';
const supplement = 'reviews/durable-wire-and-r73-consumed-20261026.md';
const rows = file => readFileSync(join(ledger, file), 'utf8').trim().split('\n').map(JSON.parse);
const wire = JSON.parse(readFileSync(join(artifacts, 'gateway-durable-wire-query-20261026/receipt.json')));
const initial = JSON.parse(readFileSync(join(artifacts, 'ao-durable-phase-session-repair-20261026/receipt.json')));
const final = JSON.parse(readFileSync(join(artifacts, 'ao-durable-phase-session-repair-20261026-c/receipt.json')));
const b = join(artifacts, 'ao-durable-phase-session-repair-20261026-b');
const log = readFileSync(join(b, 'test.log'), 'utf8');
assert.ok(log.includes('# pass 3') && log.includes('# fail 0'));
const type = JSON.parse(readFileSync(join(artifacts, 'ao-durable-phase-session-repair-20261026-c/types.json')));
assert.equal(type.diagnostics, 0); assert.equal(final.phaseObservations.length, 1);
const newRuns = [
  { ...wire, receipt: join(artifacts, 'gateway-durable-wire-query-20261026/receipt.json'), review_report: supplement },
  { ...initial, run_id: initial.run_id + '-A', receipt: join(artifacts, 'ao-durable-phase-session-repair-20261026/receipt.json'), review_report: report,
    original_red: final.original_red, superseded_by: final.run_id + '-C' },
  { run_id: final.run_id + '-B', candidate: join(b, 'candidate.json'), artifact: join(b, 'test.log'), review_report: report,
    classification: 'BEHAVIOR_3_OF_3_THEN_RUNNER_PUBLIC_REDACTION_ASSERTION_FAILURE',
    behavior_counts: { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 }, wrapper_exit_code: 1,
    types: join(b, 'types.json'), type_diagnostics: 22, type_boundary: 'Runtime-only capture omitted type-only sources;not product type failure',
    independent_acceptance: false, whole_clause_pass: false, parent_acceptance: 0 },
  { ...final, run_id: final.run_id + '-C', receipt: join(artifacts, 'ao-durable-phase-session-repair-20261026-c/receipt.json'), review_report: report,
    type_diagnostics: 0, type_sources: type.sources, types: join(artifacts, 'ao-durable-phase-session-repair-20261026-c/types.json') },
];
const existing = new Set(rows('runs.jsonl').map(row => row.run_id));
assert.ok(newRuns.every(row => !existing.has(row.run_id)));
const coordination = [
  { request_id: 'W5-AO-DURABLE-PHASE-SESSION-REPAIR-W4-20261026', status: 'AUTHORIZED_REPAIR_FROZEN_AUTHOR_PASS_W4_NONAUTHOR_REVIEW_REQUESTED',
    report, receipt: newRuns[3].receipt, original_red: final.original_red,
    request: 'Review exact frozen-c:unchanged real public rerunPlan producer/drain/cold Gateway plus missing admission/foreign mapping controls;3/3 natural0;types0/214. No fabricated parent/session;both pages six original facts. Cron event unsupported remains uncovered.',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-W4-R73-FINITE-CONSUMED-20261026', status: 'EXISTING_INDEPENDENT_BOUNDED_EVIDENCE_CONSUMED_NO_RERUN', report: supplement,
    source: 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/finite-remainder-review-0031.json',
    consumed: ['F01 1/1', 'F02 activation 1/1', 'F02 restoration 1/1', 'F10 2/2', 'F12e owner1/1', 'F13 historical read-only'],
    new_behavior_runs: 0, duplicate_run_credit: 0, second_connection_close_gap_open: true,
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-W6-UNIFIED4EFG-READONLY-20261026', status: 'CANCELLED_RECEIPTS_PRESERVED_NO_CURRENT_ASSEMBLY_ACCEPTANCE', report: supplement,
    result: 'e0pass2cancelled;f5pass2cancelled;g1pass1cancelled;all exit1;g cancellation adapter differs from current. No new execution/C4 self-signing.',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
];
const additions = {
  'runs.jsonl': newRuns,
  'coordination-requests.jsonl': coordination,
  'changes.jsonl': [{ change_id: 'W5-AO-DURABLE-MAPPING-REPAIR-WIRE-R73-20261026', report, supplement,
    authority: 'Explicit user delegation10:47 authorizes W5 domain production repair and W4 handoff',
    production_edits: final.production_edits, runs_added: 4, coordination_added: 3, original_reds_preserved: true,
    whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }],
  'defects.jsonl': [{ id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-01', canonical_id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-01',
    supplemental: true, successor_status_update: true, priority: 2, status: 'AUTHORIZED_REPAIR_AUTHOR_PASS_PENDING_W4_NONAUTHOR',
    report, receipt: newRuns[3].receipt, original_red: final.original_red, source: final.production_edits,
    original_red_preserved: true, independent_acceptance: false, whole_clause_pass: false, parent_acceptance: 0 }],
};
for (const [file, values] of Object.entries(additions)) {
  const path = join(ledger, file), old = readFileSync(path, 'utf8'), last = old.trimEnd().split('\n').at(-1);
  const patch = '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n'
    + values.map(row => '+' + JSON.stringify(row) + '\n').join('') + '*** End Patch\n';
  execFileSync('apply_patch', [], { input: patch });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length,
  changes: rows('changes.jsonl').length, defects_physical: rows('defects.jsonl').length,
  added_runs: newRuns.map(row => row.run_id), parent_acceptance: 0, whole_clause_pass: false, goal_status: 'active' }));
