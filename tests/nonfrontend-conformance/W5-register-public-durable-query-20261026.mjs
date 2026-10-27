import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const ledger = 'docs/plan/nonfrontend-conformance/W5/remediation';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const report = 'reviews/gateway-durable-automation-query-20261026.md';
const review = 'reviews/w6-sdk-rebuild-clear-independent-20261026.md';
const readRows = file => readFileSync(join(ledger, file), 'utf8').trim().split('\n').map(JSON.parse);
const add = (file, rows) => appendFileSync(join(ledger, file), rows.map(row => JSON.stringify(row) + '\n').join(''));
const names = ['gateway-durable-automation-query-20261026', ...['b', 'c', 'd', 'e', 'f', 'g'].map(suffix => 'gateway-durable-automation-query-20261026-' + suffix),
  'gateway-ao-phase-cold-identity-20261026', 'w6-sdk-rebuild-clear-independent-20261026-b'];
const rows = names.map((name, index) => {
  const receipt = join(artifacts, name, 'receipt.json');
  const row = JSON.parse(readFileSync(receipt));
  return { ...row, run_id: index < 7 ? row.run_id + '-' + (index === 0 ? 'A' : ['B', 'C', 'D', 'E', 'F', 'G'][index - 1]) : row.run_id,
    receipt, review_report: index === 8 ? review : report, production_edits: [],
    classification: index === 8 ? 'INDEPENDENT_HISTORICAL_W6_STABLE_ORIGINAL_SCHEDULE'
      : index === 7 ? 'AUTHOR_ACTUAL_AO_COLD_PHASE_IDENTITY_REQUIREMENT_RED'
      : index === 6 ? 'AUTHOR_PUBLIC_DURABLE_SEEDED_QUERY_PASS' : 'PRESERVED_FIXTURE_OR_PREFLIGHT_ATTEMPT',
    independent_acceptance: index === 8, current_combined_assembly_accepted: false,
    whole_clause_pass: false, parent_acceptance: 0 };
});
const existing = new Set(readRows('runs.jsonl').map(row => row.run_id));
assert.ok(rows.every(row => !existing.has(row.run_id)));
add('runs.jsonl', rows);
add('coordination-requests.jsonl', [
  { request_id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-20261026', status: 'ORIGINAL_PUBLIC_PRODUCER_RED_OWNER_REPAIR_REQUIRED_NO_AUTHORIZATION_TO_EDIT',
    report, receipt: rows[7].receipt, request: 'Actual phase session uses derived key while native event stores parent runId;complete empty0/1 after producer drain/cold Gateway/read-only check. Bind authoritative mapping or report incomplete;preserve original red. W5 domain/W6 resolver/W1-W4 query owner.',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-W6-SDK-REBUILD-CLEAR-INDEPENDENT-20261026', status: 'EXACT_HISTORICAL_STABLE_SCHEDULE_INDEPENDENT_PASS', report: review,
    receipt: rows[8].receipt, result: '1/1 natural0;1625 unchanged;five current overlays differ;current C4 excluded',
    cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
]);
add('defects.jsonl', [{ id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-01', canonical_id: 'W5-AO-DURABLE-PHASE-SESSION-MAPPING-01',
  supplemental: true, priority: 2, status: 'ORIGINAL_REQUIREMENT_RED_NO_PRODUCTION_REPAIR',
  owner: 'W5 durable projection;W6 Gateway integration;W1/W4 query scope contract',
  summary: 'Actual AO execute/report sessions return durable complete empty although original parent phase events exist after drain and cold Gateway restart.',
  source: ['src/always-on/storage/AlwaysOnEntitySource.ts:31', 'src/always-on/runtime/DiscoveryFire.ts:276'],
  test: 'tests/nonfrontend-conformance/W5-gateway-ao-phase-cold-identity-20261026.spec.ts', receipt: rows[7].receipt,
  report, production_repair: false, original67_1096_unchanged: true, whole_clause_pass: false, parent_acceptance: 0 }]);
add('changes.jsonl', [{ change_id: 'W5-PUBLIC-DURABLE-QUERY-AND-STABLE-W6-20261026', report, independent_report: review,
  runs_added: rows.length, coordination_added: 2, supplemental_defects_added: 1, production_edits: [], original_reds_preserved: true,
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]);
console.log(JSON.stringify({ runs: readRows('runs.jsonl').length, coordination: readRows('coordination-requests.jsonl').length,
  changes: readRows('changes.jsonl').length, added: rows.map(row => ({ id: row.run_id, counts: row.counts, exit: row.exit_code })) }));
