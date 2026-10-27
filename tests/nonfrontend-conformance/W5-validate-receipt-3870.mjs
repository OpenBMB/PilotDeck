import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = file => readFileSync(file, 'utf8'), rows = file => read(file).trimEnd().split('\n').map(JSON.parse);
const peerFile = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/residual-flush-review-2146.json');
const peer = JSON.parse(read(peerFile)); assert.equal(peer.runs.length, 2);
for (const run of peer.runs) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.captured_drift, []); assert.deepEqual(run.final_current_drift, []);
  for (const p of run.preservation) { assert.ok(readFileSync(p.source).equals(readFileSync(p.copy))); assert.equal(statSync(p.source).mtimeMs, p.mtime_ms); }
  for (const a of run.passing_anchors) assert.equal(read(run.log).split('\n')[a.line - 1], a.text);
  const manifest = JSON.parse(read(join(run.author_root, 'candidate.json')));
  for (const file of manifest.files) assert.ok(readFileSync(join(run.snapshot, file)).equals(readFileSync(join(run.author_root, file))), file);
}
const runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl')), queue = rows(join(base, 'coordination-requests.jsonl'));
assert.equal(runs.length, 651); assert.equal(new Set(runs.map(r => r.run_id)).size, 651);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531); assert.ok(clauses.every(r => r.whole_clause_pass !== true));
assert.equal(queue.length, 167);
const index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl')); assert.equal(index.length, 177);
assert.equal(index.reduce((n, r) => n + r.subrequirements.length, 0), 531);
for (const row of index) for (const sub of row.subrequirements) for (const evidence of sub.existing_evidence) assert.ok(existsSync(evidence.artifact));
const scripts = ['W5-run-minimal-3300.mjs', 'W5-focused-types-3810.mjs', 'W5-review-frozen-3820.mjs', 'W5-bind-checkpoint-3830.mjs',
  'W5-bind-support-semantics-3850.mjs', 'W5-reconcile-workflow-core-3860.mjs', 'W5-validate-receipt-3870.mjs'];
for (const script of scripts) execFileSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', script)], { encoding: 'utf8' });
for (const file of ['checkpoint-3830.jsonl', 'support-semantics-3850.jsonl', 'workflow-core-disposition-3860.jsonl']) rows(join(base, 'reviews', file));
const newRuns = runs.slice(-7); assert.equal(newRuns.filter(r => r.exit_code === 1).length, 2);
for (const run of newRuns) { assert.ok(existsSync(run.candidate)); assert.ok(existsSync(run.artifact)); assert.deepEqual(run.drift, []); }
const httpBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const runtimeFiles = ['src/composition/HttpModuleClient.ts', 'src/agent/modules/protocol.ts', 'src/agent/runtime/observation/RuntimeObservation.ts', 'src/composition/catchLogging.ts'];
const reused = [];
for (const [candidate, fixture, log, names] of [
  ['repair26', 'tests/nonfrontend-conformance/W6-remediation-http-reentry.spec.ts', 'http-reentry26.log',
    ['HTTP cold callers and explicit manifest coalescing retain independent cancellation and one mutation', 'HTTP body parse and correlation failures retain mutation uncertainty without resubmission']],
  ['repair04', 'tests/full-protocol-acceptance/E-state-matrix.spec.ts', 'http-state04.log',
    ['E-H01/H02 real HTTP abort and postwrite disconnect never resend a mutation', 'E-H01 one deadline includes actual HTTP discovery and unfinished response body', 'E-H03 real old-version or missing-method manifest rejects without POST']],
]) {
  for (const file of [...runtimeFiles, fixture]) assert.ok(readFileSync(join(httpBase, candidate, file)).equals(readFileSync(join(cwd, file))), file);
  const lines = read(join(httpBase, log)).split('\n');
  for (const name of names) assert.ok(lines.some(l => /^ok \d+ - /.test(l) && l.endsWith(name)));
  reused.push({ candidate, files: [...runtimeFiles, fixture], artifact: join(httpBase, log), names, execution: 'SOURCE_AND_LOG_REUSE_ONLY_NOT_RERUN' });
}
let patch = '*** Begin Patch\n';
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
const receipt = { id: 'W5-3870-R48-RECEIPT-AND-VALIDATION', peer_report: peerFile, independent_status: peer.status,
  boundaries: peer.dispositions, peer_runs: peer.runs.map(r => ({ id: r.id, log: r.log, counts: r.counts, preservation_entries: r.preservation.length })),
  preservation_rechecked: true, frozen_source_correspondence_rechecked: true, no_peer_rerun: true,
  author_old_pending_status: 'Historical3700/3730 waiting-review labels superseded only for exact R48 bounded scenes',
  remaining: 'Dead-owner recovery policy,phase-event commit/advisory/query-gap obligations,durable query,physical release and topology decision remain open',
  http_old_evidence_reuse: reused, validation: { unique_runs: 651, clauses: 531, queue_before: 167, parents: 177, requirements: 531,
    detail_reconciled_parents: 18, remaining_parent_reconciliations: 159, syntax_checks: scripts, new_reds: 2,
    selected_w5_names: 345, bounded_w6_repair_groups: 63, new_independent_characterizations: 2, provider_sends: 10 },
  workflow_repair_review: 'W5-3830-WORKFLOW-SURFACE-REPAIR queued locally for W4,no cross-chat send',
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, goal_complete: false };
add(join(base, 'reviews/receipt-validation-3870.json'), JSON.stringify(receipt, null, 2));
add(join(base, 'reviews/receipt-validation-3870.md'), `# W5 Receipt And Validation3870

W4 R48 residual-flush2146 received read-only:3700-b and3730-a each independently1/1. Exact TAP anchors,author/frozen source correspondence and13 total preservation entries checked against originals and mtimes. Old pending labels are superseded for these exact scopes.3700 remains dead-owner lock_busy/no replay,not recovery;3730 confirms held/refused flush gap while business receipts remain stable,not durable delivery.3620 semantic/history gap stays open under3830 concrete owner/action report. No R48 behavior rerun or other-owner write.

W6 HTTP745 review supplements reused original26 two HTTP names and original04 three HTTP names. Current HttpModuleClient/protocol/RuntimeObservation/catchLogging and selected fixture bytes equal those saved candidates;logs contain exact passing names. No old behavior rerun,unrelated reentry assertion acceptance or whole dependency closure claim. Frozen740/745 independent W5 each1/1 are registered3830;author typechecks741/746 provenance only.

651 unique W5 runs,531 unique clauses,no whole_clause_pass=true.177 parent/531 exact requirement index retained;all original2199 indexed artifact references resolve. Seven new scripts syntax pass;new structured reports parse. Original3790 command red and3810 declaration red remain separate. Current strict sole-root diagnostics0 for3790/3800/3810/3840. No broad suite,build,dependency change or real provider resend. Only authorized production change this segment:WorkflowRun provided pause/resume declaration;W4 local review pending. Original1930 four-method assertion is historical,not current acceptance.

18 priority parents now reconciled in detail(12 automation+6 Workflow),159 remain for exact matching;support30 semantics are explicit,not an accounting redo. New run count does not define completion. Dead-owner recovery,writer topology(user decision pending),durable query/event-loss,physical release,peer/environment/shared-contract obligations retained. Windows USER_EXCLUDED_NOT_TESTED. Goal ACTIVE;all invoked test/type/download processes terminal.
`);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: receipt.id, status: peer.status, report: 'reviews/receipt-validation-3870.md',
  source_requests: peer.requests, remaining: receipt.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
const summaryFile = join(base, 'reviews/remaining-disposition-summary-3720.json'), before = read(summaryFile).trimEnd(), summary = JSON.parse(before);
for (const group of summary.groups) {
  if (group.id === 'AUTOMATION-FLUSH-ONLY') group.followup_3870 = { status: peer.dispositions['3730'], report: 'W5/remediation/reviews/receipt-validation-3870.md', remaining: 'Durable backend/native phase append semantics remain separate' };
  if (group.id === 'WORKFLOW-MANIFEST-SURFACE') group.followup_3830 = { status: 'AUTHORIZED_BOUNDED_REPAIR_PENDING_W4', report: 'W5/remediation/reviews/checkpoint-3830.md', declaration: 'Original four plus pause/resume;no wire endpoint' };
  if (group.id === 'NATIVE-EVENT-LOSS') group.followup_3830 = { status: 'PROTOCOL_DECLARATION_AND_QUERY_GAP_IMPLEMENTATION_REQUIRED', report: 'W5/remediation/reviews/checkpoint-3830.md' };
  if (group.id === 'AO-DEAD-OWNER-LOCK') group.followup_3870 = { status: peer.dispositions['3700'], remaining: 'Recovery policy not accepted', report: 'W5/remediation/reviews/receipt-validation-3870.md' };
  if (group.id === 'SUPPORT-SEMANTICS') group.followup_3850 = { status: 'THIRTY_NAMED_FILES_CONSUMER_SEMANTICS_RECONCILED_WITH_OWNER_DIFFERENCES', report: 'W5/remediation/reviews/support-semantics-3850.md' };
}
summary.workflow_core_3860 = { parents: 6, exact_requirements: 18, report: 'W5/remediation/reviews/workflow-core-disposition-3860.md' };
summary.next_priority = ['Exact matching remaining159 parents using named evidence first', 'Resolve Workflow persistence/observation specific local gaps when missing assertion found', 'Continue stable nonauthor W6 review on explicit frozen candidates;avoid QQ/current mutations'];
replace(summaryFile, before, JSON.stringify(summary, null, 2));
append(join(base, 'changes.jsonl'), [{ id: receipt.id, production: [], new_runs: [], peer_runs_received: ['R48-3700', 'R48-3730'],
  w5_runs: 651, clauses: 531, queue_rows: 168, detail_reconciled_parents: 18, selected_w5_names: 345, bounded_w6_repair_groups: 63,
  report: 'reviews/receipt-validation-3870.md', whole_clause_pass: false }]);
const update = 'Checkpoint3870:R48 independent3700/3730 each1/1 received;exact logs/frozen source and13 preservation entries checked,no rerun.Only selected refusal/flush-gap scope accepted;recovery/event-loss/durable/physical obligations remain.3830 authorized Workflow declaration red->green/types0/208 queued W4;3850 support30 per-file semantics/18 profile parse;3860 six Workflow parents plus3770 twelve automation=18 detailed/159 remain.651 unique runs/531 clauses/168 queue,345 W5 names/63 repairedW6 groups/provider10. Goal ACTIVE;all current processes terminal.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const file = join(base, name), h = read(file).split('\n')[0]; replace(file, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(receipt.validation));
