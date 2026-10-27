import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const records = ['a', 'b'].map(suffix => {
  const artifact = join(artifacts, `r3300-cron-unknown-state-marker-20261025-${suffix}`);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
  assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  return { artifact, receipt, run, types, candidate: json(run.candidate) };
});
assert.equal(records[0].run.exit_code, 1); assert.equal(records[0].run.counts.pass, 1); assert.equal(records[0].run.counts.fail, 1);
assert.equal(records[1].run.exit_code, 0); assert.equal(records[1].run.counts.pass, 1);
const fixture = 'tests/nonfrontend-conformance/W5-cron-unknown-state-marker-20261025.spec.ts';
const firstTest = source => source.slice(source.indexOf("test('W5 Cron unknown task"), source.indexOf("test('W5 public Cron Manager"));
assert.equal(firstTest(read(join(records[0].artifact, fixture))), firstTest(read(join(records[1].artifact, fixture))));
for (const file of records[1].candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(records[1].artifact, file))), file);
const report = 'reviews/cron-unknown-state-marker-20261025.md';
const clauses = ['cron/ENTITY/BEHAVIOR', 'cron/TYPES/BEHAVIOR', 'cron/PERSIST/BOUNDARY', 'cron/LIFE/BOUNDARY', 'cron/CONF/BEHAVIOR'];
const result = { status: 'AUTHOR_EXECUTED_UNKNOWN_OUTCOME_AND_INFORMATIONAL_MARKER_CHARACTERIZATION', records,
  clauses, canonical_defect_added: false, whole_clause_pass: false,
  covered: 'Unknown task status future_status is refused by native cold list/update without file bytes/mtime change. Unknown run outcome future_outcome survives public Runtime history query; mapCronRunOutcome returns completed. Startup treats its matching finished record as terminal and removes the original running once task,closes original session once,submits0,without history bytes/mtime change. Actual public Manager startup rewrites store-migration-v1.json version999 to version1 and drops futureField;task identity/revision7/parsed structure survive,history empty,submits0,poststartup task bytes stable through stop.',
  retained_fixture_failure: 'a ran2/pass1/fail1:the second assertion incorrectly required byte equality across legitimate migration JSON reformatting. b changes only that assertion to parsed structure plus poststartup byte stability and selects only the failed second test. First test is byte-identical and was not rerun. Both focused strict checks0/1358. No production delta.',
  remaining: 'Bounded characterization,not an automatic defect or requirement that every unknown enum be rejected. Owner must decide compatibility semantics of unknown terminal outcomes and completed fallback,including once-task recovery. Migration completion marker is not read for version admission and is distinct from task schemaVersion;no invented future-marker rejection requirement. Arbitrary unknown schedule/mode/cache fields,all prompt/transport projections,crash/native failure,history completeness,retention/watermarks and full assembly remain separate. Multiwriter cross-process expectedRevision requirement and existing R57/R58/R59/public Manager CAS proof retained. Windows USER_EXCLUDED_NOT_TESTED.' };
assert.equal(rows('runs.jsonl').length, 929); assert.equal(rows('coordination-requests.jsonl').length, 420);
for (const { run } of records) assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Cron Unknown State And Migration Marker\n\n${result.covered}\n\n${result.retained_fixture_failure}\n\n${records.map(record => record.receipt).join('\n\n')}\n\n${result.remaining}\n\n931 runs/421 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;whole_clause_pass=false;goal ACTIVE.\n`);
for (const { run, receipt, types } of records) append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-CRON-UNKNOWN-STATE-MARKER-20261025', report,
  receipts: records.map(record => record.receipt), status: result.status,
  request: 'Owner disposition of unknown outcome compatibility/completed projection/recovery semantics;future completion marker is informational and not task schema admission. No new canonical defect or production repair.', whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.cron_unknown_state_marker_20261025, undefined); links++;
  row.cron_unknown_state_marker_20261025 = { report, receipts: records.map(record => record.receipt),
    assertions: records.flatMap(record => record.run.passing), status: result.status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, clauses.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron unknown-state checkpoint:two distinct assertions pass across retained a2/pass1/fail1 fixture error and selected b1/1;strict0/1358 each.Unknown outcome survives/completed projection/removes once task,future informational marker rewrites1;no automatic contract defect.931 runs/421 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
