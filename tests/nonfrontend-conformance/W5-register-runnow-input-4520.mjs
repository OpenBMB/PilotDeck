import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 706); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 207);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-runnow-input-4510-a';
const run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 1); assert.equal(run.counts.fail, 1); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const log = read(run.artifact); assert.ok(log.includes('"childMessage":"Other task message"')); assert.ok(log.includes('One admitted run-now must keep original selection'));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/cron-runnow-input-4520.md', structured = 'reviews/cron-runnow-input-4520.json';
const evidence = { id: 'W5-4520-CRON-RUNNOW-INPUT', defect_id: 'W5-CR-17', status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  source: 'src/cron/runtime/CronRuntime.ts', test: 'tests/nonfrontend-conformance/W5-cron-runnow-input-4510.spec.ts',
  authority: 'docs/architecture/module-entity-contract.zh.md:193 default read-only input;547 input immutability evidence. Same admitted command selection must retain attribution across await;CR16 update-only repair does not cover runTaskNow.',
  proven: 'Native direct runTaskNow called with task-1. Original taskStore.listTasks reads actual native task file then waits;caller replaces input.taskId with task-2. Before release task file bytes/mtime unchanged. After release runtime creates task-3 using task-2 Other task message,not task-1 Original selected message. Both originals retained,cold native child equals live returned child identity,three task IDs total,zero submit/abort;runtime stop completed before final failing assertion.',
  remaining: 'Only direct native runtime command and controlled held native list read. No manager/tool/wire caller-mutation or cross-project bypass claimed. No scheduler execution/provider/channel effect. Canonical CR17 pending independent review;original global67/1096 count unchanged.',
  minimum_repair_plan: 'If separately authorized,capture owned run-now task identity before deferred action/first await and use consistently;preserve stop-drain refusal1050 and original run-now task/session ownership controls. No repair is authorized in this continuation.',
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
assert.ok(!rows(join(base, 'defects.jsonl')).some(r => r.id === evidence.defect_id));
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Run-Now Input4520\n\n' + evidence.proven + '\n\n' + evidence.authority + '\n\n' + evidence.remaining + '\n\n' + evidence.minimum_repair_plan + '\n\n4510-a0/1 strict noEmit0/1355;red is final original-selection assertion,not fixture/setup refusal. CR16 remains INDEPENDENTLY_VERIFIED_BOUNDED for updateTask only.707 unique W5 runs/383 selected names/69 W6 groups/208 queue/531 subrequirements/177 detailed parents/provider10;goal ACTIVE,Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: report, classification: evidence.status }]);
append(join(base, 'defects.jsonl'), [{ id: evidence.defect_id, canonical_id: evidence.defect_id, status: evidence.status, owner: 'W5 Cron;coordinator delegation/W4 independent review pending', summary: 'runTaskNow reads caller taskId after held native listTasks and can create child from a later caller-selected task.', source: [evidence.source], test: evidence.test, first_red: run.run_id, artifact: run.artifact, report, authority: evidence.authority, minimum_repair_plan: evidence.minimum_repair_plan, production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false }]);
const target = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/UNI-03', 'cron/UNI-07', 'cron/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!target.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.cron_runnow_input_4520 = { report, structured, defect_id: evidence.defect_id, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W4;Cron owner', status: evidence.status, defect_id: evidence.defect_id, report, request: evidence.proven + ' ' + evidence.minimum_repair_plan, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], new_red: evidence.defect_id, w5_runs: 707, selected_w5_green_names: 383, bounded_w6_repaired_groups: 69, queue_rows: 208, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4520:4510 native run-now input0/1 strict0/1355,task-1 admitted then caller replacement during native read creates task-3 from task-2;originals retained,zero dispatch. W5-CR-17 open,no production repair;CR16 update-only independent acceptance retained.707 runs/383 names/69 W6 groups/208 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 707, defect: evidence.defect_id, queue: 208, goal: 'ACTIVE' }));
