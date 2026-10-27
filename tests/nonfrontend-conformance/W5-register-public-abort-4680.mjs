import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 716); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 214);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-public-abort-4670-a';
const run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 1); assert.equal(run.counts.fail, 1); assert.equal(run.counts.cancelled, 0);
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const log = read(run.artifact);
assert.ok(log.includes('"aborts":[{"sessionKey":"unregistered-session","runId":"parent.execute","reason":"late reason"}]'));
assert.ok(log.includes('"managerStopped":true,"gatewayDisposed":true,"coldStatus":"completed_no_report"'));
assert.ok(log.includes('Public Gateway admission must keep the validated session/run command identity'));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-public-abort-4680.md', structured = 'reviews/ao-public-abort-4680.json';
const evidence = { id: 'W5-4680-AO-PUBLIC-ABORT', defect_id: 'W5-AO-24', status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  proven: 'Actual InProcessGateway.alwaysOnRerunPlan/alwaysOnAbort -> native AlwaysOnManager -> native runtime with native cycle/plan/state stores. After original execution admission, immediate caller session/reason mutation reaches abort facade as unregistered-session with original parent.execute; public success receipt names unregistered-session and parent. Manager stop refuses a later public abort with not_ready and waits held abort/execution; one abort, execute/report only, two original closes, cold completed_no_report, disposeAsync completed before final identity red.',
  reused: '4600 direct runtime dispatch and receipt variants,1150/1330 abort drain/refusal controls. New run adds public Gateway plus actual Manager composition,not a second canonical defect.',
  remaining: 'Controlled turn/abort facade; no real foreign-run cancellation,remote JSON mutation or authorization bypass demonstrated. No full Gateway disposal/automation-ownership acceptance. AO24 stays author-open;independent review and separately authorized repair remain outstanding. CR17/18 candidate4630-b remains pending W4 exact review.',
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Public Abort4680\n\n' + evidence.proven + '\n\n' + evidence.reused + '\n\n' + evidence.remaining + '\n\n4670-a0/1 strict0/1370 drift[];final red occurs after full fixture drain.717 unique W5 runs/386 selected green names/72 bounded W6 groups/215 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), [{ ...evidence.run, review_report: report, classification: evidence.status }]);
const defectFile = join(base, 'defects.jsonl'), before = read(defectFile).trimEnd().split('\n').find(l => JSON.parse(l).id === evidence.defect_id);
assert.ok(before); const defect = JSON.parse(before); assert.equal(defect.repair_authorized, false);
defect.public_gateway_4680 = { report, structured, run: run.run_id, proven: evidence.proven, remaining: evidence.remaining }; replace(defectFile, before, JSON.stringify(defect));
const targets = ['always-on/CALL', 'always-on/LIFE', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const line of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(line), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!targets.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.ao_public_abort_4680 = { report, structured, defect_id: evidence.defect_id, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), line, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W4;AO owner', status: evidence.status,
  defect_id: evidence.defect_id, report, request: evidence.proven + ' ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], supplements_existing_defect: evidence.defect_id,
  w5_runs: 717, selected_w5_green_names: 386, bounded_w6_repaired_groups: 72, queue_rows: 215, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading,
  heading + '\n\nCheckpoint4680:4670 public InProcessGateway/native Manager/native persistence AO24 identity0/1 strict0/1370;held stop/refusal/cold state/dispose controls complete before final red. Existing AO24 supplemented,no repair or duplicate defect.717 runs/386 names/72 W6 groups/215 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 717, defect: evidence.defect_id, queue: 215, goal: 'ACTIVE' }));
