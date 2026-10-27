import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 704); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 203);
const path = 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/cr16-tools-review-2316.json';
const receipt = JSON.parse(read(join(cwd, path))); assert.equal(receipt.status, 'INDEPENDENTLY_VERIFIED_BOUNDED');
assert.equal(receipt.whole_clause_acceptance, false); assert.deepEqual(receipt.blocking_findings, []);
const checked = receipt.runs.map((r, i) => {
  assert.equal(r.exit_code, 0); assert.equal(r.signal, null); assert.equal(r.counts.pass, [1, 6, 1, 3, 2][i]);
  for (const line of r.passing) assert.ok(read(r.log).split('\n').includes(line));
  for (const [key, value] of Object.entries(r.counts)) assert.ok(read(r.log).split('\n').includes('# ' + key + ' ' + value));
  const manifest = JSON.parse(read(join(r.author_root, 'candidate.json')));
  for (const file of manifest.files) assert.ok(readFileSync(join(r.author_root, file)).equals(readFileSync(join(r.snapshot, file))), r.id + ':' + file);
  for (const p of r.preservation) { assert.ok(readFileSync(p.source).equals(readFileSync(p.copy))); assert.equal(statSync(p.source).mtimeMs, p.mtime_ms); }
  const currentDrift = manifest.files.filter(f => !readFileSync(join(cwd, f)).equals(readFileSync(join(r.snapshot, f))));
  return { id: r.id, author_run: r.author_run, counts: r.counts, log: r.log, original_input_files_verified: manifest.files.length,
    preservation_records_verified: r.preservation.length, captured_drift: r.captured_drift, reviewer_observed_drift: r.final_current_drift,
    current_drift_at_consumption: currentDrift, whole_dependency_closure_accepted: false };
});
const native = 'src/cron/runtime/CronRuntime.ts';
assert.ok(readFileSync(join(cwd, native)).equals(readFileSync(join(receipt.runs[0].snapshot, native))));
const report = 'reviews/w4-r52-consumption-4450.md', structured = 'reviews/w4-r52-consumption-4450.json';
const evidence = { id: 'W5-4450-W4-R52-CONSUMPTION', status: 'INDEPENDENT_EXACT_BOUNDED_RECEIPTS_CONSUMED', reviewer_receipt: path, checked,
  coverage: 'W4 R52 five distinct original frozen runs1/1,6/6,1/1,3/3,2/2 verified by exact raw TAP,captured input equality and32 original preservation records. CR16 exact update admission repair independently verified with current native CronRuntime equal. PlanTodo invalid-turn/queued-successor/closed-writer and AO report/workspace pre-write/prepare refusal,retry,registry-retirement assertions independently bounded.',
  remaining: 'No combined suite or current full shared closure acceptance;current drift listed individually. AO4370 partial destination write supplement remains new W5 author evidence,not covered by old4150 pre-write receipt. CR16 does not close other controls,distributed CAS/writer topology. AO23/TASK01 pending W4 exact review;PL04 open. No physical resource or parent/global acceptance.',
  production_edits: [], new_behavior_runs: [], whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 W4 R52 Receipt Consumption4450\n\n' + evidence.coverage + '\n\n' + evidence.remaining + '\n\nHistorical pending states for exact4062/4110/4180 captures superseded only within named assertions;older reports/logs/first-reds retained. No behavior rerun,provider send or new green count.704 unique W5 runs/379 selected W5 names/69 W6 groups/204 queue/531 clauses/177 detailed parents. Original67/1096 and external independent gaps unchanged;goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
const defectPath = join(base, 'defects.jsonl'), before = read(defectPath).trimEnd().split('\n').find(l => JSON.parse(l).id === 'W5-CR-16'); assert.ok(before);
const defect = JSON.parse(before); assert.equal(defect.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
defect.status = 'INDEPENDENTLY_VERIFIED_BOUNDED'; defect.independent_review_4450 = { report, structured, receipt: path, scope: receipt.dispositions.CR16, whole_clause_pass: false };
replace(defectPath, before, JSON.stringify(defect));
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const r = JSON.parse(before), id = r.parent_id ?? r.subrequirement_id?.replace(/\/[^/]+$/, '');
  const relevant = id?.startsWith('cron/') || (id?.startsWith('plan-todo/') && ['PERSIST', 'CALL', 'LIFE', 'UNI-03', 'UNI-07'].some(s => id.endsWith('/' + s)))
    || ['always-on/CALL', 'always-on/LIFE', 'always-on/PERSIST', 'always-on/CONF', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'].includes(id);
  if (!relevant || (r.subrequirement_id && !r.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  r.w4_r52_review_4450 = { report, structured, receipt: path, coverage: evidence.coverage, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(r));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W4', status: evidence.status, report,
  request: 'R52 exact4060/4061/4100/4150/4160 consumed read-only;CR16 independently bounded verified. No behavior rerun;4370 partial-write andAO23/TASK01/PL04 separate.', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [], w5_runs: 704, selected_w5_green_names: 379,
  bounded_w6_repaired_groups: 69, queue_rows: 204, detailed_parents: 177, whole_clause_pass: false }]);
const update = 'Checkpoint4450:W4 R52 five separate1/1,6/6,1/1,3/3,2/2 receipts consumed by exact TAP/all frozen input equality/32 original bytes-mtime records. CR16 independently bounded verified,current CronRuntime equal. PlanTodo/AO pre-write/prepare scope only;4370 partial-write andAO23/TASK01/PL04 remain separate.704 runs/379 names/69 W6 groups/204 queue,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 704, queue: 204, cr16: defect.status, compared_frozen_inputs: checked.reduce((n, r) => n + r.original_input_files_verified, 0), goal: 'ACTIVE' }));
