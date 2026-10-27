import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1258);
assert.equal(rows('coordination-requests.jsonl').length, 678);
assert.equal(rows('changes.jsonl').length, 306);
function patch(file, before, after) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(line => '-' + line).join('\n')}\n${after.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
const report = 'reviews/w6-root-native-independent-20261026.md';
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
for (const suffix of ['', '-b']) {
  const receiptPath = path.join(artifacts, 'root-integration-independent-20261026' + suffix, 'receipt.json');
  const receipt = JSON.parse(fs.readFileSync(receiptPath));
  assert.equal(receipt.exit, suffix ? 1 : 0);
  assert.equal(receipt.pass, suffix ? 2 : 3);
  assert.deepEqual(receipt.drift, []);
  assert.equal(receipt.inputs, 1688);
  append('runs.jsonl', JSON.stringify({ ...common, run_id: 'W5-ROOT-NATIVE-INDEPENDENT-20261026' + (suffix ? '-B' : ''),
    receipt: receiptPath, ...receipt, production_edits: [],
    classification: suffix ? 'F12B_NATIVE_LAZY_RUNTIME_OWNER_GRAPH_REQUIREMENT_RED' : 'BOUNDED_W6_ORIGINAL_ROOT_2_AND_NATIVE_LIFECYCLE_1_PASS',
    domain_metadata_independent_acceptance: false }));
}
const request = { ...common, request_id: 'W5-W6-F12B-LAZY-RUNTIME-OWNER-GRAPH-RED-20261026',
  status: 'EXACT_F_NATIVE_LAZY_RUNTIME_DISCONNECTED_REPAIR_REQUIRED', owner: 'W6 ProjectAutomationBundle root composition',
  source: 'src/cli/ProjectAutomationBundle.ts:209', original_requirement: 'F12b actual root/session/generation graph and ownership aggregation',
  receipt: path.join(artifacts, 'root-integration-independent-20261026-b/receipt.json'),
  initial_bounded_pass: '3/3 natural0;original W6 root2/2 plus W5 actual native startup/stop/replacement1/1',
  requirement_red: '2/3 natural1;lazy CronControlPort in inventory unreachable from generation requires',
  cause: 'generation record cached before lazy runtime;Manager record has storage edge only',
  request: 'Coordinator route W6 exact production owner relation repair and newly named frozen successor;preserve original producer identities/immutable prior snapshots. W5 domain API only on exact request. Also inspect actual published fallback metadata omission. No worker cross-chat send.',
  production_edits: [], new_raw_defects: 0, independent_W6_composition_review: true, W5_domain_self_acceptance: false,
  PlanTodo_review_owner_correction: 'Coordinator12:47 assigned W8 reviews W1;prior W5 W7 wording incorrect',
  full_graph_accepted: false };
append('coordination-requests.jsonl', JSON.stringify(request));
append('changes.jsonl', JSON.stringify({ ...common, change_id: request.request_id, runs_added: 2, coordination_added: 1,
  production_edits: [], new_raw_defects: 0, new_type_runs: 0, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
const parsed = JSON.parse(fs.readFileSync(path.join(dir, current)));
patch(current, '    "runs": 1258,\n    "coordination": 678,\n    "changes": 306,', '    "runs": 1260,\n    "coordination": 679,\n    "changes": 307,');
const item = parsed.F12.find(item => item.id === 'F12b');
patch(current, '      "status": ' + JSON.stringify(item.status) + ',', '      "status": "EXACT_F_NATIVE_LAZY_OWNER_GRAPH_REQUIREMENT_RED_W6_REPAIR_REQUIRED",');
patch(current, '      "remaining": ' + JSON.stringify(item.remaining) + ',', '      "remaining": "Independent exact-F original root2/2/native lifecycle1/1 pass;required lazy owner graph successor2/3 natural1:actual lazy CronControlPort in inventory unreachable from cached generation record and Manager has only storage dependency. W6 production ownership relation repair required;frozen F retained. W5 domain metadata not self-independently accepted. Borrowed provider completeness and actual fallback published-control graph remain separate missing scope.",');
const plan = parsed.F12.find(item => item.id === 'F12e');
patch(current, '      "remaining": ' + JSON.stringify(plan.remaining) + ',', '      "remaining": ' + JSON.stringify(plan.remaining.replace('W7 independent source review', 'W8 independent W1-source review per coordinator12:47 (corrects earlier W7 routing)')) + ',');
patch(current, '  "production_edits": [],', '  "W6_root_native_independent_review": ' + JSON.stringify({ ...request, initial: '3/3 natural0', successor: '2/3 natural1',
  source_candidate_bytes_ns_mtime_drift: [], full_graph_accepted: false, goal_turn_classification: 'progress' }) + ',\n  "production_edits": [],');
const note = '2026-10-26 W6 exact-F independent root/native review:initial3/3 natural0,original W6 root2/2+actual native startup-held stop/restart/failed replacement-restoration1/1. Requirement successor2/3 natural1 proves lazy Cron Runtime is present but unreachable from cached generation graph;1688 inputs each,byte/ns-mtime drift[]. Report `reviews/w6-root-native-independent-20261026.md`;precise W6 owner repair request registered,no production/cross-chat edit. W5 six domain files not self-signed independent. PlanTodo ring correction:W8 reviews W1 per coordinator12:47,not W7. Full graph/F08/source review/Linux remain;ledger1260/679/307,original counts unchanged,parent0,whole_clause_pass=false,goal active;turn progress.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
