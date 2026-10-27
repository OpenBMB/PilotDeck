import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 709); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 209);
const roots = ['r4560-telemetry-830-a', 'r3300-cron-delete-input-4570-a', 'r3300-cron-delete-active-input-4580-a'];
const runs = roots.map((name, i) => {
  const root = join(artifacts, name), r = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(r.exit_code, i ? 1 : 0); assert.equal(r.counts.pass, i ? 0 : 8); assert.equal(r.counts.fail, i ? 1 : 0); assert.deepEqual(r.drift, []);
  for (const file of JSON.parse(read(r.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  for (const line of [...r.passing, ...r.failing]) assert.ok(read(r.artifact).split('\n').includes(line));
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  const types = i ? JSON.parse(read(join(root, 'focused-types-3810.json'))) : undefined;
  if (types) assert.equal(types.diagnostics, 0);
  return { ...r, receipt: join(root, 'receipt.json'), focused_types: types };
});
assert.deepEqual(runs[0].current_drift, []); assert.equal(runs[0].exact_original_fixture, true); assert.equal(runs[0].exact_one_line_repair, true);
assert.ok(read(runs[1].artifact).includes('"firstOverride":true,"secondOverride":false,"closes":["cron:task-2"]'));
assert.ok(read(runs[2].artifact).includes('"tasks":["task-1"]'));
const telemetry = { id: 'W5-4590-TELEMETRY830', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', run: runs[0],
  proven: 'Independent exact8308/8:unchanged original828 two held503 batch retry/exhaustion assertions now FIFO through saved envelopes/cold restore. Three overflow/toggle,two original held shutdown and one private native loopback idempotent receiver controls pass. Nine frozen/current inputs equal,eight original author/red records preserved bytes/mtime. Exact production delta is batch.reverse() before existing unshift loop.',
  remaining: 'Sender queue ordering only. Persistence failure visibility,atomic crash recovery,total-memory policy,production analytics receiver and remote exactly-once ingestion remain open. No real provider/channel or production analytics call;no parent/global acceptance.',
  production_edits: [], whole_clause_pass: false, repaired_group_increment: 1 };
const deletion = { id: 'W5-4590-CRON-DELETE-INPUT', defect_id: 'W5-CR-18', status: 'OPEN_AUTHOR_COUNTEREXAMPLE', runs: runs.slice(1),
  proven: '4570 deleteTask(task-1) enters actual native store delete with captured task-1 then waits. Caller replaces taskId with task-2;storage deletes task-1 but postawait cleanup closes cron:task-2/removes its override,leaving original override. Two original tasks before wait bytes/mtime unchanged;one deletion,zero dispatch/abort.4580 recurring task-1 runs through controlled Gateway;delete stopRunning sends exact abort for task-1/run task-3 and waits. Caller replaces taskId during abort. Original run settles stopped,but task-2 is deleted/closed,recurring task-1 and override survive. Native cold records,one submit/abort and zero active runs verified;runtime stop completes before final failing assertions in both cases.',
  authority: 'docs/architecture/module-entity-contract.zh.md default input-readonly and input-immutability evidence;one admitted deletion must keep task/session ownership through stop,persistence and cleanup.',
  remaining: 'Direct runtime command only,controlled held native storage or Gateway abort. No manager/tool/wire coverage for deletion mutation,no real provider/channel,physical cancellation or cross-project bypass claim. CR18 is deletion/cleanup boundary distinct from CR17 run-now and accepted CR16 update-only repair. Independent review pending;global67/1096 unchanged.',
  minimum_repair_plan: 'Only if separately authorized,capture delete command before deferred action and retain original identity for stop,delete and release. Preserve exact refusal/no replay and1200 stop-drain/1350 session-release controls;do not close another task session. No repair authorization here.',
  production_edits: [], whole_clause_pass: false };
const reviewReport = 'reviews/telemetry-independent-4590.md', reviewJson = 'reviews/telemetry-independent-4590.json';
const deleteReport = 'reviews/cron-delete-input-4590.md', deleteJson = 'reviews/cron-delete-input-4590.json';
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, reviewJson), JSON.stringify(telemetry, null, 2));
add(join(base, reviewReport), '# W5 Telemetry830 Independent Review4590\n\n' + telemetry.proven + '\n\n' + telemetry.remaining + '\n\nW6 bounded repaired groups69 to70. Original8280/2 preserved;independent review adds no selected W5 green-name count. QQ/current HTTP changes avoided.\n');
add(join(base, deleteJson), JSON.stringify(deletion, null, 2));
add(join(base, deleteReport), '# W5 Cron Delete Input4590\n\n' + deletion.proven + '\n\n' + deletion.authority + '\n\n' + deletion.remaining + '\n\n' + deletion.minimum_repair_plan + '\n\n4570-a0/1 and4580-a0/1 each strict noEmit0/1355,no frozen/current drift. Final attribution assertions are product reds,not setup failures.712 unique W5 runs/384 selected names/70 W6 groups/211 queue/531 subrequirements/177 detailed parents/provider10. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), runs.map((r, i) => ({ ...r, review_report: i ? deleteReport : reviewReport,
  independent_disposition: i ? undefined : telemetry.status, classification: i ? deletion.status : 'INDEPENDENT_EXACT_FROZEN_TELEMETRY_FIFO' })));
assert.ok(!rows(join(base, 'defects.jsonl')).some(r => r.id === deletion.defect_id));
append(join(base, 'defects.jsonl'), [{ id: deletion.defect_id, canonical_id: deletion.defect_id, status: deletion.status, owner: 'W5 Cron;coordinator delegation/W4 independent review pending',
  summary: 'Mutable deleteTask identity diverges across awaits:committed deletion releases another session,and stopRunning can stop original then delete another task.', source: ['src/cron/runtime/CronRuntime.ts'],
  test: 'tests/nonfrontend-conformance/W5-cron-delete-input-4570.spec.ts', additional_test: 'tests/nonfrontend-conformance/W5-cron-delete-active-input-4580.spec.ts',
  first_red: runs[1].run_id, confirmation: runs[2].run_id, report: deleteReport, artifact: runs[1].artifact, authority: deletion.authority,
  minimum_repair_plan: deletion.minimum_repair_plan, production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false }]);
const targets = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/UNI-03', 'cron/UNI-07', 'cron/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!targets.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.cron_delete_input_4590 = { report: deleteReport, structured: deleteJson, defect_id: deletion.defect_id, covered: deletion.proven, remaining: deletion.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: telemetry.id, owner: 'Coordinator/W6 Telemetry', status: telemetry.status, report: reviewReport, request: telemetry.proven + ' ' + telemetry.remaining, cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: deletion.id, owner: 'Coordinator/W4;Cron owner', status: deletion.status, defect_id: deletion.defect_id, report: deleteReport, request: deletion.proven + ' ' + deletion.minimum_repair_plan, cross_chat_message_sent: false, whole_clause_pass: false },
]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-4590-REVIEW-DELETE', production: [], new_runs: runs.map(r => r.run_id), new_red: deletion.defect_id,
  w5_runs: 712, selected_w5_green_names: 384, bounded_w6_repaired_groups: 70, queue_rows: 211, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4590:W6 telemetry830 independently8/8 exact original828 unchanged,one-line FIFO repair,nine inputs equal/eight bytes-mtime records retained;W6 groups70. Cron4570/4580 each0/1 strict0/1355 expose deletion/session mismatch and stop-original/delete-other;CR18 open,no production repair.712 runs/384 names/70 groups/211 queue,goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 712, names: 384, w6_groups: 70, queue: 211, defect: deletion.defect_id, goal: 'ACTIVE' }));
