import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-history-order-3340-a';
const read = p => readFileSync(p, 'utf8'), disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate)), log = read(run.artifact);
assert.equal(run.exit_code, 1); assert.deepEqual(run.counts, { tests: 1, pass: 0, fail: 1, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.ok(log.includes(run.failing[0]));
for (const f of candidate.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
const observation = JSON.parse(log.split('\n').find(l => l.startsWith('# {"appendOrderProjectOne":')).slice(2));
assert.deepEqual(observation.fullSorted, ['newer-started-finished-first', 'middle-started', 'older-started-finished-last']);
assert.deepEqual(observation.bounded, ['middle-started']); assert.equal(observation.effects, 0);
const report = 'reviews/cron-history-order-3350.md';
const entry = { id: 'W5-3350-CRON-HISTORY-ORDER', defect_id: 'W5-CR-15', status: 'OPEN_AUTHOR_COUNTEREXAMPLE', report,
  test: candidate.tests[0], assertion: run.failing[0].replace(/^not ok \d+ - /, ''), run_id: run.run_id,
  receipt: join(root, 'receipt.json'), candidate: run.candidate, artifact: run.artifact, observation,
  focused_type_diagnostics: 0, focused_type_sources: 1355, captured_files: candidate.files.length, current_drift: [],
  source: ['src/cron/runtime/CronManager.ts:147', 'src/cron/storage/CronTaskStore.ts:87'],
  clauses: ['cron/CALL/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-06/BEHAVIOR'],
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
assert.ok(!read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse).some(r => r.run_id === run.run_id));
run.review_report = report; run.independent_disposition = entry.status; run.receipt = entry.receipt;
replace(entry.receipt, read(entry.receipt).trimEnd(), JSON.stringify(run, null, 2)); append(join(base, 'runs.jsonl'), run);
add(join(base, 'reviews/cron-history-order-3350.jsonl'), JSON.stringify(entry));
add(join(base, report), `# W5 Cron Bounded History Order Counterexample3350

OPEN_AUTHOR_COUNTEREXAMPLE W5-CR-15.3340 native manager/store test0/1 exit1,fail1,cancel/skip0,drift0;focused workspace strict noEmit0/1355. No production edit,new green or provider send. Original0715 positive-limit sorted fixture remains accepted within its stated scope;this executes its explicitly retained out-of-order per-project history gap.

Two already-loaded projects contain three native complete run records. Project one appends a00:30-started run,then a00:10-started run representing an earlier operation finishing later. Project two contains00:20. Same manager query limit3 returns startedAt-descending[00:30,00:20,00:10];limit1 returns00:20,omitting the first item of that same ordering. Native original history bytes/mtimes remain unchanged,effect counter0. No scheduler start,model,channel or concurrent writer is involved;all managers stop in finally. Seeded records exercise a possible completion append order rather than reproduce actual overlapping turns.

CronManager.listTasks forwards the requested limit to every loaded runtime before sorting merged results by startedAt. CronRuntime forwards it to store.listRuns,whose slice-last/reverse uses append order. Thus a smaller bound changes which source records reach the declared manager sort. This is a manager aggregation consistency counterexample,not a requirement that scoped native store history adopt a new order. No cursor/watermark/all-project completeness contract is inferred.

Coordinator should assign the W5 Cron owner to reconcile one public manager history ordering/limit contract and retain original counterexample. Repair is outside this evidence-only continuation. Avoid a parallel query authority or new storage schema;review exact owner delivery when dispatched. Full process-wide discovery,entity query cursor/completeness,retention,distributed writer semantics and Windows remain separate. Windows USER_EXCLUDED_NOT_TESTED. Goal ACTIVE.

Selected W5 greens325/W6 bounded groups60 unchanged. In addition to historical41 first-red assertions31 findings,this continuation has three boundary counterexamples(two standalone plus this history case)and two new findings(AO22/CR15);standalone event supplements existing AO10. All original67/1096,2830 and prior first reds retained.
`);
const defect = { id: entry.defect_id, canonical_id: entry.defect_id, status: entry.status,
  summary: 'CronManager applies per-project append-order limits before global startedAt ordering,so limit1 can omit the newest result returned by limit3.',
  owner: 'W5 Cron owner via coordinator;production repair not authorized in evidence-only continuation',
  source: entry.source, first_red: run.run_id, artifact: run.artifact, report, test: entry.test, assertions: [entry.assertion],
  production_repair: false, whole_clause_pass: false };
assert.ok(!read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse).some(r => r.id === defect.id)); append(join(base, 'defects.jsonl'), defect);
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.cron_history_order_3350 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); links++; }
assert.equal(links, 3);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPATCH_REQUESTED',
  report, finding: defect.id, receipt: entry.receipt, candidate: entry.candidate,
  request: 'Coordinator dispatch exact Cron owner to reconcile global history ordering and pre-limit truncation;preserve original0715 acceptance and3340 red. No production repair by this continuation.', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report, new_findings: 1, new_green_names: 0,
  original_historical_first_red_assertions: 41, original_historical_findings: 31, continuation_boundary_counterexamples: 3,
  continuation_new_findings: 2, selected_w5_green_names: 325, bounded_w6_groups: 60, whole_clause_pass: false });
const update = 'Checkpoint3350:3340 native Cron loaded-project history ordering0/1/types0/1355. limit3 newest00:30 versus limit1 middle00:20 due per-project append-order truncation before global startedAt sort;history bytes/mtime/effects unchanged. W5-CR-15 unique owner dispatch requested,0715 bounded acceptance retained. Continuation adds3 boundary reds/2 findings outside historical41/31;325 W5/60 W6/provider10 unchanged.3300 W4 pending;AO22/AO10 standalone owner requests and remaining local contract gaps open;goal ACTIVE.';
for (const n of ['status.md', 'handoff.md']) { const f = join(base, n), heading = read(f).split('\n')[0]; replace(f, heading, heading + '\n\n' + update); }
add(join(root, 'typecheck-3350.json'), JSON.stringify({ diagnostics: 0, sources: 1355, root: entry.test, profile: 'Workspace strict/noEmit sole root;frozen behavior separate' }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
console.log(JSON.stringify({ run: run.run_id, links, finding: defect.id }));
