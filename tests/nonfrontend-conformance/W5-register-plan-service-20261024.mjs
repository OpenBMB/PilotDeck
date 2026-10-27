import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = path => readFileSync(path, 'utf8'), report = 'reviews/ao-plan-service-20261024.md';
const runs = ['', '-b'].map(suffix => {
  const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-plan-service-20261024' + suffix;
  const receipt = JSON.parse(read(join(root, 'receipt.json'))), log = read(receipt.artifact);
  assert.equal(receipt.exit_code, 1); assert.deepEqual(receipt.counts, { tests: 4, pass: 2, fail: 2, cancelled: 0, skipped: 0 });
  assert.deepEqual(receipt.drift, []);
  for (const [key, value] of Object.entries(receipt.counts)) assert.ok(log.split('\n').includes(`# ${key} ${value}`));
  const manifest = JSON.parse(read(receipt.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))));
  assert.deepEqual(drift, ['tests/nonfrontend-conformance/W5-ao-plan-service-20261024.spec.ts']);
  const oldTest = read(join(receipt.cwd, drift[0])), currentTest = read(join(cwd, drift[0]));
  assert.equal(oldTest.replace("const workspace = { strategy: 'snapshot-copy',", "const workspace = { runId: 'source-run', strategy: 'snapshot-copy' as const,")
    .replace("const workspace = { runId: 'source-run', strategy: 'snapshot-copy',", "const workspace = { runId: 'source-run', strategy: 'snapshot-copy' as const,"), currentTest);
  return { ...receipt, receipt: join(root, 'receipt.json'), classification: 'AUTHOR_EXECUTED_PRODUCT_COUNTEREXAMPLES_AND_CONTROLS',
    findings: ['W5-AO-26', 'W5-AO-27'], review_report: report };
});
const types = { root: 'tests/nonfrontend-conformance/W5-ao-plan-service-20261024.spec.ts', diagnostics: 0, sources: 212,
  noEmit: true, scope: 'Current sole root; initial missing runId and widened strategy fixture diagnostics preserved in report' };
const common = { priority: 1, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  owner: 'W5 original Always-On backend plan-service owner; coordinator disposition and W4 review pending',
  source: ['src/always-on/web/DiscoveryPlanService.ts'], test: types.root, first_red: runs[0].run_id,
  confirmation: runs[1].run_id, receipt: runs[1].receipt, report, focused_types: types,
  production_repair: false, repair_authorized: false, whole_clause_pass: false };
const findings = [{ ...common, id: 'W5-AO-26', canonical_id: 'W5-AO-26',
  summary: 'DiscoveryPlanService finalization retains mutable updates across project resolution and native cycle read; later status changes durable completion and cleanup.',
  source_anchors: ['DiscoveryPlanService.ts:503', 'DiscoveryPlanService.ts:508', 'DiscoveryPlanService.ts:514'],
  authority: 'module-entity-contract.zh.md:193,547 default readonly input and per-Port immutable-input evidence',
  proven: 'Native active cycle and completed linked plan are queued applying. updateCycleExecution(completed) immediately followed by caller status=result_unknown persists result_unknown,leaves plan completed and invokes no workspace dispose/state clear. Passing nonmutating completed control persists applied,archives linked plan and invokes one dispose/clear. No Gateway/model/real apply effect.',
  remaining: 'Backend service invocation only,no live HTTP/router/SDK same-object mutation or claim that executionToken is enforced. Not the separate AO25 runtime/standalone apply command. No production repair.' },
{ ...common, id: 'W5-AO-27', canonical_id: 'W5-AO-27',
  summary: 'DiscoveryPlanService report lookup replaces malformed persisted plan-index read failure with NOT_FOUND.',
  source_anchors: ['DiscoveryPlanService.ts:263', 'DiscoveryPlanService.ts:270', 'DiscoveryPlanService.ts:577'],
  authority: 'module-entity-contract.zh.md:87,193,215 original failure propagation and explicit incompatible state',
  proven: 'Native plan index seeded with one known plan then replaced by malformed JSON. readRawPlanRecord catches SyntaxError and returns null;public readReport rejects code NOT_FOUND instead of original index failure. Exact damaged bytes remain unchanged,zero events/disposal/state clear. Separate absent plan control legitimately returns NOT_FOUND.',
  remaining: 'Only malformed JSON case,not permission/EIO/future schema variants; no write,data loss or missing report body claim. Report content reading retains existing ENOENT empty behavior. No HTTP error-response or foreign path exposure tested.' }];
for (const finding of findings) assert.equal(read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse).some(row => row.id === finding.id), false);
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, report), `# Always-On Backend Plan Service

New bounded native group:4 assertions,2 pass/2 fail,exit1,cancel0/skip0 in both preserved candidates. New W5-AO-26 input finalization and W5-AO-27 malformed report-index error mapping. Final current sole-root strict0 diagnostics/212 sources. Production unchanged. Goal ACTIVE;whole_clause_pass=false.

Reused first:W5-boundaries AO01 native concurrent archive/upsert is an exact existing owner test,not rerun. Current native plan/cycle updateStatus methods and direct service source were read. Existing0503,AO15/16,AO23 andAO25 do not invoke the service overview/queue/finalize/report entry paths. The source remains backend functionality within W5,not current HTTP/QQ work or a W6 write.

Passing normal case exercises getPlansOverview with rejected session listing and preserved native plan markdown/workspace fallback;readReport with absent body,sourceRunId inferred report,explicit relative report path and legitimate missing-plan NOT_FOUND;queueCycleApply persists applying and one queued event with its returned execution token;second queue and archive refuse applying;getCyclesOverview reads applying;updateCycleExecution(completed) persists applied,archives linked plan and invokes injected workspace disposal/state-clear exactly once;readStore observes archived. No actual workspace/Gateway apply runs.

Passing failure case injects original Error from appendRunEvent only after native applying commit. Exact rejection is retained,native cycle remains applying and plan completed;one event attempt,no disposal/state clear. Explicit second queue refuses INVALID_STATE without replay;explicit updateCycleExecution(result_unknown) retains unknown and next queue refuses again. This is partial-commit characterization,not atomicity,recovery or automatic reconciliation acceptance.

W5-AO-26:after successful queue,the service is called with updates.status=completed and caller immediately changes the same object to result_unknown. Async project resolver/native cycle read occur before reading status. Native cycle ends result_unknown,plan remains completed,and disposal/state-clear count0. Nonmutating completed control above archives/applies with both cleanup callbacks. No Gateway/SDK wire mutation or real apply operation inferred. executionToken metadata is passed in the control but token matching is not claimed.

W5-AO-27:seeded native index is replaced with malformed JSON. Public readReport rejects NOT_FOUND after private readRawPlanRecord catches SyntaxError and returns null. Query does not rewrite exact corrupt bytes and emits no run event or cleanup. This differs from legitimate absent plan and suppresses the original read failure. No EIO/permissions/schema matrix,report-body read failure,authorization or path traversal claim.

First artifact ${runs[0].receipt}2/4 is preserved with one fixture type diagnostic(missing WorkspaceHandle.runId). Successor ${runs[1].receipt}2/4 adds required runId without changing asserted service behavior;its first type check then reports widened strategy:string. Current adds type-only as const and passes strict0/212;no behavior rerun for that erased annotation. All576 non-test copied inputs in each577-file candidate equal current;only documented test runId/type-annotation changes differ. No synthesized green or merged suite count.

Windows USER_EXCLUDED_NOT_TESTED;borrowed read-only dependencies not independently frozen. No production/W6/cross-chat writes or broader full-suite check. Coordinator assigns original plan-service owner and W4 review;originalAO01/23/25 and CronCR22/23 remain separate. Adds2 retained runs,2 defects,2 requests to816/323/65/531 ->818/325/67/531;full closure remains false.
`);
add(join(base, 'reviews/ao-plan-service-20261024.json'), JSON.stringify({ findings, runs, focused_types: types,
  retained_type_diagnostics: ['Initial fixture WorkspaceHandle.runId missing:1/212', 'Successor widened strategy string:1/212'],
  final_type_only_change: "strategy: 'snapshot-copy' as const", final_current_test_executed_byte_identical: false,
  production_repair: false, whole_clause_pass: false }, null, 2));
append(join(base, 'runs.jsonl'), runs); append(join(base, 'defects.jsonl'), findings);
append(join(base, 'coordination-requests.jsonl'), findings.map(finding => ({ request_id: finding.id + '-20261024', finding: finding.id,
  status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPOSITION_REQUIRED', report, receipt: finding.receipt,
  request: finding.summary + ' Preserve exact original reds;production repair unauthorized.', cross_chat_message_sent: false, whole_clause_pass: false })));
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/OBS/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.plan_service_20261024 = { findings: findings.map(row => row.id), report, receipt: runs[1].receipt,
      counts: '2/4 exit1', original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 plan-service checkpoint:actual native backend overview/report/queue/finalize4 cases2/4;new AO26 finalization observes later status andAO27 malformed index becomes NOT_FOUND. Normal apply/archive projection and event-refusal partial commit controls pass;no real apply effect. Sole-root strict0/212 after documented fixture runId/type fixes;two originals retained.818 runs/325 queue/67 defects/531 clauses;no production/W6/cross-chat writes;whole_clause_pass=false;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ findings: findings.map(row => row.id), runs: runs.length, focused_types: types }));
