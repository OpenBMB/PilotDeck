import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-state-noop-clear-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1006); assert.equal(rows('coordination-requests.jsonl').length, 485);
const run = json(join(artifact, 'receipt.json')), types = json(join(artifact, 'focused-types-3810.json'));
assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const files = json(join(artifact, 'candidate.json')).files;
assert.deepEqual(files.filter(file => !readFileSync(join(artifact, file)).equals(readFileSync(join(root, file)))), []);
const reviewed = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R61-ao31-ao32-20261025/ao31/candidate/src/always-on/storage/DiscoveryStateStore.ts';
assert.ok(readFileSync(reviewed).equals(readFileSync(join(root, 'src/always-on/storage/DiscoveryStateStore.ts'))));
const report = 'reviews/ao-state-noop-clear-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_NOOP_CLEAR_PERSISTENCE', execution: { ...run,
  receipt: join(artifact, 'receipt.json'), focused_types: types }, source_files: files.length,
  independently_reviewed_owner_equal: reviewed,
  covered: 'Two native DiscoveryStateStore instances share one private lexical path. Concurrent absent active-cycle/dormancy clears perform0 native writes and retain exact file bytes/nanosecond mtime. Effective set operations write2 and effective clears write2. Four repeated clears perform0 further writes. Fresh native reader retains original budget4/failure2/run/plan and absent pointer/dormancy without file mutation. Write wrapper counts and delegates original native write;no substitute persistence.',
  lineage: 'R61 source-reviewed next===current no-write branch lacked a separate byte/mtime execution assertion. This one new test fills that finite gap on identical DiscoveryStateStore production bytes;it does not rerun or independently accept R61 repair suites.',
  limits: 'Author evidence only;single process/same module instance/lexical path and fixed same-day time. No cross-process/raw write/alias ordering,rollover persistence,missing-file creation,physical filesystem crash or full AO lifecycle guarantee. Cron user multiwriter requirement remains separate. No production delta/new canonical defect/parent acceptance. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Native No-Op Clear Persistence\n\n' + [result.status + '1/1;strict0/209;frozen inputs' + files.length + ',current-equal.',
  result.covered, result.lineage, result.limits,
  '1007 runs/486 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;no production/other-owner edit,cross-chat send or external effects.'
].join('\n\n') + '\n');
const runsFile = join(base, 'runs.jsonl'), last = read(runsFile).trimEnd().split('\n').at(-1);
replace(runsFile, last, last + '\n' + JSON.stringify({ ...run, receipt: result.execution.receipt, focused_types: types, review_report: report }));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-STATE-NOOP-CLEAR-20261025', status: result.status,
  report, independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_state_noop_clear_20261025 = { report, receipt: result.execution.receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native no-op clear1/1 strict0/209:absent/repeated pointer+dormancy clears write0 and preserve exact bytes/ns mtime;effective clears write2,cold values retained. Same owner bytes as R61;author suffix only.1007 runs/486 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1007, coordination: 486, files: files.length, linked, types: types.diagnostics }));
