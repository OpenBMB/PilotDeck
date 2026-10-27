import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows(join(base, 'runs.jsonl')).length, 670);
const runs = ['cron-input-repair-4060-a', 'cron-input-controls-4061-a', 'cron-input-controls-4061-b'].map((id, i) => {
  const root = join(artifacts, 'r3300-' + id), r = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
  assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, i === 0 ? 1 : 6); assert.equal(types.diagnostics, i === 1 ? 4 : 0); assert.deepEqual(r.drift, []);
  const manifest = JSON.parse(read(r.candidate));
  for (const file of manifest.files.filter(f => i !== 1 || f.startsWith('src/'))) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  return { ...r, receipt: join(root, 'receipt.json'), focused_types: types, review_report: 'reviews/cron-input-repair-4062.md' };
});
const preservedRoot = join(artifacts, 'preserved-cron-input-4062'); assert.ok(!existsSync(preservedRoot)); mkdirSync(preservedRoot);
const preserved = [];
for (const suffix of ['red', 'b', 'c']) {
  const root = join(artifacts, 'r3300-cron-update-input-4010-' + suffix);
  for (const name of ['receipt.json', 'test.log', 'candidate.json', 'src/cron/runtime/CronRuntime.ts', ...(suffix === 'red' ? [] : ['focused-types-3810.json'])]) {
    const original = join(root, name), copy = join(preservedRoot, 'original-' + preserved.length);
    copyFileSync(original, copy); preserved.push({ original, copy, mtime_ms: statSync(original).mtimeMs });
  }
}
const oldSource = read(join(artifacts, 'r3300-cron-update-input-4010-c/src/cron/runtime/CronRuntime.ts'));
const before = '    return this.trackControl(() => this.updateTaskInternal(input));';
const after = `    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = structuredClone(input);
      return this.trackControl(() => this.updateTaskInternal(command));
    } catch (error) {
      return Promise.reject(error);
    }`;
assert.ok(oldSource.includes(before)); assert.equal(read(join(cwd, 'src/cron/runtime/CronRuntime.ts')), oldSource.replace(before, after));
const diff = spawnSync('git', ['diff', '--no-index', '--', preserved.find(p => p.original.endsWith('4010-c/src/cron/runtime/CronRuntime.ts')).copy,
  join(cwd, 'src/cron/runtime/CronRuntime.ts')], { encoding: 'utf8' });
assert.equal(diff.status, 1); assert.ok(diff.stdout.includes('const command = structuredClone(input);'));
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const evidence = { id: 'W5-4062-CR16-AUTHORIZED-REPAIR', defect_id: 'W5-CR-16', status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  authorization: 'User delegation from coordinator22:46: CronRuntime.ts only;capture one owned update command at original admission;retain validation/CAS/errors/one commit/no effect;preserve4010 attempts;exact candidate to W4 locally,no cross-chat send.',
  production: ['src/cron/runtime/CronRuntime.ts'], original_source: join(artifacts, 'r3300-cron-update-input-4010-c/src/cron/runtime/CronRuntime.ts'),
  candidate: runs[0].candidate, controls_candidate: runs[2].candidate, runs, preserved,
  proven: 'Public updateTask synchronously snapshots input once before deferred validation;validation and native updater consume the same detached command. Original unchanged4010-c test now1/1. Three new controls plus three original editing cases6/6 prove immediate scalar/nested schedule mutation isolation,held stale CAS cannot be changed to valid revision,exact getter/clone rejection identity,no store/effect on snapshot errors,and stopped command refusal before input getter. Native original schedule variants,stale/running/project validation retained. One success updater/revision and cold equality;zero dispatch/abort.',
  remaining: 'Author repair requires W4 nonauthor exact candidate review. No whole Cron acceptance,other control snapshots,manager/tool/wire mutation,external writer topology or provider effects. structuredClone rejects uncloneable extensions by native DataCloneError;original getter Error and clone exception identity retained. No storage error replay/retry added.',
  source_delta: 'Exact old4010-c CronRuntime bytes plus only updateTask admission replacement;all other pre-existing/concurrent file changes preserved.',
  whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, old, next) { assert.ok(read(file).includes(old)); patch += '*** Update File: ' + file + '\n@@\n' + old.split('\n').map(l => '-' + l).join('\n') + '\n' + next.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-input-repair-4062.json'), JSON.stringify(evidence, null, 2));
add(join(base, 'reviews/cron-input-repair-4062.diff'), diff.stdout);
add(join(base, 'reviews/cron-input-repair-4062.md'), `# W5 Cron CR16 Repair4062

AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW. Coordinator22:46 user delegation explicitly authorized only CronRuntime.ts for CR16. The delta against original4010-c frozen source is exactly updateTask admission:stop refusal precedes input read;structuredClone captures one detached command;the existing tracked deferred operation runs validation and native updater against it. Getter/clone failures return rejected Promise carrying the original thrown object. No retry or commit path change.

${evidence.proven}

4060-a1/1 strict0/1354 uses unchanged original4010-c test.4061-b6/6 strict0/1360 includes three new cases and three exact original cron-editing cases selected by name.4061-a6/6 retained with four new-fixture type diagnostics;typed port listTasks and clone-spy argument annotations corrected in b. No unrelated full-suite rerun.

Original4010-red fixture failure,4010-b typing diagnostic and4010-c product red remain immutable. Fourteen original source/receipt/log/type records copied and bytes/mtimes checked. Exact sparse candidates and local diff are in structured JSON;W4 request is local only,no cross-chat send.

${evidence.remaining}

670 to673 unique runs;354 to357 selected W5 names (original4010 name already counted as historical red,three4061 names new);531 clauses/182 queue. W6 groups63/provider10 and original67/1096 unchanged;goal ACTIVE.
`);
append(join(base, 'runs.jsonl'), runs);
for (const beforeRow of read(join(base, 'defects.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(beforeRow); if (row.id !== 'W5-CR-16') continue;
  row.status = evidence.status; row.authorized_repair_4062 = evidence; replace(join(base, 'defects.jsonl'), beforeRow, JSON.stringify(row));
}
const target = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/UNI-03', 'cron/UNI-07', 'cron/UNI-08'];
for (const beforeRow of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(beforeRow); if (!target.some(id => row.subrequirement_id === id + '/BEHAVIOR')) continue; row.cron_input_repair_4062 = evidence; replace(join(base, 'clauses.jsonl'), beforeRow, JSON.stringify(row)); }
const index = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const beforeRow of read(index).trimEnd().split('\n')) { const row = JSON.parse(beforeRow); if (!target.includes(row.parent_id)) continue; row.cron_input_repair_4062 = { report: 'reviews/cron-input-repair-4062.md', status: evidence.status, remaining: evidence.remaining, whole_clause_pass: false }; replace(index, beforeRow, JSON.stringify(row)); }
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'W4 independent reviewer', status: evidence.status,
  report: 'reviews/cron-input-repair-4062.md', candidate: evidence.candidate, controls_candidate: evidence.controls_candidate,
  request: 'Review exact authorized CR16 admission snapshot delta,unchanged original4010-c1/1 and4061-b6/6 controls/types0;original red/fixture/type attempts preserved. No author acceptance.', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: evidence.production, new_runs: runs.map(r => r.run_id), w5_runs: 673, selected_w5_green_names: 357,
  bounded_w6_repaired_groups: 63, queue_rows: 182, whole_clause_pass: false }]);
const update = 'Checkpoint4062:authorized CR16 updateTask admission owned snapshot only,exact source delta from4010-c preserved;original counterexample4060-a1/1 strict0/1354,controls4061-b6/6 strict0/1360. Getter/clone exact errors,CAS,immediate nested/scalar mutation and stopped refusal retained;author fixed awaiting local W4 independent review,no cross-chat sends.673 runs/357 W5 names/182 queue;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 673, status: evidence.status, preserved: preserved.length, production: evidence.production }));
