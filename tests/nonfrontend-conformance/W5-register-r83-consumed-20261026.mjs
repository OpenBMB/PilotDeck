import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1256);
const finishMetadata = process.argv.includes('--finish-metadata');
assert.equal(rows('coordination-requests.jsonl').length, finishMetadata ? 676 : 675);
assert.equal(rows('changes.jsonl').length, finishMetadata ? 304 : 303);
const receiptPath = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R83-ao-all-phase-1247/receipt.json';
const receipt = JSON.parse(fs.readFileSync(receiptPath));
const author = path.join(receipt.author, 'fixed/candidate');
for (const file of receipt.production_roots) {
  assert.ok(fs.readFileSync(path.join(author, file)).equals(fs.readFileSync(path.join(receipt.candidate, file))));
  assert.ok(fs.readFileSync(path.join(author, file)).equals(fs.readFileSync(path.join(root, file))));
}
assert.equal(receipt.stages[0].counts.pass, 2);
assert.equal(receipt.corrected_supplement.counts.pass, 1);
assert.equal(receipt.corrected_supplement.exit_code, 0);
for (const key of ['source_drift', 'candidate_drift', 'preservation_drift']) assert.deepEqual(receipt[key], []);
const report = 'reviews/r83-all-phase-independent-consumed-20261026.md';
const common = { report, receipt: receiptPath, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
function patch(file, before, after) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(line => '-' + line).join('\n')}\n${after.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
if (!finishMetadata) {
append('coordination-requests.jsonl', JSON.stringify({ ...common, request_id: 'W5-R83-ALL-PHASE-INDEPENDENT-CONSUMED-20261026', status: 'EXACT_ALL_FIVE_MAPPING_BOUNDED_INDEPENDENT_ACCEPTED', result: 'R83 original2/2+corrected exact-fact/negative1/1 natural0;helper/reader types0/214;three production roots and original assertion equal;drift[]', limitations: 'Initial reviewer red and first missing serialized mtime manifest preserved;timer9 rows/one final fact;no producer rerun/final union acceptance', request: 'Consume R83 exact bounded acceptance in newly named W6 successor-C;include W5 all-five three roots and six-file metadata frozen overlays plus W1 source. Actual final graph/cold-wire/type/lifecycle validation still required.', new_W5_behavior_runs: 0, new_W5_type_runs: 0 }));
append('changes.jsonl', JSON.stringify({ ...common, change_id: 'W5-R83-ALL-PHASE-INDEPENDENT-CONSUMED-20261026', runs_added: 0, coordination_added: 1, new_behavior_runs: 0, new_type_runs: 0, new_raw_defects: 0, production_edits: [], historical_reds_preserved: true, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "coordination": 675,\n    "changes": 303,', '    "coordination": 676,\n    "changes": 304,');
patch(current, '      "status": "AO_EXECUTE_REPORT_R79_R80_CRON_R81_INDEPENDENT_ACCEPTED_ALL_PHASE_SUCCESSOR_AUTHOR_PASS_REVIEW_PENDING",', '      "status": "AO_ALL_FIVE_R83_AND_CRON_R81_BOUNDED_INDEPENDENT_ACCEPTED_FINAL_UNION_PENDING",');
patch(current, '      "remaining": "Coordinator12:17 requires W5 implementation:three-root all-five forward mapping now old0/2->fixed2/2,types0/214;actual saved discovery/workspace/apply sessions resolve original phase admission. Exact W4 independent review and W6 final same-candidate inclusion pending. Prior explicit incomplete evidence is historical,not implementation closure. Original timer duplicate-ID projection limit retained. Event schema/retention/cursor,current full graph and saved plan/cycle state review remain unaccepted.",', '      "remaining": "W4 R83 independently accepts exact all-five repair original2/2+corrected exact-fact/negative1/1 and helper/reader types0/214. W6 final same-candidate inclusion/graph integration remains pending. Timer duplicate-ID one-final-fact limit and initial reviewer red/missing first serialized mtime manifest retained. No all-schema/retention/cursor/current full graph acceptance inferred.",');
}
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '        ,"mandatory-repair-current-1217-20261026.md"\n      ],\n      "historical_disposition": "MANDATORY_SEMANTIC_DECLARATION_AND_VISIBLE_SOURCE_GAPS",', '        ,"mandatory-repair-current-1217-20261026.md"\n        ,"r83-all-phase-independent-consumed-20261026.md"\n      ],\n      "historical_disposition": "MANDATORY_SEMANTIC_DECLARATION_AND_VISIBLE_SOURCE_GAPS",');
patch(current, '  "production_edits": [],', '  "R83_all_five_independent_consumption": ' + JSON.stringify({ ...common, exact_original: '2/2 natural0', corrected_supplement: '1/1 natural0', helper_reader_types: '0/214', three_roots_current_equal: true, no_duplicate_W5_run_credit: true, first_reviewer_failure_preserved: true, timer9_rows_distinct_facts: 1, final_union_accepted: false }) + ',\n  "production_edits": [],');
const note = '2026-10-26 R83 all-five AO independently consumed without rerun:exact original2/2+corrected exact-fact/negative1/1 natural0,helper/reader types0/214;three roots current/author/reviewer equal,drift[]. Timer9 rows only one final fact;reviewer initial red/missing first serialized mtime manifest retained. Report `reviews/r83-all-phase-independent-consumed-20261026.md`. W6 successor-C plan selects required all-five/domain metadata/W1 source/W8 exact inputs;actual final frozen execution still pending. W1/W6 confirmed live handles,not file-only waiting. Ledger1256/676/304,parent0,whole_clause_pass=false,goal active. No new behavior/types/production/build/provider/send.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
