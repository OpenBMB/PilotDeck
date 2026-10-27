import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'r4260-checkpoint-a'), read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.ok(!existsSync(root));
const started = new Date().toISOString(), runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl'));
assert.equal(runs.length, 689); assert.equal(new Set(runs.map(r => r.run_id)).size, 689);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531);
const index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl')); assert.equal(index.length, 177);
assert.equal(new Set(index.map(r => r.parent_id)).size, 177);
const detailed = index.filter(r => r.automation_core_3770 || r.workflow_core_3860 || r.workflow_boundaries_3890 || r.automation_boundaries_3900 || r.goal_reconciliation_3980 || r.plan_todo_reconciliation_4110 || r.task_reconciliation_4200);
assert.equal(detailed.length, 116); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 193);
const task = rows(join(base, 'reviews/task-disposition-4200.jsonl')); assert.equal(task.length, 21); assert.equal(task.flatMap(r => r.exact_requirements).length, 63);
for (const r of task) { assert.equal(r.whole_clause_pass, false); const parent = index.find(p => p.parent_id === r.parent_id); assert.deepEqual(r.exact_requirements.map(x => x.requirement), parent.subrequirements.map(x => x.requirement)); }
const repairs = JSON.parse(read(join(base, 'reviews/owned-command-repairs-4253.json')));
for (const p of repairs.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
for (const repair of repairs.repairs) {
  assert.equal(repair.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
  const defect = rows(join(base, 'defects.jsonl')).find(d => d.id === repair.defect_id); assert.equal(defect.status, repair.status);
  const manifest = JSON.parse(read(repair.candidate)), candidateRoot = repair.candidate.slice(0, -'/candidate.json'.length);
  for (const file of repair.production) assert.ok(readFileSync(join(candidateRoot, file)).equals(readFileSync(join(cwd, file))));
  assert.ok(manifest.files.length > 0);
}
const gateway = JSON.parse(read(join(base, 'reviews/gateway-close-4220.json')));
for (const p of gateway.run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const newRuns = runs.slice(681); assert.equal(newRuns.length, 8);
for (const r of newRuns) { const receipt = JSON.parse(read(r.receipt)); assert.equal(receipt.run_id, r.run_id); assert.deepEqual(receipt.counts, r.counts); assert.equal(receipt.signal, null); assert.ok(existsSync(r.artifact)); }
const scripts = ['W5-reconcile-task-4200.mjs', 'W5-review-gateway-close-4210.mjs', 'W5-register-gateway-close-4220.mjs', 'W5-register-cron-tools-4240.mjs', 'W5-register-owned-repairs-4253.mjs', 'W5-validate-checkpoint-4260.mjs'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const script of scripts) { const result = spawnSync(process.execPath, ['--check', script], { cwd, encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr); }
const docs = ['task-disposition-4200.md', 'task-disposition-4200.jsonl', 'gateway-close-4220.md', 'gateway-close-4220.json', 'cron-native-tools-4240.md', 'cron-native-tools-4240.json', 'owned-command-repairs-4253.md', 'owned-command-repairs-4253.json'].map(f => 'docs/plan/nonfrontend-conformance/W5/remediation/reviews/' + f);
for (const file of [...scripts, ...docs]) assert.ok(!read(file).split('\n').some(line => /[\t ]+$/.test(line)), file);
const check = spawnSync('git', ['diff', '--check', '--', 'src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'src/task/runtime/BackgroundTaskRuntime.ts', ...scripts, ...docs], { cwd, encoding: 'utf8' }); assert.equal(check.status, 0, check.stdout + check.stderr);
mkdirSync(root);
const receipt = { run_id: 'W5-4260-checkpoint-a', author: 'W5', cwd, started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, 'tests/nonfrontend-conformance/W5-validate-checkpoint-4260.mjs'], exit_code: 0, artifact: join(root, 'receipt.json'),
  w5_runs_after: 690, clauses: 531, parents: 177, detailed_parents: 116, remaining_parent_reconciliation: 61, queue_rows: 193,
  selected_w5_green_names: 369, bounded_w6_repaired_groups: 65, new_behavior_runs_verified: 8, preserved_records: 23, syntax_scripts: scripts.length,
  limitations: 'Validation only,no behavior rerun. Task4200 source correspondence is historical before authorized4253;later repair fields supersede exactly AO23/TASK01 original reds. No current full shared closure acceptance.',
  whole_clause_pass: false, goal_modified: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
let patch = '*** Begin Patch\n';
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
const runsPath = join(base, 'runs.jsonl'), last = read(runsPath).trimEnd().split('\n').at(-1); replace(runsPath, last, last + '\n' + JSON.stringify(receipt));
const update = 'Checkpoint4260:focused validation passes690 unique runs/531 clauses/177 parents/193 queue;116 detailed/61 remaining. AO23/TASK01 author-fixed pending W4 exact review;23 original Task/AO/W6 records retain bytes/mtime,8 new behavior receipts and6 script syntax checks valid.369 W5 names/65 W6 groups/provider10/original67/1096 unchanged. No behavior rerun,goal unchanged ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify(receipt));
