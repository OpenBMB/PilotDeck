import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-create-input-20261024';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json'))), manifest = JSON.parse(read(receipt.candidate));
assert.equal(receipt.exit_code, 1); assert.deepEqual(receipt.counts, { tests: 3, pass: 0, fail: 3, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []);
assert.ok(manifest.files.every(file => readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file)))));
const id = 'W5-CR-21';
assert.equal(read(join(base, 'defects.jsonl')).split('\n').filter(Boolean).some(line => JSON.parse(line).id === id), false);
const finding = { id, canonical_id: id, priority: 1, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  owner: 'W5 original Cron command owner; coordinator disposition and W4 independent review pending',
  summary: 'Cron create retains caller input until deferred execution or project registration; direct runtime and Manager persist later scalars/schedule, and actual create tool retains nested schedule reference.',
  source: ['src/cron/runtime/CronRuntime.ts:287', 'src/cron/runtime/CronRuntime.ts:538', 'src/cron/runtime/CronManager.ts:141', 'src/cron/tool/CronCreateTool.ts:33'],
  test: 'tests/nonfrontend-conformance/W5-cron-create-input-20261024.spec.ts', first_red: receipt.run_id,
  receipt: join(root, 'receipt.json'), report: 'reviews/cron-create-input-20261024.md',
  authority: 'module-entity-contract.zh.md:193 default readonly input;547 per-Port immutable-input evidence',
  proven: 'Three real native storage cases0/3. Immediate direct create mutation is consumed by deferred createTaskAt, producing later record project metadata in original runtime storage. Manager captures original project before native recordProjectKey barrier but reads later message/session/schedule afterward. Actual manager create tool copies scalar fields before await yet shares nested schedule, persisting later runAt. Each stores exactly one task in original storage,zero foreign records/turn effects,and completes stop/override removal/one close before target assertion.',
  remaining: 'No Gateway or SDK wire same-object mutation,foreign project write,authorization bypass,real scheduled execution or cross-process input mutation. Existing CR16 update and CR17 run-now fixes are not disproved or broadened.',
  focused_types: { diagnostics: 0, sources: 1358, noEmit: true, scope: 'Sole new test root' },
  production_repair: false, repair_authorized: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, text) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-create-input-20261024.md'), `# Cron Create Input Ownership

OPEN_AUTHOR_COUNTEREXAMPLE W5-CR-21. Three targeted native cases0/3 exit1,fail3/cancel0/skip0. Private604-file current source closure equals checkout after run;focused strict sole-root0 diagnostics/1358 sources. No production repair. Receipt ${root}/receipt.json;all teardown completes before the intended final input-preservation assertion.

Reused evidence first:CR16 covers update snapshot,CR17 run-now snapshot,and4230 six-tool integration covers original nonmutating create fields.1050 holds original create persistence for stop ownership;none mutates create input before deferred admission or during native Manager project registration. No old assertion rerun.

Direct runtime:createTask queues createTaskAt(input) through trackControl's microtask. Immediately after call,caller changes projectKey,message,sessionKey,and original nested once.runAt. Native provider was already selected for original runtime project. One native task is stored under original project path but its record contains later projectKey,message,originSession and runAt. Foreign native project query remains empty;this is record attribution mismatch,not a demonstrated foreign filesystem write.

Manager:actual native provider.recordProjectKey is held before delegation,then released to original native implementation. Manager has already captured and acquired original project. Caller mutates same scalars/nested schedule while registration is pending. Native registration remains original and task.projectKey is overridden back to original,but persisted message,originSession and runAt use later caller values. Exactly one task,one original provider acquisition,one original registration,and no foreign task.

Actual manager cron_create tool:synchronous spread retains original message,originSession and context.cwd project,but schedule is shallowly shared. Same held original registration and caller mutation persist later nested runAt while scalar controls remain original. This is a real tool execute with supported once schedule and native Manager/provider/stores;no model/tool dispatcher or wire mutation is inferred.

All cases produce revision0/status scheduled,zero submit/abort,and original session override before stop. Stop closes original created session once and clears override;native task remains as the independently read assertion subject. No scheduler start or actual duplicate execution. Different modes preserve distinct boundaries rather than combining them into one generic foreign-project claim.

Source:CronRuntime287-288 passes original reference to deferred createTaskAt;trackControl538 uses Promise.resolve().then(action). Manager141-144 captures project synchronously but spreads input only after ensureRuntime. CronCreateTool33-38 copies input shallowly and overrides context fields. normalizeSchedule742-743 copies runAt only when deferred create executes. Contract193/547 requires readonly/admitted-input evidence. Coordinator assign original Cron owner and W4 exact review;production repair unauthorized. CR20 telemetry and CR19 capacity are separate defects;existing update/run-now/deletion repairs retain their own evidence.

Windows USER_EXCLUDED_NOT_TESTED;borrowed dependencies not independently frozen;no Gateway/SDK serialization,authorization bypass,cross-process input mutation,real provider effect or whole-clause acceptance. Goal ACTIVE,no W6 or cross-chat writes.
`);
add(join(base, 'reviews/cron-create-input-20261024.json'), JSON.stringify({ ...finding, counts: receipt.counts, source_files: manifest.files.length }, null, 2));
append(join(base, 'runs.jsonl'), [{ ...receipt, receipt: join(root, 'receipt.json'),
  classification: 'AUTHOR_EXECUTED_PRODUCT_COUNTEREXAMPLES', finding: id, review_report: finding.report }]);
append(join(base, 'defects.jsonl'), [finding]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: receipt.run_id, finding: id,
  status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPOSITION_REQUIRED', report: finding.report, receipt: finding.receipt,
  request: 'Assign original Cron create owner for direct/Manager scalar and tool nested-input snapshots. Preserve exact three reds and attribution limits;no production repair or wire claim.', cross_chat_message_sent: false, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/CONF/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.create_input_20261024 = { finding: id, report: finding.report, receipt: finding.receipt,
      counts: '0/3 exit1', original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 create-input checkpoint:new W5-CR-21 native runtime/Manager/actual tool create0/3 strict0/1358. Direct deferred call reads later project/message/origin/schedule into original storage;Manager preserves original project but reads later scalars/schedule;tool preserves scalars but shares nested schedule. Zero foreign writes/turn effects;original stop/override/close complete before target reds. CR20/CR19 separate and retained. No production/W6/cross-chat writes;813 runs/321 queue/63 defects/531 clauses;whole_clause_pass=false;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ finding: id, counts: receipt.counts, files: manifest.files.length }));
