import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 712); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 211);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-abort-input-4600-a';
const run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 1); assert.equal(run.counts.fail, 2); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const line of run.failing) assert.ok(read(run.artifact).split('\n').includes(line));
assert.ok(read(run.artifact).includes('"aborts":[{"sessionKey":"unregistered-session","runId":"parent.execute","reason":"late reason"}]'));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-abort-input-4610.md', structured = 'reviews/ao-abort-input-4610.json';
const evidence = { id: 'W5-4610-AO-ABORT-INPUT', defect_id: 'W5-AO-24', status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types }, source: 'src/always-on/runtime/AlwaysOnRuntime.ts',
  test: 'tests/nonfrontend-conformance/W5-ao-abort-input-4600.spec.ts',
  authority: 'docs/architecture/module-entity-contract.zh.md default input-readonly,explicit input-immutability evidence and cancellation receiver ownership. Admission validates a session/run pair;deferred dispatch/receipt must keep that same pair.',
  proven: 'Two actual native reruns seed original plan/cycle and register real execution context parent.execute. abortRun synchronously validates that exact context. Dispatch variant immediately replaces caller sessionKey/reason;original Gateway facade receives unregistered-session with old parent.execute and late reason,returns aborted:true for unregistered session. Receipt variant waits original Gateway abort admission then replaces caller session;request remains original,but public success receipt names unregistered-session with old parent. Each has one abort,execute/report requests only,completed_no_report plan,two closes/empty context registry;runtime stop completes before final failing identity assertions.',
  remaining: 'Direct native runtime command and controlled Gateway turn/abort facade. No real cancellation of foreign run observed,authorization bypass or remote JSON mutation claimed. Manager/InProcess forwarding source alone is not public Gateway proof. Existing1150/1330 held abort drain and structured refusal remain distinct. Independent review pending;no production repair authorized.',
  minimum_repair_plan: 'If separately authorized,capture owned abort command before context validation and use original session/reason/run identity for deferred dispatch and both receipt paths. Preserve pendingAbortRequests drain,phase runId mapping and existing structured abort_failed/no retry semantics.',
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
assert.ok(!rows(join(base, 'defects.jsonl')).some(r => r.id === evidence.defect_id));
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Abort Input4610\n\n' + evidence.proven + '\n\n' + evidence.authority + '\n\n' + evidence.remaining + '\n\n' + evidence.minimum_repair_plan + '\n\n4600-a0/2 strict noEmit0/1369;both reds are final request/receipt attribution assertions,not setup or existing shutdown failure.713 unique W5 runs/384 selected names/70 W6 groups/212 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: report, classification: evidence.status }]);
append(join(base, 'defects.jsonl'), [{ id: evidence.defect_id, canonical_id: evidence.defect_id, status: evidence.status, owner: 'W5 AO;coordinator delegation/W4 independent review pending',
  summary: 'abortRun validates original session then deferred dispatch/receipt rereads caller input,allowing session/run mismatch.', source: [evidence.source], test: evidence.test,
  first_red: run.run_id, artifact: run.artifact, report, authority: evidence.authority, minimum_repair_plan: evidence.minimum_repair_plan,
  production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false }]);
const targets = ['always-on/CALL', 'always-on/LIFE', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!targets.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.ao_abort_input_4610 = { report, structured, defect_id: evidence.defect_id, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W4;AO owner', status: evidence.status, defect_id: evidence.defect_id, report,
  request: evidence.proven + ' ' + evidence.minimum_repair_plan, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], new_red: evidence.defect_id, w5_runs: 713,
  selected_w5_green_names: 384, bounded_w6_repaired_groups: 70, queue_rows: 212, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4610:4600 native AO abort0/2 strict0/1369. Validated original execution identity can be changed before dispatch or while abort awaits,causing request/receipt mismatch. AO24 open,no repair;native reruns fully drained.713 runs/384 names/70 W6 groups/212 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 713, defect: evidence.defect_id, queue: 212, goal: 'ACTIVE' }));
