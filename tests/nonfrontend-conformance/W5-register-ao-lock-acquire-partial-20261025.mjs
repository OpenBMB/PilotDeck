import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const captures = ['a', 'b'].map(suffix => {
  const root = join(artifactBase, 'r3300-ao-lock-acquire-partial-20261025-' + suffix);
  const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json'));
  assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0);
  assert.equal(types.diagnostics, suffix === 'a' ? 1 : 0);
  const files = json(run.candidate).files;
  const drift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
  assert.deepEqual(drift, suffix === 'a' ? ['tests/nonfrontend-conformance/W5-ao-lock-acquire-partial-20261025.spec.ts'] : []);
  const observations = read(run.artifact).split('\n').filter(line => line.startsWith('# {"mode":')).map(line => JSON.parse(line.slice(2)));
  assert.equal(observations.length, 2);
  assert.deepEqual(observations.map(row => row.successor), ['fired_once', 'lock_busy_twice']);
  for (const row of observations) {
    assert.equal(row.failedAttemptBudgetConsumed, 0); assert.equal(row.unlinkAttemptsAfterFailure, 0);
    assert.equal(row.exactFailureRetained, true); assert.equal(row.stopWaited, true);
  }
  return { receipt, run, types, captured_inputs: files.length, current_drift_at_registration: drift, observations };
});
const report = 'reviews/ao-lock-acquire-partial-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_NATIVE_AO_LOCK_ACQUISITION_PARTIAL_WRITE', captures,
  covered: 'Actual Scheduler/native storage/lock path with controlled fs.writeFile wrapper. Prewrite and actual7-byte wx prefix publication both hold before exact EIO refusal. Shared stop waits;tick preserves exact supplied Error,stop fulfills,no unlink attempt,budget3/seed bytes and ns mtime unchanged,Fire0. Restored fs prewrite successor fires exactly once,count4/attempt2/completed with lock removed. Partial-file successor reconstructed with cold StateStore blocks lock_busy twice,no new UUID/Fire/state/lock changes;invalid prefix preserved.',
  interpretation: 'acquireDiscoveryLock await is outside Scheduler acquired-owner try/finally. A write failure before returned acquisition therefore has no release attempt,including a failure after file creation. Gate checks file existence rather than payload validity. This is distinct residual-lock formation before budget admission;earlier release EACCES follows completed Fire and dead-owner3700 starts with a complete dead-owner lock. No repeated existing case or new canonical defect/repair. Lock acquisition partial-publication and recovery/error policy remain owner decisions.',
  limits: 'Final b1/1 strict0/1366,537 captured inputs current-equal;initial a1/1 strict1 fixture-port diagnostic retained,only setup line changed to concrete native StateStore. One semantic case/two contrasted schedules,not two independent acceptances. Controlled EIO after real partial write is not OS failure/process crash/power-loss. Reconstructed same-process Scheduler,not actual Gateway restart/second process/networkFS. No physical model/provider/workspace effect;no automatic cleanup or whole lifecycle/persistence acceptance. Windows USER_EXCLUDED_NOT_TESTED.',
  production_edits: [], whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
assert.equal(captures[1].captured_inputs, 537);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, rows) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1106);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 547);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Partial Lock Acquisition\n\n' + [evidence.covered, evidence.interpretation, evidence.limits,
  '1108 runs/548 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', captures.map(item => ({ ...item.run, receipt: item.receipt, focused_types: item.types, review_report: report,
  classification: item.types.diagnostics ? 'BEHAVIOR_PASS_FIXTURE_TYPE_FAILURE_RETAINED' : evidence.status })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-LOCK-ACQUIRE-PARTIAL-20261025', status: evidence.status, report,
  independent_review: 'PENDING_W4', owner_disposition: 'PARTIAL_LOCK_PUBLICATION_AND_RECOVERY_POLICY_OPEN',
  whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_lock_acquire_partial_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', [{ id: 'W5-AO-LOCK-ACQUIRE-PARTIAL-20261025', report, production: [], runs: 1108,
  coordination: 548, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native lock acquisition partial-write1/1 strict0/1366:exact EIO before budget,stop waits,no unlink,7-byte residual blocks cold Scheduler twice;prewrite successor fires. Initial strict1 retained.1108 runs/548 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1108, coordination: 548, linked, inputs: captures[1].captured_inputs }));
