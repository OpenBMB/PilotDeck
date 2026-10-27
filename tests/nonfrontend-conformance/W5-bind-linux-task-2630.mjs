import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2620-linux-native-task-b';
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 2); assert.deepEqual(run.drift, []);
assert.equal(run.profile.platform, 'linux'); assert.equal(run.remote_frozen_files_byte_equal, true);
assert.equal(candidate.files.length, 43); assert.equal(JSON.parse(read(join(root, 'typecheck-2620.json'))).diagnostics, 0);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
assert.deepEqual(drift, []);
const entry = { id: 'W5-2620-linux-native-task', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['task/CALL/BEHAVIOR', 'task/LIFE/BEHAVIOR', 'task/PERSIST/BEHAVIOR', 'task/EXT/BOUNDARY', 'task/RUNTIME/BOUNDARY'],
  source: ['src/tool/execution-world/ExecutionWorldBundle.ts', 'src/tool/execution-world/DetachedShellPort.ts',
    'src/task/runtime/BackgroundTaskRuntime.ts', 'src/task/storage/BackgroundTaskSnapshotStore.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), report: 'reviews/linux-native-task-2620.md',
  typecheck: join(root, 'typecheck-2620.json'), profile: run.profile, captured_files: 43, current_drift: drift,
  covered: 'Actual jinan40 native Linux original execution-world/DetachedShellPort/BackgroundTaskRuntime. First real child completes exit0 with exact session/agent/output, PID nonlive; owner cached disposal drains and cold native state/output preserves original task without new completion or snapshot mutation. Second case selects exact target via public agent filter, stops resistant SIGTERM child with30ms grace/SIGKILL escalation while sibling stays running, then world cached disposal drains sibling, persists both cancelled and refuses later start.',
  remaining: 'Unrestricted danger-full-access profile only, exec shell replacement ensures PID is Node task. No descendant/orphan group, constrained Seatbelt/nsjail/cgroup, Gateway task invocation, abrupt crash, fsync/power-loss or all-Linux claim. Native /proc is real but nonlive check accepts zombie/absence and does not certify all resources. Local focused compiler238 files/0 diagnostics, not remote compiler. Linux constrained sandbox remains exact owner/config prerequisite; Windows user-excluded/not tested.',
  fixture: { original_run: 'W5-2620-linux-native-task-a', behavioral_pass: 2, type_diagnostics: 1,
    reason: 'Runtime object exposed killForAgent but declared ExecutionWorldBackgroundTasks does not; initial test used undeclared implementation method.',
    correction: 'Use declared list({agentId}) and stop(taskId,{graceMs:30}) with exact selected identity. Original a retained, not accepted or recounted.' },
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Linux Native Task 2620\n\nAUTHOR_EXECUTED_BOUNDED b2/2, local focused types0/238 sources. Remote Linux x64 Node22.23.1/kernel5.15.0-60-generic;43 captured files remotely byte-equal, current selected capture unchanged.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nInitial a2/2 had TS2339 for undeclared killForAgent use; preserved and excluded. Public list/stop correction b2/2/types0. Same first assertion reused across a/b, authoritative b only; two new selected names300 to302, not four. Remote task-specific directories/resources only, borrowed dependencies read-only, no install/shared process/permission change.\n\nHistorical41 first reds/31 W5 findings retained; separate W6 cancellation finding independently verified bounded2610.46 bounded W6 groups, no whole-clause or goal completion.\n');
let count = 0; const clausesPath = join(base, 'clauses.jsonl');
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.linux_native_task_2620); row.linux_native_task_2620 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 5);
const update = 'Checkpoint2630: actual Linux native execution-world task2620 b2/2,43 frozen files remotely equal, local focused types0/238. Complete child/output/session/agent and cold no-replay state; public agent filter/stop escalates resistant child while sibling stays live, owner disposal drains sibling/persists cancelled/refuses late start. Initial a2/2 undeclared killForAgent TS2339 fixture preserved/excluded, corrected public list+stop b. Two new names300 to302/five clause attachments.46 bounded W6 groups, historical41 reds/31 W5 findings; separate cancel-emitter repair independently bounded2610. Constrained Linux sandbox still awaits exact executable/rootfs/config/delegated cgroup binding; Windows user excluded/not tested. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-2630-LINUX-NATIVE-TASK', status: entry.status,
  report: entry.report, run_id: run.run_id, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, unique_selected_green_names: 302, whole_clause_pass: false });
add(join(root, 'validation-2630.json'), JSON.stringify({ exit_code: 0, tests: 2, captured_files: 43, remote_source_bytes_equal: true,
  local_focused_type_diagnostics: 0, clause_attachments: count, unique_selected_green_names: 302,
  bounded_w6_groups: 46, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 2, clauses: count, names: 302, goal_complete: false }));
