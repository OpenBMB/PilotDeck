import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1079);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 525);
const captures = ['a', 'b'].map((suffix, index) => {
  const root = join(artifacts, 'r3300-ao-manager-native-history-refusal-20261025-' + suffix), receipt = join(root, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, index === 0 ? 1 : 0); assert.deepEqual(run.drift, []);
  const files = json(run.candidate).files;
  return { root, receipt, run, captured_inputs: files.length, current_drift_at_registration: files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file)))) };
});
const final = captures[1], types = json(join(final.root, 'focused-types-3810.json')); assert.equal(types.diagnostics, 0);
const measured = JSON.parse(read(final.run.artifact).split('\n').find(line => line.startsWith('# {"actualTimer":')).slice(2));
assert.equal(measured.postDiscoveryCorruptionRefused, true); assert.equal(measured.sameDiscoveryAliasRecovered, true); assert.equal(measured.submits, 1);
const report = 'reviews/ao-manager-native-history-refusal-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_PUBLIC_NATIVE_HISTORY_REFUSAL_RECOVERY', captures, types, measured,
  covered: 'Public Manager.start original real timer/default native catalog+reader discovers valid title/prompt/chat_1 and admits one held controlled Gateway turn. Fixture appends malformed line only after discovery. Actual ToolRegistry/ToolRuntime/controlled permission alias read refuses with tool_execution_failed and original native recovery diagnostic,while same discovery override/context remains active,no extra submit/close. Damaged transcript bytes/ns mtime unchanged. Explicit fixture-only valid-byte restoration then second actual tool call in same context resolves original alias/title/user and parent metadata. Public stop drains original turn,close and one no_plan native history;restored bytes/ns mtime preserved.',
  reuse: 'Prior native-chat-refusal fails catalog before Gateway submit;prior native-chat success proves healthy actual alias. This case adds native exact-history failure after successful discovery and explicit same-context recovery;injected Error matrices and healthy projection not rerun.',
  fixture: 'Initial a0/1 expected malformed/JSON/invalid wording;native correctly returned Session transcript has error diagnostics; recovery refused. Final b changes only error-text expectation,passes1/1 strict0/1370. a source/log retained as fixture assertion failure,not product red.',
  limits: 'Controlled PermissionDecisionPort/Gateway,no AgentLoop/model/wire/physical disposal. Corruption and restoration are explicit isolated fixture actions,not automatic product repair or retry. No stale-read atomicity,cross-process or complete catalog proof. Source byte/mtime preservation refers to original transcript only. Exact candidate pending W4;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# AO Native History Refusal And Recovery\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.fixture, evidence.limits,
  'Final543 frozen inputs,current drift:' + JSON.stringify(final.current_drift_at_registration) + '.1081 run rows/526 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, review_report: report,
  focused_types: capture === final ? types : undefined, classification: capture === final ? evidence.status : 'FIXTURE_NATIVE_ERROR_TEXT_EXPECTATION_FAILURE' })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-MANAGER-NATIVE-HISTORY-REFUSAL-20261025', status: evidence.status, report, candidate: final.run.candidate,
  independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_native_history_refusal_20261025 = { report, candidate: final.run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', [{ id: 'W5-AO-MANAGER-NATIVE-HISTORY-REFUSAL-20261025', production: [], report, runs: 1081, coordination: 526, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Public AO/default native reader/actual history ToolRuntime post-discovery corruption refusal+explicit same-context recovery1/1 strict0/1370:one submit/close/no_plan,original alias and bytes/ns mtime preserved. Initial error-text fixture failure retained.1081 run rows/526 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1081, coordination: 526, linked, captured: final.captured_inputs, drift: final.current_drift_at_registration }));
