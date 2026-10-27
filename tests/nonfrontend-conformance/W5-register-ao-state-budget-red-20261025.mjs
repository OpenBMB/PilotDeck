import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-scheduler-service-overlap-20261025-b';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 1); assert.deepEqual(run.counts, { tests: 1, pass: 0, fail: 1, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
assert.ok(read(run.artifact).includes('Concurrent archive cleanup must not let dailyBudget=1 admit two scheduler fires'));
assert.ok(read(run.artifact).includes('"actualSchedulerFires":2'));
const report = 'reviews/ao-state-budget-counterexample-20261025.md';
const finding = { id: 'W5-AO-31', canonical_id: 'W5-AO-31', supplemental: true, priority: 1,
  status: 'OPEN_AUTHOR_COUNTEREXAMPLE', owner: 'Always-On native state persistence and lifecycle owner;coordinator disposition/W4 independent review pending',
  summary: 'Native project state mutations lose concurrent updates:archive clear overwrites acknowledged scheduler run count and permits two fires under dailyBudget1;reverse start restores archived cycle pointer.',
  source: ['src/always-on/storage/DiscoveryStateStore.ts:54', 'src/always-on/storage/DiscoveryStateStore.ts:97',
    'src/always-on/web/DiscoveryPlanService.ts:434', 'src/always-on/runtime/DiscoveryScheduler.ts:164', 'src/always-on/runtime/DiscoveryGates.ts:77'],
  test: 'tests/nonfrontend-conformance/W5-ao-scheduler-service-overlap-20261025.spec.ts', receipt, report,
  characterization: ['reviews/ao-state-mutation-overlap-20261025.md', 'reviews/ao-scheduler-service-overlap-20261025.md'],
  focused_types: types,
  proven: 'Native clear reads count0/previous-run then waits before original return. Actual parsed Scheduler dailyBudget1 acquires native discovery lock,markFireStarted acknowledges count1/admitted-1,and controlled Fire enters. Original archive resumes stale clear and writes count0/previous-run/no-start while lock remains held. Controlled Fire calls original markFireCompleted,retains count0 and releases lock. Same Scheduler admits admitted-2,then count1 blocks third tick. Both original archive and Scheduler calls settle;stop awaited and lock absent before final at-most1 safety assertion fails0/1 exit1. Reverse characterized order restores a cleared pointer to archived cycle. Both source read and all mutations delegate native methods;no fake persisted state or Fire budget substitute.',
  remaining: 'Single process with native scheduler/service/storage and controlled Fire terminal callback. No actual DiscoveryFire phases,Gateway/AgentLoop/model/provider,physical workspace disposal,HTTP route,independent-process or crash proof. Controlled Fire is sufficient to measure scheduler admission count but not actual external duplicated effects. Earlier2/2 characterization is not a safety pass. Target-versus-other pointer cleanup policy and archive-versus-queue transition policy remain distinct owner questions. No production repair under evidence-only continuation.',
  production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true,
  original_issue_denominator: 67, original_accounting_denominator: 1096, whole_clause_pass: false };
assert.equal(rows('defects.jsonl').length, 71); assert.equal(rows('defects.jsonl').filter(row => row.id === finding.id).length, 0);
assert.equal(rows('runs.jsonl').length, 902); assert.equal(rows('coordination-requests.jsonl').length, 398);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify({ finding, run, types,
  environment: { W5_ASSERT_DAILY_BUDGET: '1', W5_TEST_NAME_PATTERN: '^W5 actual AO archive held clear' },
  whole_clause_pass: false }, null, 2));
add(join(base, report), `# W5 AO Native State Budget Counterexample

Supplemental W5-AO-31 OPEN_AUTHOR_COUNTEREXAMPLE,P1. Exact selected safety assertion0/1 exit1,fail1/cancel0/skip0,frozen drift0,current sole-root strict0/1368. Receipt:${receipt}. Invocation explicitly sets W5_ASSERT_DAILY_BUDGET=1 and W5_TEST_NAME_PATTERN='^W5 actual AO archive held clear';receipt.command records node arguments but does not capture this selector environment automatically.

${finding.proven}

${finding.remaining}

Reuse first:3250 identified absent state mutation serialization;direct state overlap2/2 and actual Scheduler/service characterization2/2 prove mechanics/consequences separately. New run executes only the second named body with final safety assertion enabled. Initial characterization remains immutable;no green budget safety claim and no rerun of reverse order. Source now differs from predecessor frozen fixture only by final environment-gated safety assertion. This final red asserts configured budget count,not an undeclared full rollback or cross-process policy.

No production/W6/cross-chat/external write,subagent,repair or goal mutation. Raw local defect rows72 are additive,not a replacement for original67 findings/1096 accounting. AO30 remains CONTRACT_PENDING;AO31 is a measured admission-count counterexample. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report,
  env_overrides: { W5_ASSERT_DAILY_BUDGET: '1', W5_TEST_NAME_PATTERN: '^W5 actual AO archive held clear' },
  classification: 'AUTHOR_EXECUTED_SUPPLEMENTAL_COUNTEREXAMPLE' });
append('defects.jsonl', finding);
append('coordination-requests.jsonl', { request_id: 'W5-AO-31-20261025', finding: finding.id, status: finding.status,
  report, receipt, request: 'Route native state mutation lost update and actual budget admission counterexample to original state/lifecycle owner and W4. Preserve source reds,all prior bounded repairs and original denominators. No production repair made.',
  cross_chat_message_sent: false, whole_clause_pass: false });
const supplementalPath = join(base, 'reviews/supplemental-findings-20261024.json');
const beforeSupplemental = read(supplementalPath).trimEnd(), supplemental = JSON.parse(beforeSupplemental);
assert.equal(supplemental.findings.includes(finding.id), false); supplemental.findings.push(finding.id); supplemental.raw_defects_jsonl_rows = 72;
replace(supplementalPath, beforeSupplemental, JSON.stringify(supplemental, null, 2));
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/PERSIST/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/CONF/BEHAVIOR',
    'always-on/UNI-03/BOUNDARY', 'always-on/UNI-05/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_state_budget_counterexample_20261025, undefined); links++;
  row.ao_state_budget_counterexample_20261025 = { finding: finding.id, report, receipt,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 6);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO31 safety checkpoint:selected budget assertion0/1,strict0/1368,drift0;actual Scheduler admits2 controlled fires at dailyBudget1 after archive stale native clear. Prior characterization2/2 retained,no production repair.903 runs/399 queue/72 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
