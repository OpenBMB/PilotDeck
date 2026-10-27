import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/standalone-producer-agentloop-20261026';
const receiptPath = path.join(artifact, 'receipt.json'), receipt = JSON.parse(fs.readFileSync(receiptPath));
assert.deepEqual(receipt.drift, []); assert.equal(receipt.results.length, 3); assert.ok(receipt.results.every(result => result.ok));
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1278); assert.equal(rows('coordination-requests.jsonl').length, 689); assert.equal(rows('changes.jsonl').length, 316);
function patch(file, before, after) { execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(x => '-' + x).join('\n')}\n${after.split('\n').map(x => '+' + x).join('\n')}\n*** End Patch\n` }); }
function append(file, value) { const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1); patch(file, last, last + '\n' + value); }
const common = { report: 'reviews/standalone-producer-agentloop-and-1347-intake-20261026.md', whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
for (const result of receipt.results) append('runs.jsonl', JSON.stringify({ ...common, ...result,
  run_id: 'W5-STANDALONE-PRODUCER-AGENTLOOP-20261026-' + result.id, receipt: receiptPath, candidate: receipt.candidate,
  drift: [], independent_acceptance: false }));
const request = { ...common, request_id: 'W5-STANDALONE-PRODUCER-AGENTLOOP-1347-20261026',
  status: 'AUTHOR_PUBLIC_ORIGINAL_1_OF_1_PRODUCER_1_OF_1_TYPES_0_CONTRACT_INTAKE_WAIT_SAME_G',
  candidate: receipt.candidate, manifest: path.join(artifact, 'inputs.json'), receipt: receiptPath, inputs: 1696, production_edits: [],
  model_requests: 'Two deterministic local callbacks per behavior case;no external provider',
  traversal_contract: 'Requires construction/capability dependencies plus explicit owner-defined ownership;no replacement disposer',
  original_requires_red: '0/1 retained unchanged', historical_green_expansion_stopped: true,
  next_gate: 'Exact same G actual active resources uniquely owner-reachable,original records exact,no orphan/duplicate owner/cycle;draining retained to original dispose;failed owner retained',
  W1_W4_W6_live_turns_verified: true, full_G_accepted: false,
  request: 'No further author historical green expansion. Wait exact W1/W4 producers included in G,then independent actual full-graph gate;W4 final-B nine-file review already assigned. No cross-chat message.' };
append('coordination-requests.jsonl', JSON.stringify(request));
append('changes.jsonl', JSON.stringify({ ...common, change_id: request.request_id, production_edits: [], runs_added: 3,
  coordination_added: 1, new_raw_defects: 0, goal_status: 'active', goal_turn_classification: 'progress' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1278,\n    "coordination": 689,\n    "changes": 316,', '    "runs": 1281,\n    "coordination": 690,\n    "changes": 317,');
patch(current, '      "status": "EXACT_F_NATIVE_LAZY_OWNER_GRAPH_REQUIREMENT_RED_W6_REPAIR_REQUIRED",',
  '      "status": "COORDINATOR_1347_REQUIRES_PLUS_OWNERSHIP_CONTRACT_SAME_G_STRONG_GATE_PENDING",');
patch(current, '      "remaining": "Independent exact-F original root2/2/native lifecycle1/1 pass;required lazy owner graph successor2/3 natural1:actual lazy CronControlPort in inventory unreachable from cached generation record and Manager has only storage dependency. W6 production ownership relation repair required;frozen F retained. W5 domain metadata not self-independently accepted. Borrowed provider completeness and actual fallback published-control graph remain separate missing scope.",',
  '      "remaining": "Original requires-only0/1 retained;W6 ownership finite delta independently5/5+native1/1 and W5 native fallback actual public AgentLoop producer evidence1/1 available. Coordinator13:47 approves requires+explicit owner-defined ownership traversal;not capability/disposer replacement. Wait W1/W4 exact producers in frozen G,then test every actual active resource unique owner reachability,exact records,no orphan/duplicate owner/cycle,draining retained to original dispose and failed owner retained. No full graph acceptance.",');
patch(current, '      "status": "EXACT_F_ORIGINAL_NATIVE_COLD_WIRE_PASS_W7_SOURCE_REVIEW_PENDING",',
  '      "status": "EXACT_F_W8_INDEPENDENT_BOUNDED_SOURCE_REVIEW_PASS_SAME_G_PENDING",');
patch(current, '  "production_edits": [],', '  "standalone_producer_agentloop_1347": ' + JSON.stringify(request) + ',\n  "production_edits": [],');
const note = '2026-10-26 standalone final-B producer/actual AgentLoop successor1696 inputs:unchanged original public1/1,new exact root-facade/native fallback/five-store association and held actual model/tool drain1/1,types0/1534 natural0,drift[]. Two deterministic local model callbacks each,no external provider. Coordinator13:47 requires+explicit owner-defined ownership contract accepted;original requires-only0/1 retained,no capability/disposer substitution. Historical green expansion stopped;W1/W4 producers/W4 final-B review/W6 newG assigned and live handles verified. Await same-G full actual resource unique-owner/exact record/no-orphan/duplicate/cycle/drain+failed-owner gate. Report reviews/standalone-producer-agentloop-and-1347-intake-20261026.md. Ledger1281/690/317,original67/1096 unchanged,parent0,whole_clause_pass=false,goal active;no W5 active runner/cross-chat/production/build/install.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
JSON.parse(fs.readFileSync(path.join(dir, current)));
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
