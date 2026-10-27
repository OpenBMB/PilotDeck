import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-plan-body-read-20261024';
const read = path => readFileSync(path, 'utf8');
const receiptPath = join(root, 'receipt.json'), receipt = JSON.parse(read(receiptPath));
const candidate = JSON.parse(read(receipt.candidate));
assert.equal(receipt.exit_code, 0); assert.equal(receipt.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(receipt.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))));
const report = 'reviews/ao-plan-body-read-20261024.md';
const record = { id: receipt.run_id, status: 'AUTHOR_EXECUTED_BOUNDED_ASSERTION',
  receipt: receiptPath, candidate: receipt.candidate, counts: receipt.counts, source_files: 577,
  focused_types: { root: candidate.tests[0], diagnostics: 0, sources: 212, noEmit: true },
  assertion: 'Native plan/report missing bodies return empty content;actual directory body reads reject EISDIR without rewriting either index or emitting/cleaning.',
  reused: ['reviews/ao-plan-service-repair-20261024.md missing/malformed index distinction',
    'reviews/ao-plan-lifecycle-20261024.md existing sequential lifecycle controls'],
  limits: 'One macOS native filesystem error type and legal absence;not a permission/path authorization matrix,remote filesystem,whole body failure taxonomy or current AO28 repair.',
  production_writes: 0, w6_writes: 0, whole_clause_pass: false, parent_acceptance: 0,
  original_issue_denominator: 67, denominators_changed: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-plan-body-read-20261024.json'), JSON.stringify(record, null, 2));
add(join(base, report), `# Plan And Report Body Read Boundary

AUTHOR_EXECUTED_BOUNDED_ASSERTION:1/1 exit0/cancel0/skip0. Frozen577 source inputs at ${receipt.candidate},post-run drift0,current/candidate byte-equal. Sole-root strict0 diagnostics/212 sources. Only the new named body-read test ran;existing lifecycle greens and AO28 concurrency red were not rerun.

Existing service evidence distinguishes missing index from malformed JSON. This assertion follows the separate readPlanBody path through actual public getPlansOverview/readReport and native filesystem. A missing relative plan body produces overview content empty;an explicit missing report produces content empty. Replacing the report path with a real directory rejects native EISDIR and leaves original plan-index bytes unchanged. Updating only fixture planFilePath to that directory makes overview reject EISDIR;both original plan/cycle index bytes remain unchanged. Event/workspace/state callbacks remain unused. No stubbed read failure or synthetic thrown code is used.

Only legal missing-body behavior and one real non-ENOENT read failure are covered. No expanded path/permission authorization policy,external filesystem,other OS/error taxonomy or body-write atomicity is claimed. AO26/AO27 pending W4 review and new AO28 queue-admission red remain independent. No production/W6/cross-chat writes;original67/1096 unchanged;parent acceptance0;whole_clause_pass=false;Windows USER_EXCLUDED_NOT_TESTED. Shared dependencies borrowed read-only,bytes not independently frozen.
`);
append(join(base, 'runs.jsonl'), [{ ...receipt, receipt: receiptPath, review_report: report, focused_types: record.focused_types }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: record.id, status: record.status, report,
  receipt: receiptPath, counts: receipt.counts, cross_chat_message_sent: false, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.plan_service_20261024) {
    row.plan_service_20261024.body_read_successor = { report, receipt: receiptPath, counts: '1/1 exit0',
      limits: record.limits, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 body-read checkpoint:native AO overview/report missing-body versus EISDIR1/1,indices unchanged/effects0;577 frozen inputs drift0,strict0/212. Current supplement CR24 Runtime/Manager query selection/limit reds andAO28 concurrent dual-token queue red retained;direct Cron emit refusal1/1 strict0/1357 and W6 SDK03/04+CH02 exact1209 reuse registered,no rerun.828 run rows/335 queue rows/69 raw defect rows/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ counts: receipt.counts, source_files: 577 }));
