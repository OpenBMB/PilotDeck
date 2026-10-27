import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 713); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 212);
const runs = ['a', 'b'].map((suffix, i) => {
  const root = join(artifacts, 'r3300-cron-owned-command-4630-' + suffix), r = JSON.parse(read(join(root, 'receipt.json')));
  const types = JSON.parse(read(join(root, 'focused-types-3810.json')));
  assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, i ? 14 : 18); assert.deepEqual(r.drift, []); assert.equal(types.diagnostics, i ? 0 : 5);
  if (!i) assert.ok(types.messages.every(m => m.includes('W5-cron-mutation-drain-1050.spec.ts:')));
  const manifest = JSON.parse(read(r.candidate));
  const drift = manifest.files.filter(f => !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f))));
  assert.deepEqual(drift, i ? [] : ['tests/nonfrontend-conformance/W5-cron-owned-command-4630.spec.ts']);
  for (const line of r.passing) assert.ok(read(r.artifact).split('\n').includes(line));
  return { ...r, receipt: join(root, 'receipt.json'), focused_types: types, current_drift_at_registration: drift };
});
const preserved = JSON.parse(read(join(artifacts, 'preserved-cron-repair-4620/preservation.json'))).preserved;
const production = ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'];
for (const p of preserved) {
  if (production.some(f => p.original === join(cwd, f))) continue;
  assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms);
}
for (const [name, fixture] of [['cron-runnow-input-4510', 'W5-cron-runnow-input-4510.spec.ts'], ['cron-manager-input-4540', 'W5-cron-manager-input-4540.spec.ts'],
  ['cron-delete-input-4570', 'W5-cron-delete-input-4570.spec.ts'], ['cron-delete-active-input-4580', 'W5-cron-delete-active-input-4580.spec.ts']]) {
  assert.ok(readFileSync(join(cwd, 'tests/nonfrontend-conformance', fixture)).equals(readFileSync(join(artifacts, 'r3300-' + name + '-a/tests/nonfrontend-conformance', fixture))));
}
const report = 'reviews/cron-owned-command-repair-4640.md', structured = 'reviews/cron-owned-command-repair-4640.json';
const evidence = { id: 'W5-4640-CR17-CR18-AUTHORIZED-REPAIR', status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW', defects: ['W5-CR-17', 'W5-CR-18'],
  authorization: 'Coordinator00:16 explicitly assigns only CronRuntime.ts/CronManager.ts CR17 runTaskNow and CR18 deleteTask input ownership before deferred work;freeze minimal candidate for Coordinator to assign W4;no cross-chat send.',
  production_edits: production, runs, preserved,
  frozen_candidate: runs[1].candidate,
  proven: 'Runtime run-now/delete synchronously project command scalar fields after stopping check,before trackControl microtask;getter failures reject exact original reason. Manager synchronously asserts accepting/captures task/project/stop flag before resolveTaskRuntime await and forwards same command. Four unchanged original red fixtures now green including runtime run-now,Manager selection,delete cleanup and stopRunning target. Original1200 active control/stop/refusal and1350 queued writer/deletion controls pass. Two new Manager deletion and getter/stopped-input controls pass.4630-b14/14 strict0/1362;4630-a18/18 additionally exercises unchanged1050 stop drain,with5 existing1050 test type diagnostics preserved separately.',
  remaining: 'Author repair only,not independently accepted. W4 must inspect exact frozen4630-b and preserved baseline;4630-a1050 evidence is behavior green with existing type diagnostic boundary. No generic create/update/stop snapshots,all fields/getters,wire or cross-process guarantee. AO24 untouched. No new retry/replay or production changes outside two owned files.',
  whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 CR17 CR18 Authorized Repair4640\n\n' + evidence.proven + '\n\n' + evidence.remaining + '\n\nMinimal frozen candidate: ' + evidence.frozen_candidate + '\n\n27 preservation records include two pre-edit production baselines and25 unchanged original red inputs/receipts bytes-mtime. Original4510/4540/4570/4580 fixtures unchanged. Local coordination row is the review handoff;Coordinator assigns W4,no cross-chat message sent.715 unique W5 runs/386 selected names/70 W6 groups/213 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), runs.map(r => ({ ...r, review_report: report, classification: 'AUTHORIZED_AUTHOR_REPAIR_PENDING_W4' })));
const defectPath = join(base, 'defects.jsonl');
for (const id of evidence.defects) {
  const before = read(defectPath).trimEnd().split('\n').find(l => JSON.parse(l).id === id), row = JSON.parse(before); assert.equal(row.status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
  row.status = evidence.status; row.repair_authorized = true; row.authorized_repair_4640 = { report, structured, frozen_candidate: evidence.frozen_candidate, coverage: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(defectPath, before, JSON.stringify(row));
}
const targets = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/UNI-03', 'cron/UNI-07', 'cron/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!targets.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.cron_owned_command_repair_4640 = { report, structured, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator dispatch W4', status: evidence.status, report,
  request: 'Assign independent review of frozen4630-b14/14 strict0/1362 and preserved original red/baseline. CR17/18 only two-file scalar command capture;original1200/1350 and separate1050 behavior retained. ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production, new_runs: runs.map(r => r.run_id), w5_runs: 715, selected_w5_green_names: 386, bounded_w6_repaired_groups: 70, queue_rows: 213, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4640:authorized CR17/18 two-file command capture,four unchanged original fixtures green.4630-b14/14 strict0/1362 minimal frozen candidate ready Coordinator->W4;4630-a18/18 with5 preexisting1050 test diagnostics retained.25 original preservation inputs unchanged/two pre-edit production baselines retained.715 runs/386 names/70 groups/213 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 715, names: 386, queue: 213, status: evidence.status, candidate: evidence.frozen_candidate, goal: 'ACTIVE' }));
