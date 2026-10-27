import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-partial-history-query-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const candidate = json(run.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
const report = 'reviews/cron-partial-history-query-20261025.md';
const clauses = ['cron/PERSIST/BOUNDARY', 'cron/CALL/BOUNDARY', 'cron/PROJECTION/BOUNDARY', 'cron/UNI-03/BOUNDARY'];
const result = { status: 'AUTHOR_EXECUTED_NATIVE_HISTORY_ACKNOWLEDGED_RECORD_UNREADABLE_CHARACTERIZATION', receipt, run, types,
  frozen_inputs: candidate.files.length, clauses, canonical_defect_added: false, whole_clause_pass: false,
  covered: 'Native appendRun holds root SQLite lock,physically appends unterminated JSON prefix,then throws exact EIO Error. A fresh store subsequently acquires native lock and successfully appends acknowledged-next. Raw bytes contain original line then damaged prefix concatenated with acknowledged successor. Cold listRuns and public Manager project-scoped/global includeHistory queries return original only. Later successful append starts a new line and both public queries return later/original,still omit acknowledged-next. Public queries and poststop cold read preserve bytes/mtime,provider creates1/effects0. No replay or implicit repair.',
  remaining: 'Native root locking prevents simultaneous entry but does not make history append atomic or preserve record framing after partial failure. This is a controlled EIO after actual partial disk append,not real disk failure,OS crash,multi-process historical-write stress or full Gateway effect. Query result has no completeness/gap field;owner must determine native durable acknowledgement and damaged-history recovery/gap contract. Existing durable shared-query source/retention/watermark and AO partial-event obligations remain separate. Required cross-process expectedRevision CAS R57/R58/R59/public Manager proof is retained and not a history completeness proof.' };
assert.equal(rows('runs.jsonl').length, 928); assert.equal(rows('coordination-requests.jsonl').length, 419);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Cron Partial Native History Query\n\n${result.covered}\n\n1/1 strict0/${types.sources};${candidate.files.length} frozen inputs drift0. Receipt:${receipt}.\n\n${result.remaining}\n\n929 runs/420 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;no production edit;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-CRON-PARTIAL-HISTORY-QUERY-20261025', report, receipt, status: result.status,
  request: 'Native history acknowledgement/framing and damaged-history gap/recovery policy needs owner disposition;actual acknowledged successor bytes exist but scoped/global query omit it. No production repair or canonical count added.', whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.cron_partial_history_query_20261025, undefined); links++;
  row.cron_partial_history_query_20261025 = { report, receipt, assertion: run.passing, status: result.status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron partial-history checkpoint:1/1 strict0/1358,real partial prefix then successful append makes acknowledged successor unreadable in public scoped/global queries;later new line readable,no repair/replay.929 runs/420 queue/73 defects/531 clauses;Manager AO drains2/2,state public-start1/1,postclaim refusal1/1,SDK reentry independent1/1 retained;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
