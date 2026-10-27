import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows(join(base, 'runs.jsonl')).length, 665);
assert.ok(!rows(join(base, 'defects.jsonl')).some(r => r.id === 'W5-CR-16'));
const roots = ['red', 'b', 'c'].map(s => join(artifacts, 'r3300-cron-update-input-4010-' + s));
const runs = roots.map(root => {
  const r = JSON.parse(read(join(root, 'receipt.json'))); assert.equal(r.exit_code, 1); assert.equal(r.counts.fail, 1); assert.deepEqual(r.drift, []);
  return { ...r, receipt: join(root, 'receipt.json'), review_report: 'reviews/cron-update-input-4020.md' };
});
assert.ok(read(runs[0].artifact).includes("runAt: '2026-10-25T00:00:00.000Z'"));
for (const r of runs.slice(1)) {
  const log = read(r.artifact); assert.ok(log.includes('One admitted command must not mix original schedule with late caller message'));
  assert.ok(log.includes('"actual":"late caller replacement"')); assert.ok(log.includes('"updates":1,"effects":0'));
}
const typesB = JSON.parse(read(join(roots[1], 'focused-types-3810.json'))), typesC = JSON.parse(read(join(roots[2], 'focused-types-3810.json')));
assert.equal(typesB.diagnostics, 1); assert.equal(typesC.diagnostics, 0);
const manifest = JSON.parse(read(runs[2].candidate));
for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(roots[2], file))), file);
for (const file of manifest.files.filter(f => f.startsWith('src/'))) for (const root of roots) {
  assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(cwd, file))), file);
}
const target = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/UNI-03', 'cron/UNI-07', 'cron/UNI-08'];
function anchor(path, text, last = false) { const lines = read(join(cwd, path)).split('\n'); const line = last ? lines.findLastIndex(l => l.includes(text)) : lines.findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; }
const evidence = { id: 'W5-4020-CRON-INPUT-BOUNDARY', defect_id: 'W5-CR-16', status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  clauses: target.map(id => id + '/BEHAVIOR'), test: 'tests/nonfrontend-conformance/W5-cron-update-input-4010.spec.ts',
  run: runs[2], focused_types: typesC, original_counterexample: runs[1].run_id, fixture_attempt: runs[0].run_id,
  source_anchors: [anchor('src/cron/runtime/CronRuntime.ts', 'return this.trackControl(() => this.updateTaskInternal(input));'),
    anchor('src/cron/runtime/CronRuntime.ts', 'const updated = await this.store.updateTask(input.taskId, (current) => {'),
    anchor('src/cron/runtime/CronRuntime.ts', 'message: input.message,', true),
    anchor('src/cron/runtime/CronManager.ts', 'return runtime.updateTask(input);'),
    anchor('docs/architecture/module-entity-contract.zh.md', '输入是否只读'),
    anchor('docs/architecture/module-entity-contract.zh.md', '输入不可变、重复操作、并发排空')],
  proven: 'After schedule normalization and store admission wait,caller changes message and schedule. One native updater persists original schedule plus late message at revision1;returned task and cold native task equal. Before release source bytes/mtime unchanged;zero Gateway submit/abort effects;owner stop completed before final red assertion.',
  remaining: 'Only direct native CronRuntime.updateTask and message replacement scene executed. Manager/tool/native wire mutable object boundary,expectedRevision/project identity mutation,other controls,concurrent external writers and physical effects not accepted.',
  production_edits: [], repair_authorized: false, whole_clause_pass: false };
const defect = { id: 'W5-CR-16', canonical_id: 'W5-CR-16', status: 'OPEN_AUTHOR_COUNTEREXAMPLE', owner: 'W5 native Cron owner;Coordinator repair delegation and W4 independent review pending',
  summary: 'Admitted Cron update normalizes schedule before waiting for store but later updater reads caller message,so one revision mixes original schedule with later caller replacement.',
  source: ['src/cron/runtime/CronRuntime.ts'], test: evidence.test, first_red: runs[1].run_id, confirmation: runs[2].run_id,
  excluded_fixture_attempt: runs[0].run_id, artifact: runs[2].artifact, report: 'reviews/cron-update-input-4020.md',
  authority: 'module-entity-contract.zh.md public method input-readonly default and section547 input-immutability evidence;single admitted command attribution',
  minimum_repair_plan: 'If delegated,capture validated update command once at public admission,including scalar fields and detached schedule,and use same stable command for validation/store updater. Preserve original CAS/refusal and no replay semantics;original test must turn green plus exact original controls.',
  evidence, production_repair: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-update-input-4020.json'), JSON.stringify(evidence, null, 2));
add(join(base, 'reviews/cron-update-input-4020.md'), `# W5 Cron Update Input Boundary4020

New W5-CR-16 remains OPEN_AUTHOR_COUNTEREXAMPLE. Public CronRuntime.updateTask retains caller input through deferred control and native store updater. updateTaskInternal validates/copies schedule before awaiting store ownership,but callback reads input.message,projectKey and expectedRevision later. The executed scene modifies only message and schedule during an exact-path held original updateTask call. Native store updater then commits once:revision1,original Oct25 schedule,late caller message. Returned task and fresh CronTaskStore cold read equal. Gateway submit/abort count0;stop completed before final assertion. Source bytes/mtime remain unchanged while held. Native atomic file writer's original ENOENT fallback warnings are retained,not test failure cause.

Initial4010-red0/1 fails an incorrect fixture expectation that once schedule normalizes its ISO spelling. That record is excluded from product evidence and retained. Corrected4010-b0/1 reaches the mixed-command assertion,with one missing-provider-method typing diagnostic.4010-c supplies the unchanged native provider methods and overrides the same original create;it again fails the same target assertion0/1 with focused strict0/1354. All production closure files are byte-equal across three attempts/current. No production edits or repair authorization inferred. Expected test failure is not converted into a green characterization.

The exact public-command requirement comes from module-entity-contract.zh.md input-readonly default and explicit input-immutability evidence. Minimal repair plan is a single admitted command snapshot reused by validation/updater,subject to coordinator delegation and W4 independent review. No manager/tool/wire mutation scene,expectedRevision/project mutation,other control,external writer or business execution is claimed. Cross-process topology remains independently undecided;this local alias counterexample does not resolve it.

Three runs retained/registered:665 to668 unique W5 runs;531 clauses,181 queue rows.351 selected W5 green names/63 repaired W6 groups/provider10 unchanged;76 detailed parents/101 remaining,goal ACTIVE. Original global67/1096 unchanged;this is a new local author finding. Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), runs.map((r, i) => ({ ...r, disposition: i === 0 ? 'FIXTURE_TIME_FORMAT_FAILURE_EXCLUDED' : i === 1 ? 'AUTHOR_COUNTEREXAMPLE_WITH_TYPING_DIAGNOSTIC' : 'AUTHOR_COUNTEREXAMPLE_CONFIRMED_STRICT', ...(i === 2 ? { focused_types: typesC } : {}) })));
append(join(base, 'defects.jsonl'), [defect]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: 'W5-4020-CRON-INPUT-BOUNDARY', owner: 'Coordinator/W4', status: 'OPEN_AUTHOR_COUNTEREXAMPLE_NO_REPAIR_AUTHORIZATION',
  report: 'reviews/cron-update-input-4020.md', defect_id: defect.id, request: 'Independently review native admitted-command mixture;select narrowly delegated repair scope before production changes', cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!target.some(id => row.subrequirement_id === id + '/BEHAVIOR')) continue;
  row.cron_input_boundary_4020 = evidence; replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
const indexPath = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(indexPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!target.includes(row.parent_id)) continue;
  row.cron_input_boundary_4020 = { report: 'reviews/cron-update-input-4020.md', status: defect.status, defect_id: defect.id,
    remaining: evidence.remaining, whole_clause_pass: false }; replace(indexPath, before, JSON.stringify(row));
}
append(join(base, 'changes.jsonl'), [{ id: 'W5-4020-CRON-INPUT-BOUNDARY', production: [], new_runs: runs.map(r => r.run_id),
  new_defect: defect.id, original_global_findings: 67, original_global_parents: 1096, w5_runs: 668,
  selected_w5_green_names: 351, bounded_w6_repaired_groups: 63, provider_sends: 10, queue_rows: 181, whole_clause_pass: false }]);
const update = 'Checkpoint4020:new W5-CR-16 native update command aliases caller across store wait,committing original schedule+late message/revision1,cold equals return,one updater/zero effect.4010-c target red0/1,strict0/1354;initial time-format fixture failure and b typing diagnostic retained. No production repair;local coordinator/W4 request only.668 runs/531 clauses/181 queue,351 W5 names/63 W6 groups/provider10;76 detailed/101 remain,goal ACTIVE.';
for (const n of ['status.md', 'handoff.md']) { const file = join(base, n), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ w5_runs: 668, defect: defect.id, status: defect.status, production_edits: [], goal: 'ACTIVE' }));
