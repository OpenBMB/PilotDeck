import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-lock-release-refusal-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json'));
assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(types.diagnostics, 0); assert.equal(types.sources, 1366);
const files = json(run.candidate).files;
const drift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
assert.deepEqual(drift, []);
const log = read(run.artifact); assert.match(log, /"level":"warn","error":\{"name":"Error","code":"EACCES"/);
const measured = JSON.parse(log.split('\n').find(line => line.startsWith('# {"originalUnlinkRefusal":')).slice(2));
assert.equal(measured.unlinkAttempts, 1); assert.equal(measured.stopWaited, true); assert.equal(measured.tickResult, 'fired');
assert.equal(measured.completedBudget, 1); assert.equal(measured.residualLock, true); assert.equal(measured.fires, 1);
assert.deepEqual(measured.coldTicks, ['lock_busy', 'lock_busy']);
const report = 'reviews/ao-lock-release-refusal-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_AO_LOCK_RELEASE_REFUSAL', receipt, run, types,
  captured_inputs: files.length, current_drift_at_registration: drift, measured,
  covered: 'Original Scheduler writes native started budget and controlled Fire commits native completed state. Original finally calls real fs unlink wrapper held before syscall;shared stop and tick remain pending. Wrapper rejects EACCES once;original release helper logs warning and fulfills. Tick returns fired,stop fulfills,exact completed state bytes and lock payload remain. Restoring unmodified fs wrapper does not trigger automatic retry. New same-path Scheduler/native StateStore returns lock_busy twice without identity allocation,another fire,budget mutation or lock rewrite.',
  interpretation: 'This executes a distinct local formation path for a persistent AO discovery lock after orderly completion;existing dead-owner residual evidence covers a different cause. Stop drain means unlink attempt settled,not that the filesystem lock was removed. Logger path swallows all unlink refusals. No new canonical defect or repair;error/retry/stale-lock ownership remains domain policy.',
  limits: 'Author1/1 strict0/1366,exact candidate pending W4. Controlled Fire is not full DiscoveryFire/Gateway/business effect;state and lock files are native. Injected EACCES is not OS permission change;no dead process/crash/networkFS/cross-process proof. New Scheduler is same-process reconstruction. No automatic cleanup/retention guarantee or whole LIFE/PERSIST acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1098);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 541);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Lock Release Refusal\n\n' + [evidence.covered, evidence.interpretation, evidence.limits,
  '1099 runs/542 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report, classification: evidence.status });
append('coordination-requests.jsonl', { request_id: 'W5-AO-LOCK-RELEASE-REFUSAL-20261025', status: evidence.status, report,
  independent_review: 'PENDING_W4', owner_disposition: 'LOCK_UNLINK_FAILURE_REPORTING_RETRY_AND_RESIDUAL_RECOVERY_POLICY_OPEN', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_lock_release_refusal_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', { id: 'W5-AO-LOCK-RELEASE-REFUSAL-20261025', report, production: [], runs: 1099, coordination: 542, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native lock unlink EACCES1/1 strict0/1366:stop waits attempt then fulfills,tick fired/completed state retained,residual lock blocks cold Scheduler twice;policy open.1099 runs/542 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1099, coordination: 542, linked, captured_inputs: files.length }));
