import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 708); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 208);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-manager-input-4540-a';
const run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 1); assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 1); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const line of [...run.passing, ...run.failing]) assert.ok(read(run.artifact).split('\n').includes(line));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
for (const file of ['tests/nonfrontend-conformance/W5-register-manager-input-4550.mjs']) {
  assert.equal(spawnSync(process.execPath, ['--check', file], { cwd, encoding: 'utf8' }).status, 0);
}
for (const file of ['tests/nonfrontend-conformance/W5-register-manager-input-4550.mjs', 'tests/nonfrontend-conformance/W5-cron-manager-input-4540.spec.ts']) assert.ok(!read(join(cwd, file)).split('\n').some(l => /[\t ]+$/.test(l)));
const report = 'reviews/cron-manager-input-4550.md', structured = 'reviews/cron-manager-input-4550.json';
const evidence = { id: 'W5-4550-CRON-MANAGER-INPUT', defect_id: 'W5-CR-17', status: 'SAME_DEFECT_MANAGER_RED_TOOL_BOUNDARY_GREEN',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  proven: 'Native CronManager public runTaskNow reads original task-1/project to resolve runtime;held actual native task list allows caller replacement taskId/project. Resolution still selects original project but same input reference reaches native runtime,which creates task-3 from task-2 message. Same schedule through actual manager cron_run_now tool remains task-1 because tool spreads input synchronously and overrides project with context.cwd. Both paths retain two originals and same native project,one child,zero submit/abort;manager.stop completes before final assertion.',
  remaining: 'Manager red belongs existing CR17,no new defect/global count. Tool green only proves this caller-reference schedule;does not accept all ToolRuntime/schema/getter/wire boundaries. No cross-project task creation or authorization bypass observed. Native runtime and Manager admission both need separate owner consideration if repair authorized;CR16 update-only scope retained.',
  source_anchors: ['src/cron/runtime/CronManager.ts:runTaskNow and resolveTaskRuntime', 'src/cron/runtime/CronRuntime.ts:runTaskNowInternal listTasks then input.taskId', 'src/cron/tool/CronRunNowTool.ts:runtime.runTaskNow({ ...input, projectKey: context.cwd })'],
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Manager Input4550\n\n' + evidence.proven + '\n\n' + evidence.remaining + '\n\n4540-a1/2 strict noEmit0/1356,red final selection only;all captured inputs equal current.709 unique W5 runs/384 selected names/69 W6 groups/209 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. No production edit,cross-chat send or goal mutation. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: report, classification: evidence.status }]);
const defectPath = join(base, 'defects.jsonl'), before = read(defectPath).trimEnd().split('\n').find(l => JSON.parse(l).id === evidence.defect_id);
const defect = JSON.parse(before); assert.equal(defect.status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
defect.manager_tool_4550 = { report, structured, run_id: run.run_id, coverage: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
replace(defectPath, before, JSON.stringify(defect));
const target = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/UNI-03', 'cron/UNI-07', 'cron/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!target.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.cron_manager_input_4550 = { report, structured, defect_id: evidence.defect_id, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W4;Cron owner', status: evidence.status, defect_id: evidence.defect_id, report, request: evidence.proven + ' ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], existing_red: evidence.defect_id, w5_runs: 709, selected_w5_green_names: 384, bounded_w6_repaired_groups: 69, queue_rows: 209, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4550:4540 Manager/tool run-now1/2 strict0/1356. Manager original-project resolution still hands mutable task selection to runtime;actual tool synchronous spread keeps original selection. Same CR17,no extra defect;709 runs/384 names/69 W6 groups/209 queue. Goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 709, names: 384, queue: 209, defect: evidence.defect_id, goal: 'ACTIVE' }));
