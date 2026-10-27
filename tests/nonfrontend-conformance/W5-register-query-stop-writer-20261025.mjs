import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifacts, 'W5/cron-query-stop-20261025/receipt.json'), run = JSON.parse(read(receipt));
assert.equal(run.exit_code, 0); assert.equal(run.signal, null); assert.deepEqual(run.drift, []);
assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.focused_types.diagnostics, 0); assert.equal(run.focused_types.sources, 1358);
const candidate = JSON.parse(read(run.candidate));
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
const frozenRoot = join(artifacts, 'W5/cron-live-owner-20261024/candidate-v3');
const stableFiles = ['src/cron/storage/CronTaskExecutionLock.ts', 'src/cron/storage/CronTaskStore.ts',
  'src/cron/runtime/CronProjectStorageProvider.ts', 'src/cron/storage/CronStoreLock.ts', 'src/cron/storage/CronStoreMigration.ts',
  'tests/nonfrontend-conformance/W5-cron-multiwriter.spec.ts', 'tests/nonfrontend-conformance/W5-cron-live-owner.spec.ts'];
const comparisons = stableFiles.map(file => ({ file, frozen: join(frozenRoot, file),
  current_equal: readFileSync(join(cwd, file)).equals(readFileSync(join(frozenRoot, file))) }));
assert.ok(comparisons.every(row => row.current_equal));
function method(root, file, name) {
  const sf = ts.createSourceFile(file, read(join(root, file)), ts.ScriptTarget.Latest, true);
  const found = [];
  function visit(node) {
    if (ts.isMethodDeclaration(node) && node.name.getText(sf) === name) found.push(node);
    node.forEachChild(visit);
  }
  visit(sf); assert.equal(found.length, 1); return found[0].getText(sf);
}
const runtime = 'src/cron/runtime/CronRuntime.ts';
const methods = ['updateTaskInternal', 'migrateLegacyTaskSessions', 'recoverInterruptedRuns', 'withTaskExecutionLock']
  .map(name => ({ file: runtime, name, current_equal: method(cwd, runtime, name) === method(frozenRoot, runtime, name) }));
assert.ok(methods.every(row => row.current_equal));
const independent = ['cron-multiwriter-review-1446.json', 'cron-live-owner-review-1636.json', 'followup-stable-review-1847.json']
  .map(file => {
    const path = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5', file);
    const review = JSON.parse(read(path)); assert.equal(review.exit_code ?? 0, 0);
    const nativeReceipt = JSON.parse(read(review.receipt));
    return { review: path, receipt: review.receipt, id: review.id, independent_counts: review.independent_counts,
      separate_runs: review.separate_runs, native_receipt_keys: Object.keys(nativeReceipt) };
  });
const queryReport = 'reviews/cron-query-stop-20261025.md', writerReport = 'reviews/cron-writer-current-requirement-20261025.md';
let patch = '*** Begin Patch\n';
function add(name, value) {
  const path = join(base, name); assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, values) {
  const path = join(base, name), last = read(path).trimEnd().split('\n').at(-1);
  replace(path, last, last + '\n' + values.map(JSON.stringify).join('\n'));
}
add('reviews/cron-query-stop-20261025.json', JSON.stringify({ status: 'BOUNDED_QUERY_STOP_CHARACTERIZATION_OWNER_POLICY_REQUIRED',
  run: { ...run, receipt }, held_read_drained_by_stop: false,
  after_stop: { runtime: 'QUERY_READS_PERSISTED_HISTORY', manager_scoped: 'REJECTS_DRAINING_STOPPED', manager_global: 'EMPTY_AFTER_RUNTIME_MAP_CLEARED' },
  native_history_bytes_mtime_unchanged: true, gateway_effects: 0, whole_clause_pass: false }, null, 2));
add(queryReport, `# W5 Cron Query And Stop Boundary

BOUNDED_QUERY_STOP_CHARACTERIZATION_OWNER_POLICY_REQUIRED. Native runtime,scoped manager and global manager each cover a held listRuns dependency before the actual native read.3/3 exit0,799 captured inputs drift0,strict0 diagnostics/1358 sources. Receipt:${receipt};pre-free${run.free_bytes_before} bytes. No production edit or new canonical finding.

Each query is admitted and reaches the held history read. Original owner.stop is cached and resolves before release while that public query remains pending. Release delegates the original native read and returns exactly original-run. Runtime subsequent query still reads persisted history. Scoped manager subsequent query rejects draining/stopped before another history read. Global manager subsequent query returns tasks[]/recentRuns[] because its stopped runtime inventory has been cleared. No implicit replay/cancellation is observed. Empty task stores and native complete history are intentional fixture inputs.

Exact native history bytes/mtime remain unchanged throughout;Gateway submit/abort/close effects0. Finally releases and awaits every held query before teardown. This is source-level query admission/drain characterization with a held I/O adapter,not physical filesystem cancellation,atomic cross-project snapshot or a declaration that stop must drain read-only queries. The asymmetry requires owner semantics before becoming a defect. Existing query-refusal and global-partial-query cases remain distinct;they did not hold a query across stop.

Bindings:cron/CALL,cron/LIFE,cron/UNI-06,cron/UNI-07. No provider,wire/HTTP,real pending scheduler run or whole-clause acceptance. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
add('reviews/cron-writer-current-requirement-20261025.json', JSON.stringify({
  status: 'USER_MULTIWRITER_REQUIREMENT_CONFIRMED_BOUNDED_EXISTING_INDEPENDENT_EVIDENCE',
  requirement: 'Multiple independent Gateway/process writers sharing pilotHome/project;expectedRevision protects across processes',
  supersedes_pending_topology_only: 'reviews/cron-writer-contract-3580.md', comparisons, selected_runtime_methods: methods,
  independent, current_whole_runtime_equal: false, repeated_behavior_runs: 0,
  full_multiprocess_goal_accepted: false, production_writes: 0, whole_clause_pass: false }, null, 2));
add(writerReport, `# W5 Confirmed Cron Multiwriter Requirement

USER_MULTIWRITER_REQUIREMENT_CONFIRMED_BOUNDED_EXISTING_INDEPENDENT_EVIDENCE. User explicitly requires multiple independent Gateways/processes writing the same pilotHome/project,with expectedRevision preventing cross-process lost updates. Topology decision is resolved;the old3580 pending-decision statement remains historical and is superseded only on that point. It does not authorize production changes in this continuation.

Existing R57 independent5/5 contains four real-process storage assertions plus one scope control:held writer wins revision0-to1,second gets explicit conflict,then expectedRevision1 succeeds to2;live lock cannot be stolen;SIGKILL before native write releases lock;three mixed writers retain increments/history/event payloads;storage migration waits. R58 independent4/4 separately covers native live-owner startup/stop preservation,one recovery after owner death,legacy-session edit/delete protection,and task-lock held across distinct lifecycle gates. R59 reuses those exact process results and adds separate AO2120 1/1,Cron4420 2/2,schedule4/4. The fifth two-CronFire single-claim author test is still author-only. Original3550 two-success lost-update evidence is preserved,not rerun using its incompatible dual-entry gate.

Current correspondence:all7 selected storage/provider/process-fixture files equal frozen R58 author candidate. Four exact runtime methods updateTaskInternal,migrateLegacyTaskSessions,recoverInterruptedRuns,withTaskExecutionLock also equal. Whole Runtime and Fire files differ:pending-capacity counting,owned create/stop commands,telemetry containment and query-input capture are later separately tested repairs. No all-current dependency equality or unexecuted cross-process green follows from selected method equality. Current CR13 stop-failure cleanup0/2 remains open and must preserve other live writers.

Native root-scoped SQLite BEGIN IMMEDIATE wraps the task read/revision callback/write;callback conflict decision executes under that cross-process lock. Root realpath aliases share ownership;task execution lock remains separate and precedes root mutation. JSON files are not a SQLite transaction. Evidence supports upgraded writers on one host/local filesystem only. Mixed old writers,cross-host/networkFS,power-loss/arbitrary publication crash,multi-file atomicity,all full Gateways and physical provider profiles remain unaccepted. Windows USER_EXCLUDED_NOT_TESTED. No requirement for those extra topologies is invented from the user's process requirement.

No new writer test,production/W6 write,external action or cross-chat send. Existing R57/R58/R59 exact receipts were read,not rerun. Original67/1096 unchanged;whole_clause_pass=false;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 863); assert.equal(rows('coordination-requests.jsonl').length, 363);
append('runs.jsonl', [{ ...run, receipt, review_report: queryReport, classification: 'BOUNDED_QUERY_STOP_CHARACTERIZATION_OWNER_POLICY_REQUIRED' }]);
append('coordination-requests.jsonl', [
  { request_id: 'W5-CRON-QUERY-STOP-20261025', report: queryReport, receipt,
    status: 'BOUNDED_QUERY_STOP_CHARACTERIZATION_OWNER_POLICY_REQUIRED', whole_clause_pass: false },
  { request_id: 'W5-CRON-WRITER-CURRENT-REQUIREMENT-20261025', report: writerReport,
    status: 'USER_MULTIWRITER_REQUIREMENT_CONFIRMED_BOUNDED_EXISTING_INDEPENDENT_EVIDENCE',
    topology_decision_pending: false, repeated_behavior_runs: 0, whole_clause_pass: false },
]);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 query/writer checkpoint:Cron held-query stop3/3,799 inputs drift0,strict0/1358;stop does not join selected reads,late runtime/scoped/global query behavior differs,owner policy open. User multiwriter requirement confirmed;R57/R58/R59 reused,7 files+4 runtime methods equal,whole runtime differs.864 runs/365 queue/71 raw defects/531 clauses;original67/1096;CR13current0/2 retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
