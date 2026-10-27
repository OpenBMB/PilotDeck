import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-plan-lifecycle-20261024';
const read = path => readFileSync(path, 'utf8');
const receiptPath = join(root, 'receipt.json'), receipt = JSON.parse(read(receiptPath));
const candidate = JSON.parse(read(receipt.candidate));
assert.equal(receipt.exit_code, 0); assert.equal(receipt.signal, null);
assert.deepEqual(receipt.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []);
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))));
const report = 'reviews/ao-plan-lifecycle-20261024.md';
const record = { id: 'W5-AO-PLAN-LIFECYCLE-20261024', status: 'AUTHOR_EXECUTED_BOUNDED_ASSERTIONS',
  receipt: receiptPath, candidate: receipt.candidate, counts: receipt.counts, source_files: 577,
  focused_types: { root: candidate.tests[0], diagnostics: 0, non_declaration_sources: 17, noEmit: true },
  assertions: [
    'Native missing cycle, empty workspace and no completed plan queue refusals preserve both indexes and have no event/cleanup effects',
    'Native archive commits target cycle/linked plan despite best-effort workspace/state cleanup refusals, preserving another cycle and plan',
    'Failed finalize returns active with completed plan, explicit requeue creates fresh token, completed finalize archives once and duplicate finalize preserves bytes without repeated cleanup',
  ],
  reused: ['reviews/ao-plan-service-repair-20261024.md', 'W5-boundaries.spec.ts archive/upsert original assertion'],
  limits: 'Single-process local filesystem native stores with controlled I/O sinks; no actual workspace apply/removal, concurrent transition/CAS or real gateway apply effect. Original reds and AO26/AO27 pending W4 review unchanged.',
  production_writes: 0, w6_writes: 0, original_denominator: 67, denominators_changed: false,
  parent_acceptance: 0, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-plan-lifecycle-20261024.json'), JSON.stringify(record, null, 2));
add(join(base, report), `# Native Plan Service Lifecycle Boundaries

AUTHOR_EXECUTED_BOUNDED_ASSERTIONS:3/3 exit0,fail0/cancel0/skip0. Frozen577 inputs at ${receipt.candidate};current/candidate byte correspondence and post-run drift0. Receipt ${receiptPath}. Sole explicit test-root TypeScript noEmit check has0 diagnostics and17 non-declaration sources. No production edits for this group.

Existing six-case service repair evidence covers overview/report, queue/finalize success, applying refusal, event refusal/result_unknown and AO26/AO27 admission/error repair. Original archive/upsert concurrency assertion is retained. This successor adds only three missing branch groups and does not rerun those existing greens.

Queue preconditions: missing cycle gives NOT_FOUND, empty workspace gives MISSING_WORKSPACE, ready-only linked plan gives INVALID_STATE. Each refusal preserves both native index byte sequences with zero events/workspace/state actions. Archive: controlled workspace disposal and active-state clear both reject; service still returns archived and cold stores retain archived target cycle/plan. Another cycle and its plan remain equal to their originals. Both cleanup attempts retain exact target arguments; no queued event is emitted. This characterizes existing best-effort policy, not successful physical disposal.

Finalize: failed status returns the applying cycle to active without cleanup or plan archival. Explicit queue retry generates a fresh token/event. Completed finalize then yields applied/archived and one cleanup pair. A later duplicate completed finalize returns applied with both index bytes unchanged, no extra event and no repeated cleanup. No apply business loop or physical workspace change is performed by these sinks.

Bounded to one local process/native filesystem with controlled dependencies. It does not establish concurrent queue/finalize/archive transitions or cross-process cycle CAS;those need a concrete owner contract and separate assertion. Original67/1096 denominators, historical reds and AO26/AO27 W4 exact-review status remain. No W6 writes/cross-chat send;parent acceptance0;whole_clause_pass=false;Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), [{ ...receipt, receipt: receiptPath, review_report: report, focused_types: record.focused_types }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: record.id, status: record.status, report,
  receipt: receiptPath, counts: receipt.counts, production_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.plan_service_20261024) {
    row.plan_service_20261024.lifecycle_successor = { report, receipt: receiptPath, counts: '3/3 exit0',
      assertion_scope: record.assertions, limits: record.limits, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const runs = read(join(base, 'runs.jsonl')).trimEnd().split('\n').length + 1;
const queue = read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length + 1;
const checkpoint = `2026-10-24 plan-lifecycle checkpoint:native queue refusal/archive best-effort/finalize explicit-retry and duplicate-completion3/3 exit0;577 frozen inputs drift0;sole-root types0 diagnostics/17 non-declaration sources. No new production edit. W6 original-permission1/1 and three-source-delta independent reports registered;historical ENOTEMPTY NOT_REPRODUCED,whole U02 open. ${runs} run rows/${queue} queue rows/67 raw defect rows/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false.`;
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ counts: receipt.counts, runs, queue }));
