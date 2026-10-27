import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1261); assert.equal(rows('coordination-requests.jsonl').length, 681); assert.equal(rows('changes.jsonl').length, 308);
function patch(file, before, after) { execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(line => '-' + line).join('\n')}\n${after.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` }); }
function append(file, value) { const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1); patch(file, last, last + '\n' + value); }
const report = 'reviews/native-storage-producer-repair-1317-20261026.md';
const production = ['src/always-on/runtime/NativeAutomationStorageAssembly.ts', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/cron/runtime/CronProjectStorageProvider.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'];
const a = path.join(artifacts, 'native-storage-producer-repair-20261026'), b = a + '-b';
for (const file of production) assert.ok(fs.readFileSync(path.join(a, 'PilotDeck', file)).equals(fs.readFileSync(path.join(b, 'PilotDeck', file)))
  && fs.readFileSync(path.join(a, 'PilotDeck', file)).equals(fs.readFileSync(path.join(root, file))), file);
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
for (const [id, receiptPath, exit] of [
  ['STORAGE', path.join(a, 'receipt.json'), 0], ['TYPE-HARNESS', path.join(a, 'types-receipt.json'), 1],
  ['TYPES', path.join(a, 'types-syntax-fixed-receipt.json'), 0], ['BINDINGS', path.join(b, 'receipt.json'), 0],
]) {
  const receipt = JSON.parse(fs.readFileSync(receiptPath)); assert.equal(receipt.exit, exit); assert.deepEqual(receipt.drift, []);
  append('runs.jsonl', JSON.stringify({ ...common, ...receipt, run_id: 'W5-NATIVE-STORAGE-PRODUCER-1317-20261026-' + id,
    receipt: receiptPath, classification: id === 'TYPE-HARNESS' ? 'GENERATED_NEWLINE_SYNTAX_FAILURE_BEFORE_COMPILER' : 'AUTHOR_NATIVE_PRODUCER_REPAIR_BOUNDED_PASS',
    actual_production_edits: production, inherited_productionEdits_empty_field_not_authoritative: true, independent_acceptance: false }));
}
const request = { ...common, request_id: 'W5-NATIVE-STORAGE-PRODUCER-REPAIR-1317-20261026', authority: 'Coordinator13:17 W5 scope implementation',
  status: 'SIX_FILE_NATIVE_PRODUCER_AUTHOR_DELIVERY_W4_REVIEW_W6_INCLUSION_PENDING',
  candidate: path.join(a, 'PilotDeck'), manifest: path.join(a, 'inputs.json'), production_paths: production,
  behavior: '2/2 natural0,PlanTodo cross-owner skipped,catalog/reader explicitly pending', types: '0/1399 natural0',
  bindings: '2/2 natural0 actual native lazy facade and root startup/stop/rollback', binding_candidate: path.join(b, 'PilotDeck'),
  production_equal_between_candidates: true, source_candidate_bytes_ns_mtime_drift: [], original_red: 'native-producer-gaps0/3 exact-F retained',
  request: 'Coordinator route exact W4 bounded native storage review and W6 new successor inclusion. Exact current records/objects retained,no storage lifecycle change. W4/W1 shared producer and W6 lazy root graph reds remain;no consumer placeholder completeness.',
  remaining: ['W4 catalog/reader original producer association', 'W1 writer/projection/backend original storage association', 'W6 lazy generation and fallback/receiver integration', 'F08 W4 bounded review', 'W8 reviews W1 source', 'constrained Linux binding'],
  full_graph_accepted: false, independent_acceptance: false };
append('coordination-requests.jsonl', JSON.stringify(request));
append('changes.jsonl', JSON.stringify({ ...common, change_id: request.request_id, runs_added: 4, coordination_added: 1,
  production_edits: production, new_production_files: [production[0]], new_raw_defects: 0, new_type_runs: 2, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1261,\n    "coordination": 681,\n    "changes": 308,', '    "runs": 1265,\n    "coordination": 682,\n    "changes": 309,');
patch(current, '  "production_edits": [],', '  "native_storage_producer_repair_1317": ' + JSON.stringify(request) + ',\n  "production_edits": [],');
const note = '2026-10-26 coordinator13:17 native storage owner repair:six W5 production files add retained original Cron provider/store and AO provider/five-store producer records,exact object associations and dependency edges;shared helper/W1/W4/W6 untouched. Frozen native storage2/2/types0/1399;new producer-linked actual native lazy/root lifecycle2/2;all natural0,byte/ns-mtime drift[]. First generated type-runner syntax failure preserved. Report `reviews/native-storage-producer-repair-1317-20261026.md`;original0/3 and lazy graph2/3 reds retained. W4 exact review/W6 named successor consumption and cross-owner producer/fallback graph remain. Ledger1265/682/309,original67/1096 unchanged,parent0,whole_clause_pass=false,goal active. No cross-chat/provider/build/install.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
