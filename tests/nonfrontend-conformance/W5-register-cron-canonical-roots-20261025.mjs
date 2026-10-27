import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-canonical-lock-roots-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1093);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 535);
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json'));
assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0); assert.equal(types.diagnostics, 0);
const files = json(run.candidate).files;
const drift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
assert.deepEqual(drift, []);
const measured = JSON.parse(read(run.artifact).split('\n').find(line => line.startsWith('# {"canonicalAliasSerialized":')).slice(2));
assert.equal(measured.nativeWrites, 3);
assert.deepEqual(measured.order, ['original-enter', 'other-enter', 'original-commit', 'alias-enter', 'alias-successor']);
const report = 'reviews/cron-canonical-lock-roots-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_CRON_CANONICAL_ROOT_EXCLUSION', receipt, run, types,
  captured_inputs: files.length, current_drift_at_registration: drift, measured,
  covered: 'Original native withCronStoreLock holds one real directory. A symlink alias callback does not enter or settle while a separate root completes its write. Original release commits,alias reads that commit and rejects with the exact supplied Error;next alias callback succeeds and its write is visible through the original path. Three native writes and exact callback order asserted.',
  interpretation: 'Source mkdir/realpath resolves both aliases to one root before selecting the mutation tail and SQLite database. Behavior proves combined native exclusion and successor progress for this alias schedule;it does not isolate which internal layer provides exclusion. Distinct roots do not share a global writer queue. Existing multi-process CAS/live-owner/timeout/death evidence is reused without rerun;expectedRevision remains mandatory across independent writers.',
  limits: 'Author1/1 strict0/197,exact candidate pending W4 review. Same-process symlink aliases/local SQLite only;not arbitrary path replacement,network filesystems,cross-host exclusion,crash durability or full native CAS compatibility. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Canonical Lock Roots\n\n' + [evidence.covered, evidence.interpretation, evidence.limits,
  '1094 run rows/536 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report, classification: evidence.status });
append('coordination-requests.jsonl', { request_id: 'W5-CRON-CANONICAL-ROOTS-20261025', report, status: evidence.status,
  candidate: run.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['cron/PERSIST/BEHAVIOR', 'cron/UNI-03/BEHAVIOR', 'cron/CODE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_canonical_lock_roots_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', { id: 'W5-CRON-CANONICAL-ROOTS-20261025', report, production: [], runs: 1094, coordination: 536, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron canonical symlink-root exclusion1/1 strict0/197,distinct-root progress and exact refusal successor,native3 writes;multi-process CAS evidence reused.1094 runs/536 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1094, coordination: 536, linked, captured_inputs: files.length }));
