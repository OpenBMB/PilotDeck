import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4350-desktop-file-807-a';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 693); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 197);
const run = JSON.parse(read(join(root, 'receipt.json'))); assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 17);
assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []);
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const p of run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const report = 'reviews/desktop-refusal-4360.md', structured = 'reviews/desktop-refusal-4360.json';
const evidence = { id: 'W5-4360-DESKTOP807', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', defect_id: 'W5-W6-DESKTOP-01',
  run: { ...run, receipt: join(root, 'receipt.json') },
  proven: 'Unchanged original4080 now passes with exact original Error,zero DOM commands/zero detach and no remaining document listeners. Nine existing navigation/ownership scenes and seven original picker assertions also pass17/17. Seven frozen/current files equal;13 original records bytes/mtime preserved. Outer document-release finally now covers synchronous debugger admission;inner cleanup retains borrowed attachment ownership.',
  remaining: 'Controlled EventEmitter/Electron-shaped objects only. No native Electron/CDP/dialog,actual Windows or general desktop acceptance. Windows USER_EXCLUDED_NOT_TESTED. SDK806/HTTP/QQ independent surfaces not reviewed here.',
  production_edits: [], whole_clause_pass: false, original_red_retained: true, independent_repaired_groups_after: 66 };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Desktop807 Independent Review4360\n\n' + evidence.proven + '\n\n' + evidence.remaining + '\n\nW5-W6-DESKTOP-01 independently bounded accepted;original4080 first-red remains unchanged. W6 repaired groups65 to66,one new W5 run693 to694;selected W5 names374 unchanged because this is an independent repair review.177 parents detailed,none newly accepted;531 clauses/198 queue/provider10/original67 and1096 unchanged. Goal ACTIVE,no local exhaustion.\n');
const defectsPath = join(base, 'defects.jsonl'), before = read(defectsPath).trimEnd().split('\n').find(l => JSON.parse(l).id === evidence.defect_id); assert.ok(before);
const defect = JSON.parse(before); assert.equal(defect.status, 'OPEN_INDEPENDENT_COUNTEREXAMPLE');
defect.status = evidence.status; defect.repair_review_4360 = { report, structured, run_id: run.run_id, proven: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
replace(defectsPath, before, JSON.stringify(defect));
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), review_report: report, independent_disposition: evidence.status }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W6 Desktop', status: evidence.status, report,
  request: 'Exact807 independently17/17 including unchanged W54080;bounded synchronous debugger rollback accepted,preserve native Electron/Windows limits and original reds.', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, new_runs: [run.run_id], production: [], w5_runs: 694, detailed_parents: 177,
  selected_w5_green_names: 374, bounded_w6_repaired_groups: 66, queue_rows: 198, whole_clause_pass: false }]);
const update = 'Checkpoint4360:W6 Desktop807 independently17/17 including unchanged4080;exact Error/zero DOM/zero detach/no leaked listeners. Seven frozen/current files equal,13 original records bytes/mtime intact. DESKTOP01 bounded accepted;W6 groups65 to66.694 runs/374 W5 names/198 queue/177 detailed,goal ACTIVE;no native Electron/Windows acceptance.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 694, w6_groups: 66, queue: 198, defect: defect.status, goal: 'ACTIVE' }));
