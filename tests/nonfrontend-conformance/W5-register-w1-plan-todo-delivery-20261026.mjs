import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1256);
assert.equal(rows('coordination-requests.jsonl').length, 676);
assert.equal(rows('changes.jsonl').length, 304);
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/plan-todo-session-source-20261026';
const source = 'src/session/events/SessionEntitySource.ts';
assert.ok(fs.readFileSync(path.join(root, source)).equals(fs.readFileSync(path.join(artifact, 'successor', source))));
assert.equal(JSON.parse(fs.readFileSync(path.join(artifact, 'behavior-receipt.json'))).exit_code, 0);
assert.equal(JSON.parse(fs.readFileSync(path.join(artifact, 'types-receipt.json'))).diagnostics, 0);
const report = 'reviews/w1-plan-todo-source-delivery-consumed-20261026.md';
const common = { report, artifact, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
function patch(file, before, after) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(line => '-' + line).join('\n')}\n${after.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
append('coordination-requests.jsonl', JSON.stringify({ ...common, request_id: 'W5-W1-PLAN-TODO-SOURCE-DELIVERY-CONSUMED-20261026', status: 'FROZEN_W1_AUTHOR_SOURCE_DELIVERED_RESOLVER_COLD_WIRE_PENDING', source: path.join(artifact, 'successor', source), current_equal: true, author_behavior: '2/2 exit0', author_types: '0/1338', original_baseline_differs_B: true, B_to_successor_delta: 'Only PlanTodo advertisement and three-entry mapping;W1 original also lacks already-existing B interaction fixes', independent_acceptance: false, request: 'W6 consume exact successor on B baseline;run unchanged W5 native cold-wire requirement on exact final candidate. W7 source review remains separate. No local competing runner.', new_W5_behavior_runs: 0, new_W5_type_runs: 0 }));
append('changes.jsonl', JSON.stringify({ ...common, change_id: 'W5-W1-PLAN-TODO-SOURCE-DELIVERY-CONSUMED-20261026', runs_added: 0, coordination_added: 1, new_behavior_runs: 0, new_type_runs: 0, new_raw_defects: 0, production_edits: [], goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "coordination": 676,\n    "changes": 304,', '    "coordination": 677,\n    "changes": 305,');
const parsed = JSON.parse(fs.readFileSync(path.join(dir, current)));
const f = parsed.F12.find(item => item.id === 'F12e');
patch(current, '      "status": "' + f.status + '",', '      "status": "W1_DURABLE_SOURCE_AUTHOR_DELIVERED_W7_REVIEW_W6_RESOLVER_COLD_WIRE_PENDING",');
patch(current, '      "remaining": ' + JSON.stringify(f.remaining) + ',', '      "remaining": "W1 frozen successor now projects original three native PlanTodo entries and is current-equal;author2/2/types0/1338 consumed without W5 run credit. W7 independent source review and W6 resolver/final-candidate unchanged native writer/drain/fresh SDK assertion remain pending. B-to-successor changes only PlanTodo;W1 original baseline lacks preexisting B interaction fixes,so do not attribute them to this repair. Original W5 cold-query0/1 retained.",');
patch(current, '  "production_edits": [],', '  "W1_PlanTodo_source_delivery_consumption": ' + JSON.stringify({ ...common, source: path.join(artifact, 'successor', source), author_behavior: '2/2 exit0', author_types: '0/1338', current_equal: true, original_baseline_differs_B: true, B_delta_only_PlanTodo: true, independent_acceptance: false, cold_wire_requirement_pass: false, new_W5_runs: 0 }) + ',\n  "production_edits": [],');
const note = '2026-10-26 W1 PlanTodo source frozen delivery consumed author2/2/types0/1338,no W5 rerun. Exact successor current-equal;B-to-successor only PlanTodo advertisement/mapping,W1 original additionally lacks already-existing B interaction repairs. Report `reviews/w1-plan-todo-source-delivery-consumed-20261026.md`. W7 independent source and W6 resolver/unchanged original cold SDK assertion on exact final candidate remain pending;original0/1 retained. Ledger1256/677/305,parent0,whole_clause_pass=false,goal active. No production/types/behavior/build/provider/cross-chat action.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
