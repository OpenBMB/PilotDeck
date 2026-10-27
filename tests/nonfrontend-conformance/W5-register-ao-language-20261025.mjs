import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const records = ['a', 'b'].map(suffix => {
  const artifact = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-language-consumer-20261025-${suffix}`;
  const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  return { artifact, receipt, run, types, candidate: json(run.candidate) };
});
for (const file of records[1].candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(records[1].artifact, file))), file);
const report = 'reviews/ao-language-consumer-20261025.md';
const clauses = ['always-on/CONF/BEHAVIOR', 'always-on/CONF/BOUNDARY', 'always-on/CALL/BEHAVIOR'];
const result = { status: 'AUTHOR_EXECUTED_PARSED_LANGUAGE_TO_PUBLIC_MANAGER_NATIVE_APPLY', records, clauses,
  whole_clause_pass: false,
  covered: 'Both en and zh-CN parse without diagnostics into actual public AlwaysOnManager,which acquires exactly one original native project store and dispatches exactly one real apply-phase prompt through the bound Gateway facade. Distinct exact first-line language and original project/cycle/plan/workspace/diff content observed at submitTurn;original apply session/run and project cwd retained. Controlled result_unknown terminal event prevents business effect. Stop settles,original session closes once,override and actual native discovery lock absent;cycle result_unknown,plan bytes and source/workspace files unchanged.',
  fixture_correction: 'a2/2 strict0/1370 retained;its lock absence assertion accidentally probed projectDir/discovery.lock instead of locks/discovery.lock and provides no lock-release proof. b uses storage.paths.discoveryLockFile and repeats only these two assertions2/2 strict0/1370. Other assertions unchanged apart from import consolidation. Final b is authoritative for native lock release.',
  remaining: 'One manual apply phase/configuration consumer only. Manager is constructed/bound and applyCycle invoked without scheduler start;no scheduled discovery/report/workspace/rerun language proof,no actual model-language behavior or external business effect,no production CLI/config-loader/full Gateway assembly acceptance. Language propagation does not close preferred-channel delivery,shared query source or other config lifecycle obligations. Narrow Gateway facade close is not physical Session release. Windows USER_EXCLUDED_NOT_TESTED.' };
assert.equal(rows('runs.jsonl').length, 931); assert.equal(rows('coordination-requests.jsonl').length, 421);
for (const { run } of records) assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Language Consumer\n\n${result.covered}\n\n${result.fixture_correction}\n\n${records.map(record => record.receipt).join('\n\n')}\n\n${result.remaining}\n\n933 runs/422 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;whole_clause_pass=false;no production edit;goal ACTIVE.\n`);
for (const { run, receipt, types } of records) append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-LANGUAGE-CONSUMER-20261025', report,
  receipts: records.map(record => record.receipt), status: result.status,
  request: 'Bounded parsed en/zh-CN actual Manager manual apply consumer evidence;other phases/assembly/config ownership remain separate. No parent acceptance or production edit.', whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_language_consumer_20261025, undefined); links++;
  row.ao_language_consumer_20261025 = { report, receipt: records[1].receipt, assertions: records[1].run.passing,
    status: result.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, clauses.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO language checkpoint:parsed en/zh-CN to actual public Manager apply prompts2/2 strict0/1370,original identities/diff/cwd retained,result_unknown/no business effect,actual lock/override/session cleanup.a wrong-path lock probe retained,b authoritative.933 runs/422 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
