import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 704); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 205);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-migration-copy-4470-a';
const run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 2); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/cron-copy-boundary-4480.md', structured = 'reviews/cron-copy-boundary-4480.json';
const evidence = { id: 'W5-4480-CRON-COPY-BOUNDARY', status: 'AUTHOR_COUNTEREXAMPLE_PENDING_OWNER_REVIEW',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  source: 'src/cron/storage/CronStoreMigration.ts', test: 'tests/nonfrontend-conformance/W5-cron-migration-copy-4470.spec.ts',
  proven: 'Actual migrateCronStores event-target rename EACCES triggers original copyFile fallback once. Success copies complete merged target/source events,removes temp/source,commits marker and releases lock. Injected destination prefix write then original copy Error rejects by exact identity,retains source bytes/mtime and complete merged temp,leaves no marker and releases lock. Explicit cold retry/repeat reads damaged target plus original source;invalid prefix remains,preexisting target-only event is absent,marker commits and source is removed. Task/run records remain single originals.',
  risk: 'Fallback can overwrite preexisting target-only history before copy refusal. A complete retained temp is not consumed on explicit retry,so current retry cannot reconstruct that target-only event and retains malformed line. This is a bounded author persistence counterexample,not a repaired boundary or unconditional physical-fault frequency claim.',
  supersedes: '4430 no partial-copy acceptance remains historical;4470 now characterizes exact native permission-fallback success and injected partial destination write only.',
  remaining: 'Owner must decide required migration event-preservation/recovery contract and repair. No production edit authorized;no automatic recovery,actual disk fault/crash/fsync,multi-file atomicity,Windows execution or distributed-writer claim. Independent review still required. Existing4420/4440 reds and frozen inputs retained.',
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Copy Fallback4480\n\n' + evidence.proven + '\n\n' + evidence.risk + '\n\n' + evidence.remaining + '\n\n4470-a2/2 strict noEmit0/1355;all frozen inputs equal current at registration. A green characterization is evidence of the retained-state risk,not acceptance of migration integrity. No new canonical global finding count assigned before owner disposition.705 unique W5 runs/381 selected W5 names/69 W6 groups/206 queue/531 subrequirements/177 detailed parents/provider10. Original67/1096 unchanged;goal ACTIVE.\n');
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: report, classification: 'AUTHOR_NATIVE_COPY_PARTIAL_WRITE_COUNTEREXAMPLE' }]);
const target = ['cron/PERSIST', 'cron/LIFE', 'cron/CODE', 'cron/UNI-03', 'cron/UNI-05', 'cron/UNI-07', 'cron/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!target.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.cron_copy_boundary_4480 = { report, structured, covered: evidence.proven, risk: evidence.risk, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'W4;Cron storage owner', status: evidence.status, report, request: evidence.risk + ' ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], w5_runs: 705, selected_w5_green_names: 381, bounded_w6_repaired_groups: 69, queue_rows: 206, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4480:4470 native Cron permission-copy fallback2/2 strict0/1355. Injected partial copy retains full temp/source but explicit retry loses target-only event and preserves malformed prefix;bounded author persistence counterexample queued,no production repair.705 runs/381 names/69 W6 groups/206 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 705, names: 381, queue: 206, goal: 'ACTIVE' }));
