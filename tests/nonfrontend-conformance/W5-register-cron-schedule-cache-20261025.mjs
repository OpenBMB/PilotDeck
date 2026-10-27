import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-unknown-schedule-cache-20261025-a';
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const candidate = json(run.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
assert.equal(rows('runs.jsonl').length, 934); assert.equal(rows('coordination-requests.jsonl').length, 423);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/cron-unknown-schedule-cache-20261025.md';
const clauses = ['cron/ENTITY/BEHAVIOR', 'cron/TYPES/BEHAVIOR', 'cron/CONF/BEHAVIOR', 'cron/PERSIST/BOUNDARY', 'cron/LIFE/BOUNDARY'];
const result = { status: 'AUTHOR_EXECUTED_UNKNOWN_SCHEDULE_AND_FUTURE_CACHE_VERSION_CHARACTERIZATION', receipt, run, types,
  frozen_inputs: candidate.files.length, clauses, canonical_defect_added: false, whole_clause_pass: false,
  covered: 'Actual native cold queries accept future_schedule and omit scheduleComputationVersion999 in returned records without changing original bytes/mtime. Public Runtime startup recomputes both known cron and unknown type with valid expression through cron fallback:nextRunAt now+1minute,revision7 to8,cache version3,unknown type retained in public query/native file;history empty/submits0,stop preserves resulting bytes. Unknown type without expression is accepted by cold public query but Runtime.start rejects TypeError on expression.trim;task bytes/mtime/revision7 stay intact through stop,submits0. Actual prepare+stop session close ownership observed in both cases.',
  remaining: 'Characterization does not mandate future cache rejection or classify fallback as a canonical defect without compatibility policy. Cache computation version is derived metadata and differs from task schemaVersion and migration completion marker. Owner must decide unknown schedule admission and structured startup failure semantics. No timer dispatch/business effect/unknown mode propagation/full Gateway assembly,actual OS corruption,all future schema combinations or whole-clause acceptance. Existing multiwriter cross-process expectedRevision requirement remains mandatory and independently evidenced;Windows USER_EXCLUDED_NOT_TESTED.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Cron Unknown Schedule And Future Cache Version\n\n${result.covered}\n\n2/2 strict0/${types.sources};${candidate.files.length} frozen inputs drift0. Receipt:${receipt}.\n\n${result.remaining}\n\n935 runs/424 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;whole_clause_pass=false;no production edit;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-CRON-UNKNOWN-SCHEDULE-CACHE-20261025', report, receipt,
  status: result.status, request: 'Owner compatibility disposition for unknown schedule type/cold admission versus startup TypeError and derived future cache recalculation;no invented reject policy or canonical defect added.', whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.cron_unknown_schedule_cache_20261025, undefined); links++;
  row.cron_unknown_schedule_cache_20261025 = { report, receipt, assertions: run.passing, status: result.status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, clauses.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron schedule/cache checkpoint2/2 strict0/1357:future cache999 omitted cold/recomputed3 on start,unknown schedule with expression takes cron fallback;without expression startup TypeError preserves bytes/mtime/submits0.935 runs/424 queue/73 defects/531 clauses;SDK independent original timeouts3/3 retained;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
