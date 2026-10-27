import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1248);
assert.equal(rows('coordination-requests.jsonl').length, 665);
assert.equal(rows('changes.jsonl').length, 295);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const review = path.join(artifacts, 'W5/w6-metadata-observation-independent-20261026');
const report = 'reviews/w6-metadata-observation-independent-20261026.md';
const runs = ['red', 'fixed'].map(stage => {
  const receipt = path.join(review, stage, 'receipt.json'), raw = JSON.parse(fs.readFileSync(receipt));
  assert.equal(raw.exit_code, stage === 'red' ? 1 : 0);
  assert.equal(raw.counts.pass, stage === 'red' ? 0 : 1);
  assert.deepEqual(raw.source_drift, []); assert.deepEqual(raw.candidate_drift, []);
  return { ...raw, receipt, report, classification: stage === 'red' ? 'INDEPENDENT_ORIGINAL_METADATA_OBSERVATION_RED' : 'INDEPENDENT_BOUNDED_METADATA_OBSERVATION_REPAIR_PASS' };
});
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
const coordination = [
  { ...common, request_id: 'W5-W6-METADATA-OBSERVATION-INDEPENDENT-20261026', status: 'BOUNDED_EXACT_SUCCESSOR_B_REPAIR_INDEPENDENT_ACCEPTED',
    receipt: path.join(review, 'receipt.json'), inputs_per_candidate: 1643,
    result: 'Unchanged original active-MCP scene A0/1->B1/1 natural;two production differences only;held stop releasing observation succeeds without contribution admission;one stop/dispose/hook/MCP call;source/candidate drift[]',
    request: 'Coordinator consume exact two-file repair review. No full C4/current final union acceptance;original reds and setup failures retained.' },
  { ...common, request_id: 'W5-W6-SUCCESSOR-B-REMAINDER-20261026', status: 'TERMINAL_BOUNDED_SUCCESSOR_AND_REQUIRED_AO_SOURCE_DELTA',
    results: path.join(artifacts, 'W6/remediation/final-integration-successor-b-20261026/canonical-profile-2/results.json'),
    observed: 'B final runner terminal,11/14 jobs reached,selectedJobsPass=false;current HTTP failure outside W5 inspection. B still lacks all-three required all-five AO roots.',
    request: 'W6 retain terminal failures and include required W5 all-phase source/assertions plus pending original PlanTodo durable source in declared final candidate;W4 exact all-phase review remains necessary. Do not substitute old execute/report green or this metadata review for final acceptance.' }
];
const change = [{ ...common, change_id: 'W5-W6-METADATA-OBSERVATION-REVIEW-20261026', runs_added: 2, coordination_added: 2,
  new_behavior_runs: 2, new_type_runs: 0, new_raw_defects: 0, production_edits: [], other_owner_edits: [], historical_reds_preserved: true, goal_status: 'active' }];
for (const [f, values] of Object.entries({ 'runs.jsonl': runs, 'coordination-requests.jsonl': coordination, 'changes.jsonl': change })) {
  const full = path.join(dir, f), last = fs.readFileSync(full, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n${values.map(v => '+' + JSON.stringify(v) + '\n').join('')}*** End Patch\n` });
}
const note = '2026-10-26 bounded W6 metadata-observation independent review:unchanged original active-MCP A0/1 natural1->B1/1 natural0,1643 inputs each,exact two production differences,source/candidate drift[]. Held original MCP stop releasing observation now avoids contribution admission;fixed MCP1/stop1/dispose1/hook1. Report `reviews/w6-metadata-observation-independent-20261026.md`. No production/type/HTTP edits or final-union acceptance. B final canonical-profile-2 terminal11/14 reached/selectedJobsPass=false;both A/B still lack required all-five AO roots. Exact W6 delta/PlanTodo final-source obligations retained;no live-wait claim. Ledger1250/667/296;original counts unchanged,parent0,whole_clause_pass=false,goal active. No build/install/provider/cross-chat send.';
for (const f of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) {
  const full = path.join(dir, f), last = fs.readFileSync(full, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n+\n+${note}\n*** End Patch\n` });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
