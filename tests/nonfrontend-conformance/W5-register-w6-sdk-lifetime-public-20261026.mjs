import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1218); assert.equal(rows('coordination-requests.jsonl').length, 640); assert.equal(rows('changes.jsonl').length, 281);
const report = 'reviews/w6-sdk-lifetime-public-bindings-independent-20261026.md';
const names = ['w6-sdk-native-lifetime-independent-20261026', 'w6-public-owner-bindings-independent-20261026'];
const runs = names.map((n, i) => {
 const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + n + '/receipt.json';
 const r = JSON.parse(readFileSync(receipt)); assert.equal(r.exit_code, 0); assert.equal(r.natural_exit, true);
 assert.equal(r.counts.pass, [4, 3][i]); assert.deepEqual(r.drift, []); assert.deepEqual(r.author_changed, []);
 assert.ok(!rows('runs.jsonl').some(x => x.run_id === r.run_id));
 return { ...r, receipt, report, independent_acceptance: true, acceptance_boundary: 'EXACT_HISTORICAL_UNIFIED4D_SELECTED_SCHEDULES_ONLY', current_assembly_accepted: false };
});
const coordination = runs.map((r, i) => ({ request_id: ['W5-W6-SDK-NATIVE-LIFETIME-INDEPENDENT-20261026', 'W5-W6-PUBLIC-OWNER-BINDINGS-INDEPENDENT-20261026'][i],
 status: 'BOUNDED_HISTORICAL_INDEPENDENT_PASS_CURRENT_ASSEMBLY_NOT_ACCEPTED', receipt: r.receipt, report,
 result: [ '4/4 natural0;held/inflight/conflict/cleanup-failure;original disposals retained once;model0', '3/3 natural0;actual competing Gateway processes,public SDK disk command,Remote activation facts;one local deterministic model request' ][i],
 source_inputs: 1625, source_drift: [], author_changed: [], current_differences: r.selected.filter(x => !x.current_equal).map(x => x.file),
 cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }));
for (const [f, values] of Object.entries({
 'runs.jsonl': runs, 'coordination-requests.jsonl': coordination,
 'changes.jsonl': [{ change_id: 'W5-W6-SDK-LIFETIME-PUBLIC-BINDINGS-INDEPENDENT-20261026', report, runs_added: 2, coordination_added: 2,
  independent_assertions: 7, production_edits: [], new_raw_defects: 0, original_reds_preserved: true, current_assembly_accepted: false, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]
})) {
 const path = join(dir, f), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n' + values.map(v => '+' + JSON.stringify(v) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));

