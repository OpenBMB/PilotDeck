import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'r2300-pt01-repair-a');
if (existsSync(root)) assert.deepEqual(readdirSync(root), []); else mkdirSync(root);
const read = file => readFileSync(file, 'utf8');
const jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl'));
const runIds = ['W5-0503-plan-todo-refresh-order-b', 'W5-0503-plan-todo-generation-a', 'W5-0503-plan-todo-host-original-a'];
const captureRelations = [];
const selected = runIds.map(id => { const run = runs.find(row => row.run_id === id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  const candidate = JSON.parse(read(run.candidate));
  const currentDrift = candidate.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))));
  for (const file of ['src/agent/modules/capability/hostPlanTodoPort.ts', 'src/agent/modules/capability/hostPlanTodoModuleHandler.ts', ...candidate.tests]) {
    assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  }
  captureRelations.push({ run_id: id, files: candidate.files.length, current_drift: currentDrift });
  return run; });
assert.deepEqual(selected.map(run => run.passing.length), [2, 5, 2]);
const typeDiagnostics = join(selected[1].cwd, 'type-diagnostics.log'); assert.equal(read(typeDiagnostics), '');
const scopes = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'].map(owner => {
  const path = join(cwd, 'docs/plan/nonfrontend-conformance/remediation/' + owner + '-scope.json');
  return { owner, path, value: existsSync(path) ? read(path) : '' };
});
const sources = ['src/agent/modules/capability/hostPlanTodoPort.ts', 'src/agent/modules/capability/hostPlanTodoModuleHandler.ts'];
for (const source of sources) assert.deepEqual(scopes.filter(scope => scope.value.includes('"' + source + '"')).map(scope => scope.owner), ['W5']);
const ownership = { correction: 'User14:04 authoritative owner correction; both files uniquely W5 in Wn-scope.json. Prior W3 request was a W5 attribution error, not an implementation blocker.',
  files: sources, owner: 'W5', authorization: 'Existing R4 repair authority reaffirmed14:04', historical_request_retained: 'W5-PT01-1334-HOST-CACHE-REPAIR' };
const red = runs.find(row => row.run_id === 'W5-0503-plan-todo-refresh-order-a'); assert.equal(red.exit_code, 1);
assert.ok(red.failing.some(line => line.includes('late original refresh')));
const historicalFiles = [red.artifact, red.candidate,
  join(red.cwd, 'tests/nonfrontend-conformance/W5-plan-todo-refresh-order-1560.spec.ts'),
  ...sources.map(source => join(red.cwd, source))];
const preserved = historicalFiles.map((original, index) => {
  const copy = join(root, 'preserved-' + index), mtime = statSync(original).mtimeMs; copyFileSync(original, copy);
  return { original, copy, mtime };
});
const originalTest = 'tests/nonfrontend-conformance/W5-plan-todo-refresh-order-1560.spec.ts';
assert.ok(readFileSync(join(cwd, originalTest)).equals(readFileSync(join(red.cwd, originalTest))));
const entry = { id: 'W5-2300-pt01-repair', defect_id: 'W5-PT-01', status: 'FIXED_PENDING_REVIEW', owner: 'W5', ownership,
  production: ['src/agent/modules/capability/hostPlanTodoPort.ts'],
  read_only_context: ['src/agent/modules/capability/hostPlanTodoModuleHandler.ts', 'src/plan-todo/runtime/NativePlanTodoRuntime.ts'],
  first_red: red.run_id, preserved, capture_relations: captureRelations,
  runs: selected.map(run => ({ run_id: run.run_id, cwd: run.cwd, artifact: run.artifact, candidate: run.candidate, passing: run.passing })),
  assertions: selected.flatMap(run => run.passing.map(line => line.replace(/^ok \d+ - /, ''))),
  clauses: ['plan-todo/CALL/BEHAVIOR', 'plan-todo/LIFE/BEHAVIOR', 'plan-todo/PROJECTION/BEHAVIOR', 'plan-todo/UNI-04/BEHAVIOR', 'plan-todo/UNI-07/BEHAVIOR'],
  covered: 'Per-session last-published validated request sequence prevents old initialize/refresh/mutation responses overwriting newer completed projections. Pending/failed/invalid newer calls do not suppress earlier valid responses. Each caller still receives its own returned snapshot-derived todo result or exact transport Error/undefined, module error message/code or parser rejection. Original native handler/JSONL authority and cross-session publication isolation unchanged.',
  remaining: 'Client admission sequence only, not durable host revision or cross-process linearizability. Host may execute concurrent operations in a different order; no new protocol/version/retry/timeout/cancellation guarantee. No real sidecar socket or full AgentLoop exploit. All checks are author evidence pending independent W4 review.',
  type_diagnostics: typeDiagnostics, focused_current_dependency_diagnostics: 0,
  report: 'reviews/pt01-repair-2300.md', artifact_root: root, whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false, independent_review: 'W4_REVIEW_REQUESTED_2300' };
writeFileSync(join(root, 'candidate-receipt.json'), JSON.stringify(entry, null, 2) + '\n');
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/pt01-repair-2300.jsonl'), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 PT01 Repair And Ownership Correction 2300\n\n'
  + ownership.correction + ' Historical W5-PT01-1334-HOST-CACHE-REPAIR and older W3-owner prose are retained and superseded by this correction. No W3 work or cross-owner edit is needed.\n\n'
  + 'Only hostPlanTodoPort.ts changes. Each admitted request receives the existing monotonic request sequence; publication records the greatest successfully validated response sequence separately for each session. Older responses retain original caller resolution/rejection but cannot replace a newer cache. Host module handler and NativePlanTodoRuntime are unchanged.\n\n'
  + 'Unchanged original1560 counterexample and identity control2/2; focused generation5/5; unchanged original host port regression2/2. Current focused tests and imported dependencies type diagnostics0. '
  + entry.covered + '\n\n' + entry.remaining + '\n\n'
  + 'Original first red log/candidate/test/owner sources retain preserved byte copies and original mtimes. Captured/current relations are explicit in companion JSONL; later shared GatewayUserDialogChannel drift caused the initial binder equality check to stop before writes, and is excluded from current complete closure. PT01 sources/original tests remain equal. One repaired original first-red name plus five generation names and two original host names extend256 to264 selected greens; no catalog2280/2290 recount yet. Historical41 first-red assertions/31 findings unchanged. PT01 becomes FIXED_PENDING_REVIEW, zero OPEN_CONFIRMED findings; this is not independent acceptance. Eight2240 repairs remain formally assigned to W4 and author24/24 is unchanged. W4 request W5-2300-W4-PT01-REPAIR supplies three frozen closures and original red. W6 production repair575/578 queued after this known repair;554/544 not repeated. Goal active.\n');
const defectPath = join(base, 'defects.jsonl');
for (const before of read(defectPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.id !== 'W5-PT-01') continue;
  assert.equal(row.status, 'OPEN_CONFIRMED'); row.status = 'FIXED_PENDING_REVIEW';
  row.ownership_correction_2300 = ownership; row.repair_evidence_2300 = entry;
  row.independent_review = entry.independent_review; replace(defectPath, before, JSON.stringify(row));
}
const clausePath = join(base, 'clauses.jsonl'); let bound = 0;
for (const before of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue; bound++;
  row.pt01_repair_2300 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausePath, before, JSON.stringify(row));
}
assert.equal(bound, entry.clauses.length);
const coordination = join(base, 'coordination-requests.jsonl'), last = read(coordination).trimEnd().split('\n').at(-1);
replace(coordination, last, last + '\n' + [
  { request_id: 'W5-2300-PT01-OWNERSHIP-CORRECTION', status: 'CORRECTED', supersedes: ownership.historical_request_retained,
    ownership, historical_record_preserved: true, cross_chat_message_sent: false },
  { request_id: 'W5-2300-W4-PT01-REPAIR', status: 'EVIDENCE_READY_PENDING_W4_REVIEW', owner: 'W4', defect: 'W5-PT-01',
    report: entry.report, evidence: 'reviews/pt01-repair-2300.jsonl', candidate: root,
    run_ids: runIds, required_review: 'Rerun unchanged1560 and focused generation/original host tests against frozen closures; inspect session isolation, validation-only publication and exact original error/caller return semantics.',
    cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: 'W5-2300-W6-575-578-QUEUE', status: 'QUEUED_AFTER_KNOWN_REPAIR',
    source_requests: ['W6-MODULE-UNKNOWN-SOP-PUBLICATION-575', 'W6-SPREADSHEET-PUBLICATION-FACETS-578'],
    instruction: 'User14:04 authorizes W5 serial independent review; do not repeat554/544. No author self acceptance.', cross_chat_message_sent: false },
].map(JSON.stringify).join('\n'));
const update = 'Checkpoint2300: PT01 repaired in W5-owned hostPlanTodoPort.ts after14:04 scope correction; prior W3 owner request/prose retained as superseded attribution error. Original1560 unchanged2/2, generation5/5, original host2/2; focused current dependency diagnostics0. Per-session validated response publication fence preserves caller result/errors and native host authority. PT01 FIXED_PENDING_REVIEW; zero OPEN_CONFIRMED, all nine known repairs await W4 (2240 formal dispatch retained;2300 frozen handoff recorded). Selected greens256 to264, historical41 first reds/31 findings/33 bounded W6 groups unchanged. W6 575/578 queued after known repair;554/544 not repeated. Catalog original3/boundaries4 already ran before priority shift, unbound/unrecounted pending checkpoint. Goal active, no whole clause/current full closure/independent repair acceptance.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const changes = join(base, 'changes.jsonl'), lastChange = read(changes).trimEnd().split('\n').at(-1);
replace(changes, lastChange, lastChange + '\n' + JSON.stringify({ id: entry.id, authorization: ownership.authorization,
  production: entry.production, report: entry.report, defect: entry.defect_id, status: entry.status, whole_clause_pass: false }));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
