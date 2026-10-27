import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const repair = join(artifacts, 'authorized-ao31-ao32-20261025');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const names = ['ao31-repair-successor-20261025', 'ao32-repair-original-20261025',
  'ao31-ao32-repair-controls-20261025', 'ao31-ao32-preclaim-successor-20261025'];
const expected = [3, 2, 6, 1];
const runs = names.map((name, i) => {
  const receipt = join(artifacts, 'r3300-' + name + '-a', 'receipt.json');
  const run = json(receipt), types = json(join(dirname(receipt), 'focused-types-3810.json'));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.counts.pass, expected[i]);
  assert.equal(run.counts.fail + run.counts.cancelled + run.counts.skipped, 0); assert.equal(types.diagnostics, 0);
  const candidate = json(run.candidate);
  for (const file of candidate.files) {
    assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(dirname(receipt), file))), file);
    const dest = join(repair, 'fixed', file); mkdirSync(dirname(dest), { recursive: true }); copyFileSync(join(root, file), dest);
  }
  return { ...run, receipt, focused_types: types };
});
const request = json(join(repair, 'executions', names[0] + '-a', 'execution-request.json'));
assert.equal(request.selected_env.W5_ASSERT_DAILY_BUDGET, '1');
assert.ok(request.started_at <= runs[0].started_at);
const authorization = json(join(repair, 'authorization.json'));
const deltas = authorization.sources.map(file => {
  const delta = spawnSync('diff', ['-u', join(repair, 'red', file), join(repair, 'fixed', file)], { encoding: 'utf8' });
  assert.equal(delta.status, 1); return delta.stdout;
}).join('\n');
assert.ok(!existsSync(join(repair, 'repair.patch'))); writeFileSync(join(repair, 'repair.patch'), deltas);
const report = 'reviews/ao31-ao32-author-repair-20261025.md';
const result = { status: 'AUTHOR_FIXED_PENDING_W4', findings: ['W5-AO-31', 'W5-AO-32'], authorization,
  artifacts: repair, delta: join(repair, 'repair.patch'), runs,
  covered: 'AO31: all six native read/modify/write mutators share a resolved-state-path Promise queue across instances and reread inside their turn; no-op clears retain no-write behavior and failed operations release the queue. Original archive service plus actual Scheduler successors cover both held mutation orders, preserve pointer cleanup and count1, and block second fire at dailyBudget1. All-mutator queued sequence and exact read failure recovery also pass. AO32: after native lock acquisition Scheduler rereads authoritative state and reevaluates gates with current time,leases,project existence and busy status,then rechecks active cycle capacity before starting. Exact unchanged original budget/cooldown safety assertions pass2/2. Controls cover native state normalization/outcome table,dormancy/capacity rejection,stop draining held locked read,lock cleanup,and preclaim Error/undefined identity and retry.',
  evidence_preservation: 'Original red fixtures,logs,receipts remain untouched. AO31 successor releases held first mutation before awaiting queued second;old characterization expected lost writes and would deadlock if rerun against repaired queue. AO32 exact original test unchanged. New AO31 execution-request captures W5_ASSERT_DAILY_BUDGET=1 before child execution;old incomplete receipt is not rewritten. Preclaim successor changes only test label and successful retry busyCalls2->3 because admission now rechecks busy under lock;all original cause/budget/lock assertions retained.',
  remaining: 'Author repair only; W4 independent review pending. Queue serializes instances within one Node process,not independent processes or aliased module copies;public raw write remains whole-state replacement and is outside mutator ordering. No atomic file replacement/crash durability claim. Controlled Fire uses original native terminal mutation but no real Gateway/model/workspace effect. AO30 identity/ack policy,archive/queue ordering,dead-owner lock recovery and damaged event prefix remain open. Cron independent-process expectedRevision requirement stays mandatory and separate. Windows USER_EXCLUDED_NOT_TESTED;no whole-clause or parent acceptance.',
  production_repair: true, whole_clause_pass: false, parent_acceptance: 0 };
assert.equal(rows('runs.jsonl').length, 905); assert.equal(rows('coordination-requests.jsonl').length, 401);
assert.equal(rows('defects.jsonl').length, 73); assert.equal(rows('clauses.jsonl').length, 531);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO31/AO32 Author Repair

AUTHOR_FIXED_PENDING_W4. Four serial focused behavior runs12/12,all drift0;four sole-root strict checks0 diagnostics. Original reds preserved. Exact two-file delta:${result.delta}.

${result.covered}

${result.evidence_preservation}

Authorization captured before production edits:${authorization.authorization}

${result.remaining}

909 runs/402 coordination rows/73 raw defect rows/531 clauses;original67/1096 unchanged. Goal ACTIVE. No other-owner/shared port,W6,external or cross-chat changes.
`);
for (const run of runs) assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', runs.map(run => ({ ...run, review_report: report, classification: result.status })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO31-AO32-AUTHOR-REPAIR-20261025', findings: result.findings,
  status: result.status, report, artifacts: repair, request: 'W4 review frozen two-file delta and exact four focused runs;retain all original red evidence and unresolved policies.',
  cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const name of ['defects.jsonl', 'clauses.jsonl']) {
  for (const before of read(join(base, name)).trimEnd().split('\n')) {
    const row = JSON.parse(before);
    if (name === 'defects.jsonl' ? result.findings.includes(row.id) : !!(row.ao_state_budget_counterexample_20261025 || row.ao_stale_gate_counterexample_20261025)) {
      assert.equal(row.ao31_ao32_author_repair_20261025, undefined);
      row.ao31_ao32_author_repair_20261025 = { status: result.status, report, artifacts: repair,
        original_status_preserved: row.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
      if (name === 'defects.jsonl') { row.status = result.status; row.production_repair = true; row.repair_authorized = true; }
      replace(join(base, name), before, JSON.stringify(row));
    }
  }
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO31/AO32 authorized author repair:per-path native state mutation ordering plus under-lock authoritative gates/capacity;12/12 focused assertions,four strict0,original reds preserved,new AO31 selector captured before execution. AUTHOR_FIXED_PENDING_W4;909 runs/402 queue/73 raw defects/531 clauses;original67/1096 unchanged;Cron cross-process CAS mandatory;AO30/CR13/lock recovery/event gap open;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
