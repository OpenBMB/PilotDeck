import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const load = (name, suffix) => {
  const artifact = join(artifacts, `r3300-${name}-20261025-${suffix}`), receipt = join(artifact, 'receipt.json');
  const run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
  assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  return { artifact, receipt, run, types, candidate: json(run.candidate) };
};
const clock = load('ao-clock-project-gates', 'a'), modeA = load('cron-persisted-mode-consumer', 'a'), modeB = load('cron-persisted-mode-consumer', 'b');
assert.equal(clock.run.counts.pass, 2); assert.equal(clock.run.exit_code, 0);
assert.equal(modeA.run.counts.fail, 1); assert.equal(modeA.run.exit_code, 1);
assert.equal(modeB.run.counts.pass, 1); assert.equal(modeB.run.exit_code, 0);
const fixture = 'tests/nonfrontend-conformance/W5-cron-persisted-mode-consumer-20261025.spec.ts';
assert.equal(read(join(modeB.artifact, fixture)).replace('timeoutMs: 3600000', 'timeoutMs: 300000'), read(join(modeA.artifact, fixture)));
for (const record of [clock, modeB]) for (const file of record.candidate.files)
  assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(record.artifact, file))), file);
const groups = [
  { report: 'reviews/ao-clock-project-gates-20261025.md', status: 'AUTHOR_EXECUTED_NATIVE_LOCKED_UTC_AND_PROJECT_EXISTENCE', records: [clock],
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BOUNDARY', 'always-on/CONF/BEHAVIOR'],
    covered: 'Actual native Scheduler held prelock state read returns old-day snapshot after clock advances across UTC midnight. Under-lock refresh admits with next-day startedAt,stores next-day count1/original admitted identity,and controlled Fire completes under original lock. Separate held authoritative read2 proves lock present before removing empty original project directory;resumed tick blocks project_missing,budget0,Fire0,identity1,state bytes/mtime unchanged,lock absent after stop.2/2 strict0/1366.',
    remaining: 'Finite injected clock/prelock and project-removal-before-evaluation schedules only. No all later await windows,clock monotonicity,OS timer accuracy,late lease expiry,real Gateway effects,physical provider release,cross-process AO or full gate acceptance. Source already fixes these evaluation points;no new production delta or canonical defect. Windows USER_EXCLUDED_NOT_TESTED.' },
  { report: 'reviews/cron-persisted-mode-consumer-20261025.md', status: 'AUTHOR_EXECUTED_NATIVE_UNKNOWN_MODE_TO_RUN_NOW_AND_FIRE', records: [modeA, modeB],
    clauses: ['cron/ENTITY/BEHAVIOR', 'cron/TYPES/BOUNDARY', 'cron/CALL/BEHAVIOR', 'cron/CONF/BEHAVIOR'],
    covered: 'Unknown persisted future_mode survives native/public cold query without bytes/mtime change and propagates through actual public runTaskNow to distinct native child/original origin session+channel. Original Fire claims child then submits actual Gateway request with bypassPermissions,matching unattended override/no prompts/tool exclusions;raw child retains future_mode. Controlled success settles one completed history with original child/run/session,child removed,override cleared,original parent mode/revision7 retained,close child1+parent1,delivery callback1,submits1/business effects0. Final b1/1 strict0/1357.',
    remaining: 'a0/1 fixture-only failure expected default timeout300000 while source default60min produces3600000;only exact numeric expectation changes in b,and a strict0 retained. No requirement invented that stored mode must control Cron execution:source deliberately forces unattended policy. No actual permission enforcement/full Gateway/model/channel delivery or arbitrary unknown-field compatibility acceptance. Native record changes from child create/claim/settlement are expected;only initial query is byte/mtime-preserving. Windows USER_EXCLUDED_NOT_TESTED.' },
];
assert.equal(rows('runs.jsonl').length, 938); assert.equal(rows('coordination-requests.jsonl').length, 428);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
for (const group of groups) {
  group.whole_clause_pass = false;
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(group, null, 2));
  add(join(base, group.report), `# W5 ${group.status}\n\n${group.covered}\n\n${group.remaining}\n\n${group.records.map(record => record.receipt).join('\n\n')}\n\n941 runs/430 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;no production edit;goal ACTIVE;whole_clause_pass=false.\n`);
  for (const record of group.records) assert.equal(rows('runs.jsonl').filter(row => row.run_id === record.run.run_id).length, 0);
}
append('runs.jsonl', groups.flatMap(group => group.records.map(({ run, receipt, types }) => ({ ...run, receipt, focused_types: types, review_report: group.report }))));
append('coordination-requests.jsonl', groups.map(group => ({ request_id: group.status + '-20261025', status: group.status,
  report: group.report, receipts: group.records.map(record => record.receipt), whole_clause_pass: false })));
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); let changed = false;
  for (const group of groups) if (group.clauses.includes(row.subrequirement_id)) {
    const key = group === groups[0] ? 'ao_clock_project_gates_20261025' : 'cron_persisted_mode_consumer_20261025';
    assert.equal(row[key], undefined); links++; changed = true;
    row[key] = { report: group.report, status: group.status, receipt: group.records.at(-1).receipt,
      original_remaining_preserved: row.remaining, whole_clause_pass: false };
  }
  if (changed) replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 7);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO locked UTC/project checks2/2 strict0/1366;Cron unknown mode native run-now child retained/actual Fire unattended1/1 strict0/1357,initial numeric-timeout fixture red retained.941 runs/430 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
