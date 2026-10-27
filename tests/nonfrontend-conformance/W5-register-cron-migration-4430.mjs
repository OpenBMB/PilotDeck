import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 701); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 202);
const names = ['cron-migration-refusal-4420-a', 'cron-migration-unlink-4440-a', 'cron-migration-unlink-4440-b'];
const runs = names.map((id, i) => {
  const root = join(artifacts, 'r3300-' + id), r = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
  assert.equal(r.exit_code, i === 1 ? 1 : 0); assert.equal(r.counts.pass, [2, 0, 1][i]); assert.deepEqual(r.drift, []); assert.equal(types.diagnostics, 0);
  if (i !== 1) for (const file of JSON.parse(read(r.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  return { ...r, receipt: join(root, 'receipt.json'), focused_types: types, classification: i === 1 ? 'FIXTURE_DIAGNOSTIC_EXPECTED_RAW_ERROR_INSTEAD_OF_TAGS' : 'AUTHOR_NATIVE_MIGRATION_BOUNDARY_CHARACTERIZATION' };
});
const report = 'reviews/cron-migration-boundaries-4430.md', structured = 'reviews/cron-migration-boundaries-4430.json';
const evidence = { id: 'W5-4430-CRON-MIGRATION-BOUNDARIES', status: 'AUTHOR_EXECUTED_BOUNDED_PENDING_W4_REVIEW', runs,
  reused: { source: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    cases: ['W5 0503 cron migration rehomes original records and is repeatable without execution', 'W5 0503 cron migration preserves future-schema store before any destructive normalization'],
    remaining: 'Existing local-b and later CR02 independent repair evidence retained;not rerun or generalized to failure atomicity.' },
  proven: '4420 exact native event-target rename EIO rejects by original Error identity once after destination task/history staging;source task/run/event retained,event bytes/mtime unchanged,one temporary event remains,no completion marker and migration lock released. Explicit new invocation merges/deduplicates originals,moves event once and finishes. Completion-marker write refusal likewise preserves exact Error and releases lock,but task/history/event relocation already completed. Explicit retry commits marker with one task/run/event.4440 native source-event unlink EIO is caught as structured code diagnostic;migration resolves/version1 marker exists,source event bytes/mtime retained while source task/history emptied. Restored unlink plus explicit migration retry leaves orphan source event because source run linkage is gone;destination remains original once.',
  remaining: 'No multi-file atomicity or physical cleanup inferred from marker. Failed source unlink is best-effort current behavior,not new unconditional defect absent cleanup contract. No partial copy fallback,actual crash/fsync,disk-full or cross-process writer support acceptance. Retained temp/orphan cleanup policy belongs Cron owner;do not delete evidence or implement recovery here.',
  source_anchors: ['src/cron/storage/CronStoreMigration.ts:stageDestinationData then migrateRunEvents then writeFinalSnapshots then marker',
    'src/cron/storage/CronStoreMigration.ts:migrateRunEvents unlink catch', 'src/cron/storage/CronStoreMigration.ts:releaseLock finally'],
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Migration Failure Boundaries4430\n\n' + evidence.proven + '\n\n' + evidence.remaining + '\n\n4420-a2/2 and4440-b1/1 strict noEmit0/1355 each.4440-a0/1 retained:fixture incorrectly expected raw Error in safe-tag diagnostics;corrected assertion uses operation/code. No production defect inferred from this fixture failure. Existing0503 repeat migration/future schema,2050 session close refusal and3300 discovery evidence reused without rerun. Marker means migration reached end,not every source file physically removed or transactional completion.\n\n704 unique runs/379 selected W5 names/69 W6 groups/203 queue/531 clauses/177 detailed parents/provider10/original67 and1096 unchanged. W4 bounded review queued locally;no sends,production edit or goal mutation. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), runs.map(r => ({ ...r, review_report: report })));
const target = ['cron/PERSIST', 'cron/LIFE', 'cron/CODE', 'cron/UNI-03', 'cron/UNI-05', 'cron/UNI-07', 'cron/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const r = JSON.parse(before), parent = r.parent_id ?? r.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!target.includes(parent) || (r.subrequirement_id && !r.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  r.cron_migration_boundaries_4430 = { report, structured, covered: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(r));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'W4;W5 Cron author', status: evidence.status, report,
  request: 'Review native4420 EIO two-phase retry/lock and4440 source-unlink orphan characterization. No marker-as-transaction/physical-cleanup claim;temp/orphan owner policy remains open.', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, new_runs: runs.map(r => r.run_id), production: [], w5_runs: 704, selected_w5_green_names: 379,
  bounded_w6_repaired_groups: 69, queue_rows: 203, detailed_parents: 177, whole_clause_pass: false }]);
const update = 'Checkpoint4430:4420 native Cron event-rename/marker refusals2/2 strict0/1355 preserve exact Error,release lock and explicit cold retry retains one original.4440-b1/1 same strict proves caught source unlink leaves orphan even after retry despite marker;a diagnostic fixture failure retained.704 runs/379 W5 names/69 W6 groups/203 queue;no transaction/cleanup acceptance,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 704, names: 379, queue: 203, goal: 'ACTIVE' }));
