import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
const finishMetadata = process.argv.includes('--finish-metadata');
assert.equal(rows('runs.jsonl').length, finishMetadata ? 1256 : 1255);
assert.equal(rows('coordination-requests.jsonl').length, finishMetadata ? 674 : 673);
assert.equal(rows('changes.jsonl').length, finishMetadata ? 302 : 301);
if (finishMetadata) assert.equal(rows('runs.jsonl').at(-1).run_id, 'W5-AO-MANUAL-QUIESCENT-RECOVERY-20261026-B');
const receiptPath = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-manual-quiescent-recovery-20261026-b/receipt.json';
const receipt = JSON.parse(fs.readFileSync(receiptPath));
assert.equal(receipt.exit_code, 0);
assert.equal(receipt.signal, null);
assert.deepEqual(receipt.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []);
assert.deepEqual(receipt.preservation_drift, []);
assert.equal(receipt.observations.oldCycleStatus, 'result_unknown');
assert.equal(receipt.observations.submits.length, 1);
const report = 'reviews/ao-manual-quiescent-recovery-successor-20261026.md';
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
function patch(file, oldText, newText) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${oldText.split('\n').map(line => '-' + line).join('\n')}\n${newText.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
if (!finishMetadata) {
append('runs.jsonl', JSON.stringify({ ...receipt, ...common, receipt: receiptPath, classification: 'F08_ORIGINAL_EXERCISE_TEST_ID_CORRECTION_AUTHOR_PASS_1247' }));
append('coordination-requests.jsonl', JSON.stringify({ ...common, request_id: 'W5-F08-FINITE-RECOVERY-SUCCESSOR-20261026', status: 'ORIGINAL_FAILED_EXERCISE_LOCATED_FINITE_AUTHOR_1_OF_1', authority: 'Coordinator12:47 finite F08 only after original need and prior failure located', receipt: receiptPath, original_red_preserved: true, test_only_delta: 'Two manual-new-1 expectations corrected to manual-new-2;assert refused apply consumes first UUID', result: 'Private all-writers-stopped backup/lock move;new admission once/close once,no_plan;old unknown/cycle bytes+mtime/effects/lock unchanged;820 inputs/drift[]', request: 'Bounded review of exact original exercise only;no arbitrary variants or substitution for actual W1/W4/W6 system integration. W5 will implement exact minimal domain metadata return surface if named by W6.', new_behavior_runs: 1, new_type_runs: 0, consecutive_no_progress_goal_turns: 0 }));
append('changes.jsonl', JSON.stringify({ ...common, change_id: 'W5-F08-FINITE-RECOVERY-SUCCESSOR-20261026', runs_added: 1, coordination_added: 1, new_behavior_runs: 1, new_type_runs: 0, new_raw_defects: 0, production_edits: [], historical_reds_preserved: true, consecutive_no_progress_goal_turns: 0, goal_status: 'active' }));
}

const currentFile = 'reviews/finite-remainder-current-20261026.json';
const current = JSON.parse(fs.readFileSync(path.join(dir, currentFile)));
const f08 = current.items.find(item => item.id === 'F08');
const replacement = { ...f08, status: 'ORIGINAL_QUIESCENT_EXERCISE_FINITE_AUTHOR_PASS_1247_REVIEW_PENDING', evidence: 'Original first0/1 UUID expectation located;refused apply consumes first UUID. Same original820-input private exercise successor-b1/1 natural0,drift[];all private owners stopped before backup/lock move,new identity once/close once/no_plan,old cycle unknown bytes+mtime/effects/lock unchanged.', remaining: 'Author bounded manual admission evidence only;exact nonauthor review remains. No live shared-home recovery,old-effect reconciliation,automatic/TTL/PID-only reclaim,power-loss or final system integration acceptance.', reports: [...f08.reports, path.basename(report)] };
patch(currentFile, JSON.stringify(f08, null, 2).split('\n').map(line => '    ' + line).join('\n') + ',', JSON.stringify(replacement, null, 2).split('\n').map(line => '    ' + line).join('\n') + ',');
patch(currentFile, '    "runs": 1255,\n    "coordination": 673,\n    "changes": 301,', '    "runs": 1256,\n    "coordination": 674,\n    "changes": 302,');
const auditLine = fs.readFileSync(path.join(dir, currentFile), 'utf8').split('\n').find(line => line.startsWith('  "current_action_blocker_audit":'));
patch(currentFile, auditLine, auditLine + '\n  "F08_finite_successor_1247": ' + JSON.stringify({ report: path.basename(report), receipt: receiptPath, result: '1/1 natural0', source_inputs: 820, original_red_preserved: true, new_behavior_runs: 1, new_type_runs: 0, production_edits: [], independent_acceptance: false, consecutive_no_progress_goal_turns: 0, supersedes: '04:48 no-progress/paused-F08 disposition after Coordinator12:47 finite authorization', integration_substitute: false }) + ',');
const note = '2026-10-26 coordinator12:47 finite F08 successor:original0/1 located to refused apply UUID allocation;test-only two IDs corrected plus explicit allocation assertion. Same original private exercise820 inputs1/1 natural0,drift/preservation[];all private writers stop before backup/lock move,new identity submit1/close1/no_plan,old cycle result_unknown/bytes+ns-mtime/effects/retained lock unchanged. Report `reviews/ao-manual-quiescent-recovery-successor-20261026.md`;author only,original red retained,no live shared-home/automatic recovery/system integration acceptance. W1 PlanTodo/W4 all-five AO/W6 corrected input+actual graph routed;stop metadata neighbor expansion,exact domain metadata surface can be implemented when named. Ledger1256/674/302,parent0,whole_clause_pass=false,goal active;substantive progress resets no-progress turns0. No production/types/build/provider/cross-chat send.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
append('reviews/current-action-blocker-audit-20261026.md', '\nSuperseded for F08/no-progress status by coordinator12:47 and `ao-manual-quiescent-recovery-successor-20261026.md`: original failed exercise corrected and passes1/1;substantive progress resets no-progress count0. Other owner/environment prerequisites remain.');
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
