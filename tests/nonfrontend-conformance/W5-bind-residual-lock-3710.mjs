import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const space = statfsSync(cwd); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8');
const rows = f => read(f).trimEnd().split('\n').map(JSON.parse);
let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, s) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + s.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, values) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
const runs = rows(join(base, 'runs.jsonl')); assert.equal(runs.length, 640);
const evidence = ['a', 'b'].map(suffix => {
  const root = join(artifacts, 'r3300-ao-residual-lock-3700-' + suffix);
  const receipt = join(root, 'receipt.json'), r = JSON.parse(read(receipt)), c = JSON.parse(read(r.candidate));
  assert.ok(!runs.some(x => x.run_id === r.run_id));
  assert.deepEqual(r.counts, { tests: 1, pass: suffix === 'b' ? 1 : 0, fail: suffix === 'a' ? 1 : 0, cancelled: 0, skipped: 0 });
  assert.equal(r.exit_code, suffix === 'b' ? 0 : 1); assert.deepEqual(r.drift, []);
  const log = read(r.artifact);
  if (suffix === 'a') assert.ok(log.includes("Cannot read properties of undefined (reading 'pass')"));
  else {
    for (const line of r.passing) assert.ok(log.split('\n').includes(line));
    assert.ok(log.includes('"blockedTicks":4')); assert.ok(log.includes('"effects":0'));
    for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(c.source, f))), f);
  }
  return { ...r, receipt, captured_files: c.files.length, review_report: 'reviews/ao-residual-lock-3710.md',
    independent_disposition: suffix === 'a' ? 'FIXTURE_FAILURE_EXCLUDED_FROM_PRODUCT_EVIDENCE' : 'AUTHOR_BOUNDARY_CHARACTERIZATION_PENDING_REVIEW' };
});
append(join(base, 'runs.jsonl'), evidence);
const characterization = { id: 'W5-3710-AO-RESIDUAL-LOCK', evidence, original_run: 'W5-0503-automation-crash-recovery-b',
  assertion: 'Native startup succeeds; four scheduler ticks across two generations return lock_busy for the proven dead owner lock, without replay, budget consumption or state/lock mutation.',
  typecheck: { diagnostics: 0, sources: 1368, provenance: 'Previous goal turn terminal session21995 exit0; no new typecheck in3710' },
  policy_pending: 'Owner must define stale-lock/manual recovery policy before recovery acceptance; this characterization does not require or certify automatic cleanup.',
  whole_clause_pass: false, independent_acceptance: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
add(join(base, 'reviews/ao-residual-lock-3710.jsonl'), JSON.stringify(characterization));
add(join(base, 'reviews/ao-residual-lock-3710.md'), `# W5 Native Always-On Residual Lock3710

3700-a fixture failure0/1 is retained and excluded from product evidence:the old3060 receipt has passing/summary rather than counts.pass. Corrected3700-b is1/1 exit0,fail/cancel/skip0,drift0. Current captured runtime inputs remain byte-equal at registration. No behavior rerun. Prior-turn focused types0/1368(session21995 terminal exit0) are carried with that provenance,not represented as a new3710 check.

The original3060 killed-process receipt/log and discovery.lock are read-only. The exact passing name/TAP counts are checked,original pid83710 is ESRCH without sending a signal,and original bytes/mtimes are preserved. Only those residual lock bytes are copied into private native storage. State retains budget1 and active result_unknown cycle. Actual createAlwaysOnRuntime starts/stops twice;the original scheduler runTickOnce helper returns lock_busy four times. No UUID,submit,abort,close,history or event is produced. Native state/cycle/lock bytes and mtimes remain stable across generations. Stop preserves the foreign residual lock.

This fills3060's explicit missing native scheduler-start/tick boundary. It proves current refusal/no-replay behavior under a dead-owner lock,not stale-lock recovery,automatic deletion or an unconditional new defect. Recovery policy remains for the domain/protocol owner;no production change is authorized here. One new W5 selected name;provider sends10/W6 bounded groups61 unchanged. Windows USER_EXCLUDED_NOT_TESTED. Independent review pending;goal ACTIVE.
`);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.residual_lock_3710 = { report: 'reviews/ao-residual-lock-3710.md', run_id: evidence[1].run_id, policy_pending: characterization.policy_pending, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); links++;
}
assert.equal(links, 3);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: characterization.id, status: 'AUTHOR_BOUNDARY_CHARACTERIZATION_PENDING_REVIEW',
  report: 'reviews/ao-residual-lock-3710.md', receipt: evidence[1].receipt, required_review: 'Independently verify dead-owner lock startup/tick characterization only; preserve original3060 evidence and distinguish refusal from recovery policy.', cross_chat_message_sent: false, whole_clause_pass: false }]);

const reviewPath = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/native-boundaries-review-2116.json');
const independent = JSON.parse(read(reviewPath)); assert.equal(independent.runs.length, 5);
for (const r of independent.runs) {
  assert.equal(r.exit_code, 0); assert.deepEqual(r.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  for (const p of r.passing) assert.ok(read(r.log).split('\n').includes(p));
  for (const p of r.preservation) { assert.ok(readFileSync(p.source).equals(readFileSync(p.copy)), p.source); assert.equal(statSync(p.source).mtimeMs, p.mtime_ms); }
}
const review = { id: 'W5-3710-W4-R47-RECEIPT', source: reviewPath, report: 'W4/remediation/reviews/W5/native-boundaries-review-2116.md',
  runs: independent.runs.map(r => ({ id: r.id, author_run: r.author_run, log: r.log, counts: r.counts })),
  disposition: '3570/3590/3600 independently bounded behavior;3620/3680 independently bounded characterization. Durable phase loss and physical release remain unaccepted.',
  author_metadata_preserved: true, whole_clause_pass: false };
add(join(base, 'reviews/w4-native-boundaries-receipt-3710.jsonl'), JSON.stringify(review));
add(join(base, 'reviews/w4-native-boundaries-receipt-3710.md'), `# W5 Receipt Of Independent R47 Review3710

Read-only W4 native-boundaries-review-2116 delivery verified:five distinct1/1 exit0 receipts and exact TAP names;all listed author metadata/log/report bytes and mtimes still match preserved copies. No W4 artifact modified or test rerun. See source report for contract reasoning and exact frozen scope.

3570 authorization sequencing,3590 observer refusal isolation/live explicit gap and3600 application shutdown ordering have independent bounded evidence.3620 append refusal and3680 delete-close have independent boundary characterization. Therefore the earlier waiting-for-review labels for these exact candidates are historical. They do not imply full ENTITY/PERSIST/LIFE acceptance. Refused native event append still lacks declared durable receipt/query-gap semantics;successful Cron deletion still does not certify failed physical disposal.3590/3680 current test-only type changes erase identically as independently checked by W4. Provider candidates2540/2570 remain separate and are not self-signed here. Goal ACTIVE.
`);
const queue = join(base, 'coordination-requests.jsonl');
for (const before of read(queue).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!independent.requests.includes(row.request_id)) continue;
  row.independent_review_3710 = { source: reviewPath, status: independent.status, scope: review.disposition, whole_clause_pass: false };
  replace(queue, before, JSON.stringify(row));
}
append(join(base, 'changes.jsonl'), [{ id: 'W5-3710-RESIDUAL-AND-R47', production: [], runs: evidence.map(r => r.run_id),
  independent_review: review.id, selected_w5_green_names: 341, bounded_w6_groups: 61, provider_sends: 10, whole_clause_pass: false }]);
const update = 'Checkpoint3710:3700 fixture red retained;corrected native AO residual-dead-lock startup/tick1/1 registered(two generations/four lock_busy ticks/no replay or mutation).R47 five independent boundary receipts/preservation verified;3620 durable-event gap and3680 physical release remain unaccepted.642 unique W5 runs/531 clauses/158 queue rows;W5 selected names341/W6 groups61/provider10. Remaining requirement convergence continues;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: 642, links, queue: 158, selected_names: 341, w6_groups: 61 }));
