import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2650-linux-task-descendant-a';
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 1); assert.equal(run.failing.length, 1); assert.equal(run.passing.length, 0);
assert.deepEqual(run.drift, []); assert.equal(run.remote_frozen_files_byte_equal, true); assert.equal(candidate.files.length, 43);
const lines = read(run.artifact).split('\n');
const observations = JSON.parse(lines.find(line => line.startsWith('# W5_2650_OBSERVATIONS ')).slice('# W5_2650_OBSERVATIONS '.length));
const cleanup = JSON.parse(lines.find(line => line.startsWith('# W5_2650_OWNED_CLEANUP ')).slice('# W5_2650_OWNED_CLEANUP '.length));
assert.equal(observations.afterPublicStop, true); assert.equal(observations.afterOwnerDispose, true);
assert.equal(observations.persistedStatus, 'completed'); assert.equal(cleanup.live, false);
assert.equal(cleanup.pid, observations.descendant.pid); assert.equal(cleanup.start, observations.descendant.start);
assert.match(read(run.artifact), /# pass 0\n# fail 1/);
assert.equal(JSON.parse(read(join(root, 'typecheck-2650.json'))).diagnostics, 0);
const scopeOwners = {};
for (const owner of ['W3', 'W5']) {
  const scope = read(join(cwd, 'docs/plan/nonfrontend-conformance/remediation/' + owner + '-scope.json'));
  for (const file of ['src/tool/execution-world/DetachedShellPort.ts', 'src/tool/execution-world/ExecutionWorldBundle.ts', 'src/task/runtime/BackgroundTaskRuntime.ts']) {
    if (scope.includes('"' + file + '"')) scopeOwners[file] = owner;
  }
}
assert.deepEqual(scopeOwners, {
  'src/tool/execution-world/DetachedShellPort.ts': 'W3',
  'src/tool/execution-world/ExecutionWorldBundle.ts': 'W3',
  'src/task/runtime/BackgroundTaskRuntime.ts': 'W5',
});
const entry = { id: 'W5-2650-NATIVE-TASK-DESCENDANT', status: 'OPEN_CONFIRMED',
  owner: 'W3 execution provider/composition; W5 task consumer', scope_owners: scopeOwners,
  report: 'reviews/linux-task-descendant-2650.md', run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  test: candidate.tests[0], assertions: run.failing.map(line => line.replace(/^not ok \d+ - /, '')),
  clauses: ['task/LIFE/BEHAVIOR', 'task/RUNTIME/BOUNDARY'], observations, cleanup,
  typecheck: join(root, 'typecheck-2650.json'), profile: run.profile,
  cause: 'DetachedShellPort marks immediate leader exited and refuses later termination; ExecutionWorldBundle removes handle at leader exit; BackgroundTaskRuntime settles completed at child.exit, stop ignores finished tasks, dispose kills only running tasks. Native inherited group descendant remains after both calls.',
  fixture: 'Original native execution world, unrestricted Linux profile. exec Node leader spawns one same-process-group Node descendant with ignored stdout/stderr and IPC readiness before leader exit0. Descendant self-exits after6s as fallback. Test records /proc PID/starttime/group and explicitly SIGKILLs only same owned PID/starttime in finally before failing final assertion.',
  remaining: 'No constrained sandbox/Windows/reparented-new-session or arbitrary daemon tree guarantee; no production fix authorized in this continuation. W3 original owner must select lifecycle/group authority with W5 consumer before repair; coordinator dispatch only.',
  independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, production_modified: false,
  counting: 'Separate cross-owner execution finding1; historical41 first-red assertions/31 W5 findings retained. Selected W5 greens302 and bounded W6 groups47 unchanged. Earlier2620 b simple child greens retain their explicitly no-descendant scope.' };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Linux Native Task Descendant 2650\n\nOPEN_CONFIRMED0/1, actual Linux jinan40 native execution-world chain;43 frozen source files remotely equal and local focused compiler0 diagnostics.\n\n' + entry.cause + '\n\n' + entry.fixture + '\n\nObserved leader1523737 exit0; descendant1523744/start1937312417 stayed live after public stop and owner dispose while snapshot completed. Test-owned final cleanup confirmed nonlive before assertion failure; no fixture process leak. These IDs identify only this completed run.\n\n' + entry.remaining + '\n\n' + entry.counting + '\n\nNo W3 file edit, shared dependency/permission/service change or cross-chat send.\n');
let count = 0;
const clausesPath = join(base, 'clauses.jsonl');
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.linux_task_descendant_2650); row.linux_task_descendant_2650 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 2);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, owner: entry.owner,
  scope_owners: scopeOwners, report: entry.report, run_id: run.run_id,
  request: 'Coordinator dispatch original W3 execution provider/owner lifecycle finding; define retained group authority after leader exit and align W5 task settlement/stop/dispose. Preserve original counterexample, no W5 cross-owner repair.', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report,
  selected_w5_green_names: 302, historical_first_red_assertions: 41, w5_findings: 31,
  separate_cross_owner_open_findings: 1, bounded_w6_groups: 47, whole_clause_pass: false });
const update = 'Checkpoint2660: actual Linux native task descendant2650 red0/1/types0/43 frozen files remotely equal. Leader exits0/task snapshot completed; own same-group descendant still live after public stop and owner dispose. /proc PID+starttime-specific finally cleanup confirms nonlive before assertion. New separate OPEN cross-owner W3 execution provider/composition plus W5 task-consumer finding; coordinator request recorded/no send/no production fix. Earlier2620 simple-child2/2 remains bounded. Selected greens302/historical41 reds/31 W5 findings/47 W6 bounded groups unchanged. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2660.json'), JSON.stringify({ exit_code: 0, counterexample_tests: 1, counterexample_pass: 0,
  counterexample_fail: 1, own_descendant_cleanup_confirmed: true, local_type_diagnostics: 0,
  clause_attachments: count, selected_w5_green_names: 302, bounded_w6_groups: 47,
  separate_cross_owner_open_findings: 1, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ counterexample: '0/1', cleanup: cleanup.live, clauses: count, goal_complete: false }));
