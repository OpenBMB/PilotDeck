import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8');
const names = ['ao-plan-partial-retry-20261024', 'ao-plan-missing-ack-20261024'];
const runs = names.map((name, i) => {
  const receiptPath = join(artifacts, name, 'receipt.json'), r = JSON.parse(read(receiptPath));
  assert.equal(r.exit_code, 1); assert.equal(r.signal, null); assert.deepEqual(r.drift, []);
  assert.deepEqual(r.counts, { tests: 2, pass: i === 0 ? 1 : 0, fail: i === 0 ? 1 : 2, cancelled: 0, skipped: 0 });
  const manifest = JSON.parse(read(r.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(r.cwd, file))));
  assert.deepEqual(drift, i === 0 ? ['tests/nonfrontend-conformance/W5-ao-plan-lifecycle-20261024.spec.ts'] : []);
  return { ...r, receipt: receiptPath, current_drift_at_registration: drift };
});
const report = 'reviews/ao-plan-settlement-20261024.md';
const types = { root: 'tests/nonfrontend-conformance/W5-ao-plan-lifecycle-20261024.spec.ts', diagnostics: 0, sources: 212, noEmit: true };
const common = { supplemental: true, report, focused_types: types, production_repair: false,
  owner: 'DiscoveryPlanService W5 owner; coordinator disposition and W4 exact review pending',
  original_global_findings_denominator_unchanged: true, whole_clause_pass: false };
const findings = [
  { ...common, id: 'W5-AO-29', canonical_id: 'W5-AO-29', priority: 1, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
    summary: 'Finalize commits applied before linked plan archival; after original plan-write refusal an explicit retry reports success while the linked plan remains completed and state cleanup never runs.',
    source: ['src/always-on/web/DiscoveryPlanService.ts:534', 'src/always-on/web/DiscoveryPlanService.ts:539', 'src/always-on/web/DiscoveryPlanService.ts:518'],
    receipt: runs[0].receipt, test: types.root,
    proven: 'Error and undefined original refusal variants each reject by exact reason after one native cycle applied commit and one disposal. Native linked plan remains completed,state clear0. Original plan update restored before explicit retry;retry resolves applied without touching plan or clearing state. Archive same-domain control retries and archives plan for both reasons (disposal2/clear1). Final2-case1/2 exit1.',
    remaining: 'One process with controlled linked-plan method refusal before native plan write;no physical workspace apply/removal or automatic replay. Existing successful duplicate finalize control is separate:its first call had already archived linked state.' },
  { ...common, id: 'W5-AO-30', canonical_id: 'W5-AO-30', priority: 2,
    status: 'CONTRACT_DECISION_MISSING_LINKED_PLAN_ACK',
    summary: 'Finalize/archive ignore original native linked-plan updateStatus undefined after concurrent removal and report terminal success;missing-record settlement policy is undeclared.',
    source: ['src/always-on/web/DiscoveryPlanService.ts:425', 'src/always-on/web/DiscoveryPlanService.ts:543', 'src/always-on/storage/DiscoveryPlanStore.ts:86'],
    receipt: runs[1].receipt, test: types.root,
    proven: 'Wrapper removes target from actual plan index immediately before delegating original native updateStatus;original reread returns undefined. Both finalize and archive resolve success,cycle applied/archived,plan absent,disposal1/clear1. Test requiring RESULT_UNKNOWN is0/2 exit1. No fabricated store return or physical apply effect.',
    remaining: 'Owner must declare whether concurrent deletion satisfies desired archived absence or requires RESULT_UNKNOWN. Failing assertion encodes acknowledgement-required interpretation;this is contract-pending evidence,not independently accepted product corruption or unconditional bug. No production repair requested before that decision.' },
];
const defectsPath = join(base, 'defects.jsonl');
const existing = read(defectsPath).trimEnd().split('\n').map(JSON.parse);
assert.ok(findings.every(f => !existing.some(row => row.id === f.id)));
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-plan-settlement-20261024.json'), JSON.stringify({ findings, runs, focused_types: types,
  original_issue_denominator: 67, original_accounting_denominator: 1096, denominators_changed: false,
  whole_clause_pass: false, production_writes: 0, w6_writes: 0 }, null, 2));
add(join(base, report), `# Linked Plan Settlement And Explicit Retry

Supplemental AO29 is OPEN_AUTHOR_COUNTEREXAMPLE. AO30 is CONTRACT_DECISION_MISSING_LINKED_PLAN_ACK. Two frozen577-input runs:partial retry1/2 and missing acknowledgement0/2,each exit1/cancel0/skip0. Sole-root strict0 diagnostics/212 sources. No production/W6 edits. Original67/1096 denominators unchanged;raw defect rows71 do not replace the original denominator.

Reuse first:existing service6/6 covers normal finalize and event refusal;native lifecycle3/3 covers failed status -> active -> explicit requeue and completed duplicate after fully settled success. Neither interrupts linked archival after the native applied commit. AO15/AO16 cover missing cycle claim/final acknowledgement in DiscoveryFire,not Web service linked-plan settlement. No old assertions rerun.

AO29:${runs[0].receipt}. Original Error and undefined from the linked-plan archival method are preserved exactly on first finalize. At that point native cycle is applied and disposal callback ran once,but linked plan is still completed and clearActiveWorkCycleId has not run. The original method is restored before retry. Explicit retry resolves with applied because the service enters settlement only for applying;linked plan stays completed and state clear remains0. Both refusal variants reach the same intended final red. The archive control with the same plan refusal can retry and complete archival and clear,while invoking best-effort disposal twice. This distinguishes retry after partial commit from existing no-op duplicate after complete success. No claim of successful physical workspace cleanup.

AO30:${runs[1].receipt}. Immediately before linked-plan archival,the observer removes that plan through the actual native readIndex/writeIndex and delegates original updateStatus. It verifies the actual undefined acknowledgement. Both finalize/archive still return success,commit applied/archived cycle,and invoke disposal/clear once. The two assertions demanding RESULT_UNKNOWN fail. This identifies a missing declared settlement policy:if owner defines concurrent deletion as satisfying archived absence,these reds are characterization controls;otherwise they expose missing acknowledgement checks. No independent bug/data-loss acceptance or repair requirement is asserted before owner decision. Cycle planIds still retain original linkage;there is no fabricated return or Gateway effect.

Original candidates/logs remain unchanged. Current lifecycle test adds the missing-ack cases to the first retry candidate;all production inputs correspond. Wrappers restore in finally and all native operations settle before target assertions. Local controlled sink/workspace callbacks only;no actual apply/model,crash,other process,filesystem or OS acceptance. Windows USER_EXCLUDED_NOT_TESTED. W4 exact review and owner policy are queued locally,no cross-chat message sent;parent acceptance0;whole_clause_pass=false.
`);
append(join(base, 'runs.jsonl'), runs.map(r => ({ ...r, review_report: report })));
append(defectsPath, findings);
append(join(base, 'coordination-requests.jsonl'), findings.map(f => ({ request_id: f.id + '-20261024',
  finding: f.id, status: f.status, report, receipt: f.receipt,
  request: f.id === 'W5-AO-29' ? 'Review partial finalize settlement/retry counterexample within original owner boundary.'
    : 'Declare whether linked-plan concurrent deletion satisfies archived absence or requires missing-ack uncertainty;keep0/2 contract-pending.',
  cross_chat_message_sent: false, whole_clause_pass: false })));
const supplementalPath = join(base, 'reviews/supplemental-findings-20261024.json');
const original = read(supplementalPath).trimEnd(), supplemental = JSON.parse(original);
supplemental.findings.push(...findings.map(f => f.id)); supplemental.raw_defects_jsonl_rows = existing.length + 2;
supplemental.contract_pending = [...(supplemental.contract_pending ?? []), 'W5-AO-30'];
replace(supplementalPath, original, JSON.stringify(supplemental, null, 2));
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.plan_service_20261024) {
    row.plan_service_20261024.settlement_successor = { report, findings: findings.map(f => f.id),
      counts: ['1/2 exit1', '0/2 exit1'], missing_plan_policy: 'CONTRACT_PENDING', whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 linked-settlement checkpoint:new supplemental AO29 finalize partial-plan Error/undefined refusal leaves applied/completed and retry falsely resolves without linked archive/clear;archive retry control passes1/2. AO30 native missing-plan ack0/2 is CONTRACT_PENDING(deletion-as-archived-absence versus uncertainty),not unconditional bug. Frozen577 inputs each,strict0/212,no production/W6 writes.830 runs/337 queue/71 raw defects/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ findings: findings.map(f => ({ id: f.id, status: f.status })), runs: 2 }));
