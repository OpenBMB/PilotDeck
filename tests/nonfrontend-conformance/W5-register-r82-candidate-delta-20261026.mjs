import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = file => fs.readFileSync(join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1248);
assert.equal(rows('coordination-requests.jsonl').length, 663);
assert.equal(rows('changes.jsonl').length, 294);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const receipt = join(artifacts, 'W4/remediation/R82-ao-real-entries-1217/receipt.json');
const review = JSON.parse(fs.readFileSync(receipt));
assert.equal(review.runs.length, 3);
for (const run of review.runs) {
  assert.equal(run.exit_code, 0);
  assert.equal(run.natural_exit, true);
  assert.equal(run.counts.pass, 1);
  assert.equal(run.counts.fail, 0);
  assert.deepEqual(run.source_drift, []);
  assert.deepEqual(run.preservation_drift, []);
}
assert.deepEqual(review.preservation_drift, []);
const candidate = join(artifacts, 'W6/remediation/final-integration-successor-a-20261026/PilotDeck');
const required = join(artifacts, 'W5/ao-all-phase-session-repair-20261026/fixed/candidate');
const old = join(artifacts, 'W5/ao-durable-phase-session-repair-20261026-c/candidate');
const roots = ['src/always-on/protocol/phaseSessionKey.ts', 'src/always-on/storage/AlwaysOnEntitySource.ts', 'src/always-on/runtime/DiscoveryFire.ts'];
for (const file of roots) {
  assert.ok(fs.readFileSync(join(candidate, file)).equals(fs.readFileSync(join(old, file))), file);
  assert.ok(!fs.readFileSync(join(candidate, file)).equals(fs.readFileSync(join(required, file))), file);
  assert.ok(fs.readFileSync(join(root, file)).equals(fs.readFileSync(join(required, file))), file);
}
const report = 'reviews/r82-consumed-final-candidate-delta-20261026.md';
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
const coordination = [
  { ...common, request_id: 'W5-R82-REAL-ENTRIES-CONSUMED-20261026', status: 'BOUNDED_NONAUTHOR_REVIEW_ACCEPTED_WITHOUT_RERUN', receipt,
    result: 'Original busy/enabled/disabled scenes each1/1 natural0;standalone sampler failure retained and exact supplementary recapture resolves observation only;no duplicate W5 run credit',
    final_union_accepted: false, phase_query_mapping_accepted: false },
  { ...common, request_id: 'W5-W6-FINAL-CANDIDATE-ALL-PHASE-DELTA-20261026', status: 'EXACT_FROZEN_INPUT_DISCREPANCY_COORDINATOR_ROUTING_REQUIRED', candidate, required_candidate: required, roots,
    observed: 'All three named final candidate roots equal old execute/report-only repair and differ from required all-five repair;workspace equals required roots',
    request: 'W6 incorporate only these three roots in a declared successor and include all-phase admission assertions;W4 independent review remains distinct. Include pending exact PlanTodo durable transcript source when delivered. Existing separate greens do not accept final union.',
    cron_multiple_independent_writers_required: true, expectedRevision_cross_process_required: true }
];
const changes = [{ ...common, change_id: 'W5-R82-CONSUMPTION-CANDIDATE-DELTA-20261026', runs_added: 0, coordination_added: 2,
  new_behavior_runs: 0, new_type_runs: 0, production_edits: [], other_owner_edits: [], existing_independent_review_consumed: 'W4 R82', historical_reds_preserved: true, goal_status: 'active' }];
for (const [file, values] of Object.entries({ 'coordination-requests.jsonl': coordination, 'changes.jsonl': changes })) {
  const full = join(dir, file);
  const last = fs.readFileSync(full, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n${values.map(value => '+' + JSON.stringify(value) + '\n').join('')}*** End Patch\n` });
}
const note = '2026-10-26 R82 consumed without rerun:actual user busy/enabled public apply/disabled standalone each independently1/1 natural0,source/preservation drift[];standalone reviewer sampler failure and supplementary recapture retained,no duplicate W5 run credit. Report `reviews/r82-consumed-final-candidate-delta-20261026.md`. Named W6 final successor-a three AO roots still equal old execute/report-only candidate and differ from required all-five successor;exact replacement/acceptance request registered,not a W6 selector edit. All-five independent review and shared PlanTodo durable source/final same-candidate integration remain open. Human multiwriter cross-process expectedRevision required;existing CAS reused. Ledger1248/665/295;original counts unchanged,parent0,whole_clause_pass=false,goal active. No new behavior/type/production/build/provider/cross-chat action.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) {
  const full = join(dir, file);
  const last = fs.readFileSync(full, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n+\n+${note}\n*** End Patch\n` });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length, production_edits: [], new_runs: 0 }));
