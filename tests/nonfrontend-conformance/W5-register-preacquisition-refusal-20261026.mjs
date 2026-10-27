import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-preacquisition-refusal-20261026';
const receiptPath = path.join(artifact, 'receipt.json'), receipt = JSON.parse(fs.readFileSync(receiptPath));
assert.deepEqual(receipt.drift, []); assert.equal(receipt.results.length, 2);
assert.ok(receipt.results.every(result => result.ok));
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1276); assert.equal(rows('coordination-requests.jsonl').length, 688); assert.equal(rows('changes.jsonl').length, 315);
function patch(file, before, after) { execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(x => '-' + x).join('\n')}\n${after.split('\n').map(x => '+' + x).join('\n')}\n*** End Patch\n` }); }
function append(file, value) { const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1); patch(file, last, last + '\n' + value); }
const common = { report: 'reviews/producer-interfaces-and-w6-ownership-20261026.md', whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
for (const result of receipt.results) append('runs.jsonl', JSON.stringify({ ...common, ...result,
  run_id: 'W5-PRODUCER-PREACQUISITION-REFUSAL-20261026-' + result.id, receipt: receiptPath, candidate: receipt.candidate,
  drift: [], independent_acceptance: false }));
const request = { ...common, request_id: 'W5-PRODUCER-PREACQUISITION-REFUSAL-20261026',
  status: 'AUTHOR_DIRECT_FIVE_CONSTRUCTOR_ZERO_EFFECT_REFUSAL_1_OF_1_TYPES_0', candidate: receipt.candidate,
  manifest: path.join(artifact, 'inputs.json'), receipt: receiptPath, inputs: 1695, production_edits: [],
  request: 'Supplement final-B exact W5 interface/fallback handoff with one negative test for five constructor paths;no full graph or independent domain acceptance. Coordinator W4 review/W6 inclusion remains.' };
append('coordination-requests.jsonl', JSON.stringify(request));
append('changes.jsonl', JSON.stringify({ ...common, change_id: request.request_id, production_edits: [], runs_added: 2,
  coordination_added: 1, new_raw_defects: 0, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1276,\n    "coordination": 688,\n    "changes": 315,', '    "runs": 1278,\n    "coordination": 689,\n    "changes": 316,');
patch(current, '  "production_edits": [],', '  "producer_preacquisition_refusal": ' + JSON.stringify(request) + ',\n  "production_edits": [],');
const note = '2026-10-26 final-B preacquisition follow-up:exact B plus one negative,1695 inputs,1/1/types0/1398 natural0,drift[]. Missing supplied dependency refuses direct Cron/AO Runtime,configured AO Manager,standalone and NativePlanTodo synchronously;provider/read/transcript/projection/Gateway effects0. No production delta;capability/cycle/conflict Manager negatives remain separate. Ledger1278/689/316,original67/1096 unchanged,parent0,whole_clause_pass=false,goal active. W5 own interfaces/fallback author delivery ready,W6 exact ownership bounded review passed;W4 nonauthor/W1-W4 producer/final traversal contract+same-G/remote binding remain. No active runner/cross-chat/provider/model/build/install.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
JSON.parse(fs.readFileSync(path.join(dir, current)));
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
