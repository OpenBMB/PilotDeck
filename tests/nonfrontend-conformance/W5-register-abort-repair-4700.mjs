import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifactRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 717); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 215);
const root = join(artifactRoot, 'r3300-ao-abort-repair-4690-a'), run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 0); assert.equal(run.counts.tests, 2); assert.equal(run.counts.pass, 2); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-abort-repair-4700.md', structured = 'reviews/ao-abort-repair-4700.json';
const production = ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/AlwaysOnManager.ts'];
const evidence = { id: 'W5-4700-AO24-AUTHORIZED-REPAIR', defect_id: 'W5-AO-24', status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  authorization: 'Coordinator00:46 explicitly authorized only AlwaysOnRuntime.ts and AlwaysOnManager.ts. Capture session/run/reason before validation/await and preserve pendingAbort drain,abort_failed/no retry. Keep 4610/4680 reds and do not change Gateway or other batch sources.', production_edits: production,
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  proven: 'Runtime and Manager now capture the admitted abort command scalars before validation and pass the owned command through deferred abort dispatch and receipt. 4690 dispatch and receipt mutation boundaries both pass 2/2 strict0/1370; stop refusal, held abort/execution drain, two closes, cold completed_no_report and Gateway dispose remain asserted. Existing 4610 and 4680 counterexamples are retained as preserved author reds.',
  remaining: 'Author repair only; W4 must inspect exact two-file delta and frozen 4690 candidate. No generic input refactor, Gateway source change, wire/cross-process or real provider/channel claim. Existing CR17/CR18 candidate4630-b remains separately pending W4.', whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO24 Authorized Repair4700\n\n' + evidence.proven + '\n\n' + evidence.authorization + '\n\n' + evidence.remaining + '\n\n4690-a 2/2 strict0/1370 drift[];production delta limited to two authorized Always-On files. 4610/4680 original reds remain preserved.718 unique W5 runs/388 selected names/72 W6 groups/216 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), { ...evidence.run, review_report: report, classification: evidence.status });
const defectFile = join(base, 'defects.jsonl'), before = read(defectFile).trimEnd().split('\n').find(l => JSON.parse(l).id === evidence.defect_id), defect = JSON.parse(before); assert.equal(defect.status, 'OPEN_AUTHOR_COUNTEREXAMPLE');
defect.status = evidence.status; defect.repair_authorized = true; defect.production_repair = true; defect.authorized_repair_4700 = { report, structured, production, run: run.run_id, proven: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false }; replace(defectFile, before, JSON.stringify(defect));
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const line of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(line), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!['always-on/CALL', 'always-on/LIFE', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'].includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.ao_abort_repair_4700 = { report, structured, defect_id: evidence.defect_id, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false }; replace(join(base, file), line, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), { request_id: evidence.id, owner: 'Coordinator dispatch W4', status: evidence.status, defect_id: evidence.defect_id, report, request: evidence.proven + ' ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false });
append(join(base, 'changes.jsonl'), { id: evidence.id, production, new_runs: [run.run_id], repairs: [evidence.defect_id], w5_runs: 718, selected_w5_green_names: 388, bounded_w6_repaired_groups: 72, queue_rows: 216, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4700:AO24 authorized two-file command capture repaired.4690 dispatch/receipt2/2 strict0/1370;4610/4680 reds retained;stop/refusal/drain/cold/dispose controls green. Frozen for Coordinator->W4 exact review.718 runs/388 names/72 W6 groups/216 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 718, names: 388, queue: 216, status: evidence.status, goal: 'ACTIVE' }));
