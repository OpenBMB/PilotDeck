import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-scheduler-preclaim-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
const report = 'reviews/ao-scheduler-preclaim-refusal-20261025.md';
const clauses = ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/PERSIST/BOUNDARY'];
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_PRECLAIM_REFUSAL', receipt, run,
  assertion: run.passing[0].replace(/^ok \d+ - /, ''), test: candidate.tests[0], frozen_inputs: candidate.files.length,
  types, clauses, whole_clause_pass: false,
  covered: 'Original busy callback and uuid each reject Error/undefined before native lock/markFireStarted. Exact reason retained;state bytes/mtime unchanged;fire0;busy refusal uuid0. Same scheduler explicit retry uses exact identity/time,holds native lock during controlled fire,writes only one budget increment,cold state matches,lock releases,stop seals next tick.',
  remaining: 'Scheduler public-for-tests entry with native state/lock and controlled fire. No arbitrary logger failure,actual Gateway/model/provider effect,physical cancellation,cross-process AO safety,automatic retry or whole lifecycle/persistence guarantee. User Cron multiwriter requirement remains separate and required.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Scheduler Preclaim Refusal

AUTHOR_EXECUTED_BOUNDED1/1,${candidate.files.length} frozen runtime inputs drift0;current sole-root strict0/${types.sources}. Four sequential variants cover busy hook and uuid throwing original Error or undefined. Exact original reason reaches caller before lock acquisition,run-start mutation or fire. Native state bytes/mtime remain unchanged;busy refusal does not allocate identity. Same scheduler explicit retry calls controlled fire once with exact original time/identity while native lock is held,cold budget1->2 and original claim identity agree,lock releases. Stop then blocks new tick. Receipt:${receipt}.

This fills the unexecuted preclaim dependency refusal boundary;2260 already covers active-cycle read refusal and0835/0750 startup/read/stop drain.3300 already covers read normalization/outcome writeback;3180 combined config watcher and2330 history projection/admitted retirement are reused without rerun. No new defect or production change.

${result.remaining} Injected callbacks/fire only;one named assertion contains four variants,not four test rows. No new independent W4 acceptance,whole clause or parent acceptance. Original67/1096 and71 raw defects retained;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 873); assert.equal(rows('coordination-requests.jsonl').length, 377);
append('runs.jsonl', { ...run, receipt, review_report: report, focused_types: types });
append('coordination-requests.jsonl', { request_id: 'W5-AO-SCHEDULER-PRECLAIM-20261025', report, receipt, status: result.status, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_preclaim_refusal_20261025, undefined); links++;
  row.ao_preclaim_refusal_20261025 = { report, receipt, assertion: result.assertion,
    status: result.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO preclaim checkpoint:native scheduler busy/identity Error+undefined refusal and same-owner explicit retry1/1,frozen drift0,current strict0/1366;state bytes/mtime preserved before claim,budget once on retry,stop seals. Earlier W6 finite behavior8/structure1 independently9/9 and five bounded provenance maps registered.874 runs/378 queue/71 raw defects/531 clauses;original67/1096;Cron multiwriter required,CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
