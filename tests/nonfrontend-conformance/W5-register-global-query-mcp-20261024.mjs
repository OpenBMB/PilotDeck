import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = path => readFileSync(path, 'utf8');
const runs = ['', '-b'].map((suffix, index) => {
  const root = join(artifacts, 'W5/cron-global-query-input-20261024' + suffix);
  const r = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(r.exit_code, index === 0 ? 1 : 0); assert.equal(r.signal, null); assert.deepEqual(r.drift, []);
  assert.deepEqual(r.counts, { tests: 2, pass: index === 0 ? 0 : 2, fail: index === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.equal(r.focused_types.diagnostics, 0);
  const manifest = JSON.parse(read(r.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(r.cwd, file))));
  assert.deepEqual(drift, index === 0 ? ['tests/nonfrontend-conformance/W5-cron-global-query-input-20261024.spec.ts'] : []);
  return { ...r, run_id: r.run_id + (index === 0 ? '-fixture-a' : '-b'), original_receipt_run_id: r.run_id,
    receipt: join(root, 'receipt.json'), current_drift_at_registration: drift,
    classification: index === 0 ? 'RETAINED_FIXTURE_WRONG_HISTORICAL_ORDER_EXPECTATION' : 'AUTHOR_EXECUTED_BOUNDED_GLOBAL_QUERY_INPUT',
    review_report: 'reviews/cron-global-query-input-20261024.md' };
});
const globalReport = 'reviews/cron-global-query-input-20261024.md';
const privateRoot = join(artifacts, 'W5/private-review-5000/defect-review-1209-candidate');
const authorRoot = join(artifacts, 'W6/remediation/repair03');
const files = ['src/cli/SessionMcpRuntimeBundle.ts', 'src/cli/GatewaySessionResourceLeaseBundle.ts',
  'src/mcp/runtime/SessionMcpRuntimeRegistry.ts', 'tests/nonfrontend-conformance/W6-remediation-mcp-assembly-boundaries.spec.mjs'];
const comparisons = files.map(file => ({ file,
  author_frozen: join(authorRoot, file), independent_frozen: join(privateRoot, file),
  current_equals_author: readFileSync(join(cwd, file)).equals(readFileSync(join(authorRoot, file))),
  current_equals_independent: readFileSync(join(cwd, file)).equals(readFileSync(join(privateRoot, file))) }));
assert.deepEqual(comparisons.map(row => row.current_equals_author), [true, true, false, true]);
assert.deepEqual(comparisons.map(row => row.current_equals_independent), [true, true, false, true]);
const names = ['W6 sequential MCP capacity refuses a second runtime before construction',
  'W6 concurrent MCP preparations reserve capacity before awaiting preparation',
  'W6 registration refusal releases the constructed MCP runtime',
  'W6 shared lease admission failure preserves its cleanup rejection',
  'W6 registered runtime admission failure preserves its failed stop ownership'];
const logPath = join(artifacts, 'W5/private-review-5000/defect-review-1209-final-node.log');
const log = read(logPath);
for (const name of names) assert.ok(log.split('\n').some(line => line.startsWith('ok ') && line.endsWith(' - ' + name)), name);
assert.ok(log.includes('# tests 35') && log.includes('# pass 35') && log.includes('# fail 0'));
const mcpReport = 'reviews/w6-stable-mcp-reuse-20261024.md';
const sourceReview = { id: 'W5-W6-STABLE-MCP-REUSE-20261024',
  status: 'INDEPENDENT_BOUNDED_SOURCE_AND_EXACT_RECEIPT_REUSE', report: mcpReport,
  findings: ['W6-CLI-05', 'W6-CLI-06', 'W6-CLI-07'], comparisons, exact_named_assertions: names,
  reused_log: logPath, reused_runner: { exit: 0, tests: 35, pass: 35, fail: 0 },
  earlier_independent_report: 'reviews/W6/mcp-0503.md',
  registry_delta: 'disposeEntries marks disposed only after all cleanup succeeds; on original failure state remains draining. Entry retention and rejected stop/release promise caching unchanged. No claim that failed cleanup becomes retryable or physically released.',
  semantic_review: [
    'WeakMap reservation is incremented before awaited preparation;registry.size plus pendingReservations gates construction. releaseReservation is idempotent and runs after registration and in finally.',
    'Registration refusal awaits original runtime.stop through rollbackAdmission;no returned registration owns that runtime. Resource admission refusal disposes the exact registration.',
    'rollbackAdmission preserves original admission and exact cleanup rejection in AggregateError with result_unknown. Registry deletes entries only after successful stop;failed cleanup retains size and cached rejection.',
    'Shared lease admission rollback uses exact acquired release and does not proceed to tool/runtime construction. Fixture counts one release before its own cleanup.'
  ],
  limits: 'Five named old1209 built-output assertions reused only;current selected source/fixture match except explicit registry delta. No fresh behavior or current dist/full closure equivalence,registry failed-state assertion,real MCP process/network or physical release. Successful sequential capacity uses explicit strict readiness fixture. Current failed dispose state is source-reviewed only.',
  new_behavior_runs: 0, production_writes: 0, w6_writes: 0, cross_chat_message_sent: false,
  original_reds_preserved: true, parent_acceptance: 0, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-global-query-input-20261024.json'), JSON.stringify({ runs,
  reuse: '1470 existing exact ordering/cold-query receipt;not rerun. Its append-tail expected run2 is historical,not the current Infinity path.',
  new_scope: 'Caller mutation during first native task read of global two-project query;selection and limit isolated.',
  coverage: 'Both projects native history reads receive Infinity;original global limit1 retains run9 despite caller limit0/projectKey mutation and optional includeHistory false. History bytes/mtime unchanged,Gateway effects0,manager stop settled.',
  limits: 'No concurrent history mutation,atomic cross-project snapshot,startup discovery,remote Gateway query or whole clause acceptance.',
  new_defects: [], production_writes: 0, original_issue_denominator: 67, original_accounting_denominator: 1096,
  whole_clause_pass: false }, null, 2));
add(join(base, globalReport), `# Global Query Admission Snapshot

Final bounded group2/2 exit0/cancel0/skip0 at ${runs[1].receipt}. Frozen809 inputs drift0,sole-root strict0 diagnostics/1358 sources. No production edits or new finding. Original67/1096 unchanged,whole_clause_pass=false.

Reuse first:1470 already proves historical native two-project append-tail ordering,cold queries and no effects. Its original run2 result is candidate-specific. Current Manager reads each project history with Infinity before global timestamp sort. The first new fixture mistakenly copied historical run2 and fails0/2 at ${runs[0].receipt};actual run9 demonstrates that mistake,not a product defect. Only expected run ID changed for the successor;both frozen logs remain. Raw receipts share a run_id;ledger entries use explicit fixture-a/b suffixes while preserving original_receipt_run_id and immutable receipts.

Two new missing-boundary assertions hold the first real native task read,then mutate caller limit1->0 and projectKey undefined->second-project. Selection case also changes includeHistory true->false;isolated-limit case leaves it true. Both return run9,not empty or omitted history. Wrappers delegate actual original native listRuns and observe Infinity for both projects. History bytes/mtime remain unchanged and no submit/abort/close effect occurs through completed stop. No synthetic run records are returned by wrappers.

This extends CR24's scoped6/6 successor to the global branch without a production change. No claim of atomic multi-project snapshot under concurrent writes,native startup discovery,remote Gateway input aliasing,power-loss or independent W4 acceptance. Windows USER_EXCLUDED_NOT_TESTED. The historical1470 assertion itself was not rerun or rewritten.
`);
add(join(base, 'reviews/w6-stable-mcp-reuse-20261024.json'), JSON.stringify(sourceReview, null, 2));
add(join(base, mcpReport), `# Stable MCP Original Defect Reuse

W5 independently source-reviewed retained W6-CLI-05/06/07 and reused five exact original repair assertions from the preserved1209 private35/35 exit0 log ${logPath};no new behavior run. Earlier W5 independent5/5 receipt is separately in reviews/W6/mcp-0503.md. Original assembly-race and registered-rollback reds remain historical. No W6 writes,production edits or parent acceptance.

Current SessionMcpRuntimeBundle,GatewaySessionResourceLeaseBundle and original five-case fixture equal both repair03 and W5 private1209. Capacity checks registry.size plus shared WeakMap pending preparations before await;reservation transfers after successful registration and releases idempotently in finally. Registration refusal awaits constructed runtime.stop. Admission rollback preserves exact primary/cleanup failures in AggregateError/result_unknown;failed registered cleanup retains entry size1 and rejected original stop/release promise. The five named raw passes were checked directly.

Dependency delta is explicit:current SessionMcpRuntimeRegistry differs from both frozen copies. disposeEntries now marks disposed only on successful all-settled cleanup;failure remains draining. It retains entries and cached failure exactly as before. This is more accurate source state after failure,but does not supply retryability or confirmed physical release. Existing five-case fixture asserts failed ownership size1,not this global failure-state delta. No current dist/build/whole dependency equality or fresh registry-failure behavioral assertion is inferred from old35/35. Current successful disposal still transitions disposed;late registration refuses for draining/disposed.

Five reused names:sequential capacity before construction;concurrent preparation reserves capacity;registration refusal releases construction;shared lease admission preserves cleanup rejection;registered admission preserves failed stop ownership. Fixture runtimes are controlled local objects with no MCP command execution. No server/process/network/provider activation or Session authority acceptance. Source/fixture equality is scoped evidence only. Parent acceptance0,whole_clause_pass=false,Windows USER_EXCLUDED_NOT_TESTED. Saved channel receipts elsewhere remain historical internal bindings,not platform ack.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-CR24-GLOBAL-QUERY-20261024', report: globalReport, receipt: runs[1].receipt,
    status: 'AUTHOR_BOUNDED_EVIDENCE_W4_REVIEW_PENDING', request: 'Review global branch successor alongside existing scoped CR24 repair;retain initial wrong-expectation fixture red.', whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: sourceReview.id, report: mcpReport, status: sourceReview.status,
    request: 'Consume five original named1209 passes with explicit registry dependency delta;no current full-closure or failure-state behavior acceptance.', whole_clause_pass: false, cross_chat_message_sent: false }
]);
const defects = join(base, 'defects.jsonl');
for (const line of read(defects).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.id === 'W5-CR-24') { row.global_query_successor_20261024 = { report: globalReport, receipt: runs[1].receipt,
    counts: '2/2 exit0', focused_types: runs[1].focused_types, whole_clause_pass: false }; replace(defects, line, JSON.stringify(row)); }
}
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.query_queue_20261024 && row.subrequirement_id.startsWith('cron/')) {
    row.global_query_successor_20261024 = { report: globalReport, receipt: runs[1].receipt,
      counts: '2/2 exit0', whole_clause_pass: false }; replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 global-query/MCP checkpoint:new native Cron global mutable-input selection/limit2/2,809 frozen inputs drift0 strict0/1358;initial historical-order expectation0/2 retained as fixture failure. W6 CLI05/06/07 five exact1209 named passes reused with explicit registry disposed-on-success delta;no new W6 behavior or writes.836 runs/342 queue/71 raw defects/531 clauses;original67/1096 unchanged;AO30 contract pending;W4 repair review pending;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
