import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const ledger = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const report = 'reviews/producer-wire-cron-event-and-owner-consumption-20261026.md';
const catalogReport = 'reviews/w6-catalog-nonempty-independent-20261026.md';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const rows = file => readFileSync(join(ledger, file), 'utf8').trim().split('\n').map(JSON.parse);
const names = ['ao-producer-durable-wire-20261026', 'cron-producer-event-query-20261026', 'w6-catalog-nonempty-independent-20261026'];
const runs = names.map((name, index) => {
  const receipt = join(artifacts, 'W5', name, 'receipt.json'), value = read(receipt);
  return { ...value, receipt, review_report: index === 2 ? catalogReport : report,
    classification: ['AUTHOR_ACTUAL_AO_PRODUCER_DURABLE_SDK_WIRE_PASS', 'ORIGINAL_CRON_EVENT_PROJECTION_REQUIREMENT_RED',
      'INDEPENDENT_HISTORICAL_W6_CATALOG_NONEMPTY_SUPPLEMENT'][index],
    original_red: index === 0 ? join(artifacts, 'W5/gateway-ao-phase-cold-identity-20261026/receipt.json') : value.original_red,
    current_combined_assembly_accepted: false, whole_clause_pass: false, parent_acceptance: 0 };
});
const existing = new Set(rows('runs.jsonl').map(row => row.run_id));
assert.ok(runs.every(row => !existing.has(row.run_id)));
assert.equal(runs[0].counts.pass, 2); assert.equal(runs[1].counts.fail, 1);
assert.equal(runs[2].independent_acceptance, true);
const r78 = read(join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/entity-source-successor-review-1047.json'));
const r79 = read(join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/ao-phase-exact-c-independent-20261026.json'));
for (const result of [r78, r79]) {
  const receipt = read(result.receipt);
  assert.equal(receipt.exit_code, 0); assert.equal(receipt.natural_exit, true);
  assert.deepEqual(receipt.source_drift, []); assert.deepEqual(receipt.preservation_drift, []);
}
const coordination = [
  { request_id: 'W5-W4-R78-EXACT-R77-CONSUMED-20261026', status: 'THREE_R77_FINDINGS_BOUNDED_INDEPENDENT_CLOSED_EVENT_REQUIREMENT_UNCOVERED',
    report, receipt: r78.receipt, result: '7/7 natural0;25 inputs;drift[];zero W5 reruns/duplicate credit',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-W4-R79-AO-MAPPING-CONSUMED-20261026', status: 'EXACT_C_AO_MAPPING_DEFECT_BOUNDED_INDEPENDENT_CLOSED',
    report, receipt: r79.receipt, result: '3/3 natural0;types0/214;799 inputs;both actual sessions six original events;original0/1 retained',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-CRON-NATIVE-EVENT-PROJECTION-REQUIREMENT-20261026', status: 'ACTUAL_PRODUCER_REQUIREMENT_RED_UNCOVERED_IMPLEMENTATION_REQUIRED',
    report, receipt: runs[1].receipt, owner: 'W5 durable projection;W1/W4 entity contract;W6 resolver',
    result: 'CronFire two original native events persisted;run query1;event query memory/unavailable/entity_source_unavailable/empty;0/1 natural1;readonly/effects checks pass first',
    request: 'Select original run-event identity/order/coverage contract and authorized implementation;unsupported is not original event requirement PASS. Preserve producer red and R77 repaired honest refusal. No production repair in this continuation.',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-W6-CATALOG-NONEMPTY-INDEPENDENT-20261026', status: 'HISTORICAL_UNIFIED4D_NONEMPTY_BINDING_GAP_FILLED',
    report: catalogReport, receipt: runs[2].receipt, result: 'One original catalog worker schedule natural0;W5 native command seed+exact demo:original assertion;1625 unchanged;author_changed[];no current C4 acceptance',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
];
const updates = {
  'runs.jsonl': runs,
  'coordination-requests.jsonl': coordination,
  'changes.jsonl': [{ change_id: 'W5-PRODUCER-WIRE-CRON-EVENT-R78-R79-CATALOG-20261026', report, independent_report: catalogReport,
    runs_added: 3, coordination_added: 4, independent_reviews_consumed_without_rerun: ['R78', 'R79'], production_edits: [],
    original_reds_preserved: true, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }],
  'defects.jsonl': [{ id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-01', canonical_id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-01',
    supplemental: true, successor_status_update: true, priority: 2, status: 'BOUNDED_INDEPENDENT_CLOSED_EXACT_C_R79',
    report, receipt: r79.receipt, original_red: join(artifacts, 'W5/gateway-ao-phase-cold-identity-20261026/receipt.json'),
    original_red_preserved: true, independent_acceptance: true, W6_full_assembly_accepted: false, whole_clause_pass: false, parent_acceptance: 0 }],
};
for (const [file, values] of Object.entries(updates)) {
  const path = join(ledger, file), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n'
    + values.map(value => '+' + JSON.stringify(value) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length,
  changes: rows('changes.jsonl').length, defects_physical: rows('defects.jsonl').length, new_raw_defects: 0,
  goal_status: 'active', whole_clause_pass: false, parent_acceptance: 0 }));
