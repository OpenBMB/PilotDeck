import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const out = join(artifacts, 'ao-runtime-event-drain-current-20261025');
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json')), run = json(join(out, 'receipt.json')), types = json(join(out, 'types-receipt.json'));
assert.deepEqual([run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit, run.force_exit], [2, 0, 0, true, false]);
assert.deepEqual(run.drift, []);
assert.deepEqual([types.exit_code, types.sources, types.selectedDiagnostics, types.otherDependencyDiagnostics], [0, 1371, 0, 0]);
assert.equal(manifest.inputs.length, 810);
for (const row of manifest.inputs) assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file);
const measured = read(run.artifact).split('\n').filter(line => line.startsWith('# {')).map(line => JSON.parse(line.slice(2)))
  .filter(row => row.publicRerunBeforePhaseSettlement === true);
assert.equal(measured.length, 2);
for (const row of measured) {
  assert.equal(row.stopHeldBeforeRelease, true); assert.equal(row.stopFulfilled, true);
  assert.equal(row.settledWrites, 6); assert.equal(row.historyOutcome, 'executed');
  assert.equal(row.nativeEvents, row.mode === 'refusal' ? 0 : 6);
}
const report = 'reviews/ao-runtime-event-drain-current-20261025.md';
const evidence = { run, types, measured, selected_current_inputs: manifest.inputs.length,
  prior_timing_scopes: ['W5-0503-query-boundary-n / original0735', 'W5-0503-local-ce / original0805'],
  first_timing_coverage: false,
  dependency_boundary: manifest.dependency_boundary,
  config_revision_helper_applicability: 'No config preload imported;generic frozen manifest sentence is inapplicable.',
  prior_private_dependency_verification: join(artifacts, 'automation-terminal-config-current-20261025', 'verification.json'),
  independent_review: 'PENDING_W4', append_commit_policy_decided: false, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(path, value) {
  assert.ok(!existsSync(path));
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  assert.ok(read(path).includes(before));
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, value, expected) {
  const path = join(base, name), lines = read(path).trimEnd().split('\n'); assert.equal(lines.length, expected);
  replace(path, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(value));
}
add(join(out, 'verification.json'), JSON.stringify(evidence, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), `# AO Runtime Phase-Event Return And Stop Boundary

Frozen author2/2,natural exit0,no force-exit,drift0:${out}/receipt.json. Raw test.log retained. Focused types:selected0/dependency0,1371 sources,exit0.810 recorded selected current inputs compare byte-equal. Private1715-c dependencies remain predecessor provenance with prior separate verification;no all-current dependency or installability acceptance. No config preload appears in the exact test command;the reusable runner's generic config_revision_helper manifest sentence is inapplicable.

Actual public native Runtime.rerunPlan executes the original reused cycle/workspace through execute/report with a controlled successful Gateway facade. All six phase appends are held before reaching native storage:workspace_started,workspace_ready,execution_started,execution_completed,report_started,run_completed. The original public result already returns runId/original-run and error undefined while zero writes have settled and a fresh native event reader is empty. Original state lastRunId/history executed have committed;plan completed_no_report and fallback report_tool_not_invoked remain distinct degraded-report facts. Two original session closes finish,overrides and discovery lock are removed. This is not a report-content/business-success or actual external effect claim.

Calling Runtime.stop then stays pending while the six phase appends remain held;new rerun admission refuses not_ready. Native-success branch releases to six native appends and all six parent identities are read through a fresh native AlwaysOnEventStore. Refusal branch releases six original Error rejections without invoking the native append;all six exact reasons are asserted. Runtime.stop still fulfills after all six attempts settle and no events file/readable event exists. In both branches original history/report bytes remain unchanged. Thus current public rerun return does not join phase append settlement,and stop joins settlement without propagating these consumed append failures.

Earlier original0735 already executes successful held phase append timing,and original0805 already executes public rerun-before-refusal-settlement and stop-drain timing. Existing W5-0503-query-boundary-n9/9 and W5-0503-local-ce4/4 include those exact names;they are reused without rerun. The preceding documentary review overlooked those Runtime bodies when calling timing source-only. This new2/2 is a current selected-source recheck plus explicit fresh event-reader/parent identity/history/report preservation assertions,not first timing coverage or a new repair. Prior standalone3320 and partial-event scopes remain separate.

Whether phase-event commits must affect the public business result,how append gaps are queried,and the native source/retention/watermark policy remain original owner obligations. No loss policy,automatic retry,canonical product defect or implementation repair is inferred from passing characterization. Partial disk append and acknowledged completion framing remain the separate saved public partial-event scene. No crash,physical release,full assembly,AO dead-owner recovery or cross-process original-effect reconciliation acceptance.

Independent W4 review pending.1176 runs/601 coordination/74 raw defects/531 original subrequirements/258 changes;physical clause rows537. Original67/1096/reds retained. W5 tests/documents/artifacts only,no production/W4/W6 edits,subagents,cross-chat/external sends,build,deployment or commit. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0;Windows USER_EXCLUDED_NOT_TESTED;local exhaustion unproved.
`);
append('runs.jsonl', { ...run, review_report: report, focused_type_check: join(out, 'types-receipt.json'),
  classification: 'PUBLIC_RUNTIME_RETURN_PRECEDES_PHASE_APPEND_SETTLEMENT_STOP_DRAINS_SUCCESS_OR_CONSUMED_REFUSAL', production_edits: [] }, 1175);
append('coordination-requests.jsonl', { request_id: run.run_id, report, status: 'AUTHOR_BOUNDED2_PASS_POLICY_UNDECIDED_PENDING_W4',
  receipt: run.receipt, candidate: run.candidate, append_commit_policy_decided: false,
  cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }, 600);
append('changes.jsonl', { change_id: run.run_id, report, runs_added: 1, production_edits: [], whole_clause_pass: false }, 257);
const clausesPath = join(base, 'clauses.jsonl'); let linked = 0;
for (const line of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-02/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  replace(clausesPath, line, JSON.stringify({ ...row, ao_runtime_event_drain_current_20261025: {
    report, receipt: run.receipt, original_remaining_preserved: row.remaining, append_commit_policy_decided: false, whole_clause_pass: false } }));
  linked++;
}
assert.equal(linked, 4);
const previous = join(base, 'reviews/ao-event-settlement-durability-20261025.md'), first = read(previous).split('\n')[0];
replace(previous, first, first + '\n\n2026-10-25 [Runtime event drain](ao-runtime-event-drain-current-20261025.md):current selected-source2/2 rechecks six held success/refusal appends and native readability. Original0735/0805 already executed Runtime return/stop timing;the source-only timing statement below omitted that evidence. New run is not first timing coverage;durability policy remains open.');
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), line = read(path).split('\n')[0];
  replace(path, line, '2026-10-25 native AO Runtime phase drain2/2 natural0,type0/1371:rerun returns before6phase appends,stop waits settlement;refused writes leave native events empty while stop fulfills.1176 runs/601 coordination/74 defects/531 subrequirements/258 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + line);
}
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', maxBuffer: 4 * 1024 ** 2 });
console.log(JSON.stringify({ run_id: run.run_id, passed: 2, clause_attachments: linked, whole_clause_pass: false }));
