import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1094);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 537);
const captures = ['a', 'b'].map(suffix => {
  const root = join(artifacts, 'r3300-cron-execution-lock-keys-20261025-' + suffix), receipt = join(root, 'receipt.json');
  const run = json(receipt), types = json(join(root, 'focused-types-3810.json')), files = json(run.candidate).files;
  assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0); assert.equal(types.diagnostics, 0);
  return { receipt, run, types, captured_inputs: files.length,
    current_drift_at_registration: files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file)))) };
});
assert.deepEqual(captures[0].current_drift_at_registration, ['tests/nonfrontend-conformance/W5-cron-execution-lock-keys-20261025.spec.ts']);
assert.deepEqual(captures[1].current_drift_at_registration, []);
const measured = JSON.parse(read(captures[1].run.artifact).split('\n').find(line => line.startsWith('# {"sameKeyEntries":')).slice(2));
assert.equal(measured.sameKeyEntries, 0); assert.equal(measured.independentEntries, 2); assert.equal(measured.successorEntries, 1);
const report = 'reviews/cron-execution-lock-keys-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_CRON_EXECUTION_LOCK_KEY_ISOLATION', captures, measured,
  covered: 'Held native SQLite task-execution transaction rejects same-project/same-task reentry without invoking callback. Another task whose literal ID equals first encoded ID and same task in another project both progress while first held. Two distinct encoded database names asserted. Original callback rejects with same Error identity;next same-key callback executes once and returns exact supplied object identity.',
  fixture_history: 'a1/1 strict0/197 asserted Error structural equality. b1/1 strict0/197 strengthens only that assertion to strict Error identity;both receipts retained,two execution rows do not count as two independent behavior cases. Sole current drift in a is its test file;all production inputs equal. b current candidate equal.',
  limits: 'Direct native lock/local macOS SQLite only,not additional cross-process CAS or Gateway/Runtime claim tests. Does not prove arbitrary invalid task-ID policy,physical session disposal,network filesystem,power loss or all execution scopes. Existing R57/R58/R59/public-process evidence retains independent-writer expectedRevision requirement. Pending W4 exact review;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Execution Lock Key Isolation\n\n' + [evidence.covered, evidence.fixture_history, evidence.limits,
  '1096 run rows/538 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', captures.map((capture, index) => ({ ...capture.run, receipt: capture.receipt, focused_types: capture.types, review_report: report,
  classification: index === 0 ? 'PRELIMINARY_STRUCTURAL_ERROR_ASSERTION' : evidence.status })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-EXECUTION-KEYS-20261025', report, status: evidence.status,
  candidate: captures[1].run.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['cron/PERSIST/BEHAVIOR', 'cron/UNI-03/BEHAVIOR', 'cron/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_execution_keys_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', [{ id: 'W5-CRON-EXECUTION-KEYS-20261025', report, production: [], runs: 1096, coordination: 538, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron execution-lock key isolation1/1 strict0/197,encoded-literal task/other-project progress and exact Error/value identity;preliminary structural assertion retained.1096 runs/538 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1096, coordination: 538, linked }));
