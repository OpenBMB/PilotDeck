import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-task-tool-native-admission-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1090);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 531);
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json'));
assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.equal(types.diagnostics, 0);
const files = json(run.candidate).files;
const currentDrift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
assert.deepEqual(currentDrift, []);
const measured = JSON.parse(read(run.artifact).split('\n').find(line => line.startsWith('# {"actualToolRuntime":')).slice(2));
assert.equal(measured.nativeWrites, 3); assert.equal(measured.providerStarts, 1); assert.equal(measured.permissionDecisions, 1);
const report = 'reviews/task-tool-native-admission-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_TASK_TOOL_NATIVE_ADMISSION', receipt, run, types, captured_inputs: files.length, current_drift_at_registration: currentDrift, measured,
  covered: 'Actual ToolRuntime registers builtin task_create and calls alias TaskCreate. One permission decision precedes original native first snapshot write held before IO. Caller changes command/agent/kind and original context cwd/session/env after this barrier. Releasing original write yields one success with original toolCallId and canonical task_create name;three native writes preserve original command/cwd/session/agent/kind and completed cold task. Exactly one controlled provider receives original command/cwd/env. Caller replacement values remain unchanged;no automatic retry or physical command execution.',
  interpretation: 'Extends independently reviewed TASK01 direct Port snapshot repair through actual public tool conversion/alias/permission and native admission. It closes only the prior missing ToolRuntime suffix after task-owner admission. ToolRuntime owns earlier validation/hooks/permission waits;this fixture does not hold or mutate during them. Context scalar copies happen before this barrier and nested env ownership is provided by task Runtime snapshot.',
  limits: 'Author1/1 strict0/1336,exact candidate pending independent W4 review. Controlled shell with immediate successful exit,no real process/descendant/provider disposal refusal;no permission-wait mutation,wire/AgentLoop/cross-process claim or complete shared ToolRuntime input-snapshot acceptance. Existing physical Linux/provider-dual-failure and Task direct-port reds retained. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Task Tool Native Admission\n\n' + [evidence.covered, evidence.interpretation, evidence.limits,
  'Captured inputs' + files.length + ',current drift[].1091 run rows/532 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-TASK-TOOL-NATIVE-ADMISSION-20261025', status: evidence.status, report, candidate: run.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['task/CALL/BEHAVIOR', 'task/ENTITY/BEHAVIOR', 'task/UNI-05/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.task_tool_native_admission_20261025 = { report, candidate: run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const before of read(join(base, 'defects.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.id !== 'W5-TASK-01') continue;
  row.actual_tool_admission_successor_20261025 = { report, receipt, status: evidence.status, prior_independent_status_unchanged: true, whole_clause_pass: false };
  replace(join(base, 'defects.jsonl'), before, JSON.stringify(row));
}
append('changes.jsonl', { id: 'W5-TASK-TOOL-NATIVE-ADMISSION-20261025', report, production: [], runs: 1091, coordination: 532, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Actual TaskCreate ToolRuntime/native admission suffix1/1 strict0/1336:original identity/environment retained across held first write,one controlled provider start;earlier permission/wire/AgentLoop windows remain open.1091 runs/532 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1091, coordination: 532, linked, captured_inputs: files.length, currentDrift }));
