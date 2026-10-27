import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const groups = [
  { name: 'w6-startup-native-removal-independent-20261025', folder: 'private-startup-native-removal-independent-20261025', count: 1,
    status: 'INDEPENDENTLY_VERIFIED_BOUNDED_NATIVE_STARTUP_REMOVAL_SCHEDULE',
    covered: 'Identical frozen1 fixture independently1/1.869 red/green inputs differ only candidate createLocalGateway startup registration:ownStartup(markOrphansInterrupted()) versus void call. Real default FileRunRegistry held before native mkdir and after native wx lock;dispose stays pending at both barriers. Recovery settles order7,dispose8,recursive native rm maxRetries0 starts9/removes10. Original W4 R03 trace order253 has actual ENOTEMPTY while markOrphansInterrupted119 pending,order256 resolves that recovery. All current869 equal;red/author/original raw log bytes+mtime preserved.',
    remaining: 'No blocking finding for supplied controlled schedule. Red is predecessor-mechanism overlay,not byte-identical original R03 source or full permission scenario replay. Callback rmdir/mkdir/open wrappers control order;no fabricated filesystem error. No arbitrary timing,OS crash,cross-process writer,all-service physical resource matrix/type authority. Sparse .git/skills omission ENOENT and approval ERR_SQLITE_ERROR warnings remain separate. Initial reviewer setup confused trace order253/256 with physical line numbers and refused before artifact creation/behavior;corrected structured JSON trace selection,no behavior rerun.' },
  { name: 'ao-history-query-input-20261025', folder: 'r3300-ao-history-query-input-20261025-a', count: 2,
    status: 'AUTHOR_EXECUTED_PUBLIC_HISTORY_QUERY_LATE_CALLER_OPTIONS_CHARACTERIZATION',
    covered: 'Public AlwaysOnRunHistoryService list/detail with native history held at first readFile. Caller limit1->2 yields both sorted records;fresh limit1 control yields newest only. Detail projectName original->late causes injected getSessionMessages to receive late-project-name with original-session/original.jsonl;native root/run and log lookup retain original project/run. Native bytes/mtime unchanged.2/2 strict0/208.',
    remaining: 'In-process mutable options only,not remote JSON mutation,authorization bypass or foreign transcript disclosure. Session reader is controlled and receives name;no real external reader side effect. Contract requires input snapshot/owner semantics but intended query admission policy requires owner disposition before canonical defect/repair. No ui/apps route,full Gateway query cancellation/consistency/retention or all service API acceptance. Existing Cron query-command capture repairs remain separate.' },
].map(group => { const receipt = join(artifacts, group.folder, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: group.count, pass: group.count, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(run.drift, []);
  const types = group.count === 2 ? json(join(artifacts, group.folder, 'focused-types-3810.json')) : undefined;
  if (types) assert.equal(types.diagnostics, 0); else { assert.deepEqual(run.author_changed, []); assert.deepEqual(run.current_drift, []); }
  return { ...group, receipt, run, types, report: 'reviews/' + group.name + '.md', whole_clause_pass: false, parent_acceptance: 0 };
});
assert.equal(rows('runs.jsonl').length, 950); assert.equal(rows('coordination-requests.jsonl').length, 438);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
for (const group of groups) {
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === group.run.run_id).length, 0);
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(group, null, 2));
  add(join(base, group.report), `# W5 ${group.name}\n\n${group.status}.\n\n${group.covered}\n\n${group.remaining}\n\nReceipt:${group.receipt}.\n\n952 runs/440 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
}
append('runs.jsonl', groups.map(group => ({ ...group.run, receipt: group.receipt, focused_types: group.types, review_report: group.report })));
append('coordination-requests.jsonl', groups.map(group => ({ request_id: group.run.run_id, report: group.report, receipt: group.receipt,
  status: group.status, whole_clause_pass: false, cross_chat_message_sent: false })));
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/CALL/BOUNDARY', 'always-on/PROJECTION/BOUNDARY', 'always-on/UNI-06/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_history_query_input_20261025, undefined); links++;
  row.ao_history_query_input_20261025 = { report: groups[1].report, receipt: groups[1].receipt, status: groups[1].status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Gateway native startup/removal independent1/1,869 current equal;actual mkdir/wx lock drained before rm.AO public history late limit/projectName read2/2 strict0;input policy pending,no wire bypass claim.952 runs/440 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
