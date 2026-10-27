import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-scheduler-stale-gate-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 1); assert.deepEqual(run.counts, { tests: 2, pass: 0, fail: 2, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const log = read(run.artifact);
for (const gate of ['daily_budget', 'cooldown']) assert.ok(log.includes(JSON.stringify({ gate, resumed: { outcome: 'fired' }, fires: 2,
  persistedCount: 2, finalRunId: 'original-2', lockPresent: false, realGatewayCalls: 0 })));
const report = 'reviews/ao-scheduler-stale-gate-counterexample-20261025.md';
const finding = { id: 'W5-AO-32', canonical_id: 'W5-AO-32', supplemental: true, priority: 1,
  status: 'OPEN_AUTHOR_COUNTEREXAMPLE', owner: 'Always-On scheduler admission owner;coordinator disposition/W4 independent review pending',
  summary: 'A pending tick uses its original pre-lock state after another fire commits,then bypasses the configured daily budget or cooldown despite actual native lock serialization.',
  source: ['src/always-on/runtime/DiscoveryScheduler.ts:117', 'src/always-on/runtime/DiscoveryScheduler.ts:125',
    'src/always-on/runtime/DiscoveryScheduler.ts:160', 'src/always-on/runtime/DiscoveryScheduler.ts:172'],
  test: 'tests/nonfrontend-conformance/W5-ao-scheduler-stale-gate-20261025.spec.ts', receipt, report, focused_types: types,
  proven: 'Two separate native scenarios use one actual Scheduler each. First public tick performs original native state read count0/no terminal timestamp then waits before returning. Second tick reads current state,passes parsed gates,acquires native discovery lock,marks count1 and controlled Fire calls native terminal completion,then lock releases. A third fresh call correctly returns daily_budget for budget1 or cooldown for60minutes. Releasing first tick returns its actual old snapshot;it passes gates,acquires the now-free lock,marks count2 and executes a second controlled Fire. Cold state correctly retains count2 and original-2,so this is not AO31 lost update. All tick promises settle,Scheduler.stop awaited and lock absent before final expected-blocked assertion fails in both cases0/2.',
  remaining: 'One Scheduler/process with held native read and controlled Fire only. Fire marks original native terminal state but does not run DiscoveryFire phases,Gateway/AgentLoop/model/provider or external effects. No cross-process requirement assumed,no physical crash,parallel lock holding,UTC rollover or timer duplication claim. Two finite gate inputs,not all gate/cache/capacity/lease changes. User-authorized evidence-only scope makes no production repair;independent review and original owner disposition pending.',
  distinction: 'AO31 is state read/modify/write lost update from project archive cleanup,which undercounts persisted budget. AO32 has no archive service,no pointer writes and no lost count;persisted count2 is correct but stale pre-lock admission bypasses already committed gates. A per-path state mutation queue alone would not revalidate this cached gate decision.',
  production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true,
  original_issue_denominator: 67, original_accounting_denominator: 1096, whole_clause_pass: false };
assert.equal(rows('defects.jsonl').length, 72); assert.equal(rows('defects.jsonl').filter(row => row.id === finding.id).length, 0);
assert.equal(rows('runs.jsonl').length, 903); assert.equal(rows('coordination-requests.jsonl').length, 399);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify({ finding, run, types, whole_clause_pass: false }, null, 2));
add(join(base, report), `# W5 AO Stale Scheduler Gate Counterexample

Supplemental W5-AO-32 OPEN_AUTHOR_COUNTEREXAMPLE,P1. Two exact safety assertions0/2 exit1,fail2/cancel0/skip0,frozen drift0,current sole-root strict0/1366. Receipt:${receipt}.

${finding.proven}

${finding.distinction}

${finding.remaining}

Reuse before new run:0705 native UTC budget and0650 cooldown tests exercise fresh sequential state reads;0835 covers concurrent tick stop/drain;preclaim-refusal covers failure before claim. None checks a held original pre-lock state resumed after another original fire commits and lock releases. No previously passing control or full suite rerun.

No production/W6/cross-chat/external write,subagent,repair or goal mutation. Raw local defect rows73 are additive,not a replacement for original67 findings/1096 accounting. AO30 remains contract pending. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report, classification: 'AUTHOR_EXECUTED_SUPPLEMENTAL_COUNTEREXAMPLE' });
append('defects.jsonl', finding);
append('coordination-requests.jsonl', { request_id: 'W5-AO-32-20261025', finding: finding.id, status: finding.status,
  report, receipt, request: 'Route original pre-lock gate cache counterexample to scheduler admission owner and W4. Preserve separate AO31 state lost-update evidence and original denominators. No production repair made.',
  cross_chat_message_sent: false, whole_clause_pass: false });
const supplementalPath = join(base, 'reviews/supplemental-findings-20261024.json');
const beforeSupplemental = read(supplementalPath).trimEnd(), supplemental = JSON.parse(beforeSupplemental);
assert.equal(supplemental.findings.includes(finding.id), false); supplemental.findings.push(finding.id); supplemental.raw_defects_jsonl_rows = 73;
replace(supplementalPath, beforeSupplemental, JSON.stringify(supplemental, null, 2));
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/CONF/BEHAVIOR',
    'always-on/UNI-03/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_stale_gate_counterexample_20261025, undefined); links++;
  row.ao_stale_gate_counterexample_20261025 = { finding: finding.id, report, receipt,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 5);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO32 safety checkpoint:stale pre-lock budget/cooldown gate assertions0/2,strict0/1366,drift0;fresh tick blocks but held original tick fires after prior completion,correct count2. Distinct AO31 lost update,no production repair.904 runs/400 queue/73 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
