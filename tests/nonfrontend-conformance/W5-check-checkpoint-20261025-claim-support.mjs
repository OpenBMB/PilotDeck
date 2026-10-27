import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 967); assert.equal(queue.length, 455);
assert.equal(rows('defects.jsonl').length, 73); assert.equal(clauses.length, 531);
const report = json(join(base, 'reviews/cron-gateway-process-claim-20261025.json'));
for (const [index, expected] of report.runs.entries()) {
  const found = runs.filter(run => run.run_id === expected.run_id); assert.equal(found.length, 1);
  const receipt = json(expected.receipt); assert.equal(receipt.exit_code, index === 0 ? 1 : 0);
  assert.deepEqual(receipt.drift, []); assert.equal(found[0].evidence_classification, expected.evidence_classification);
  const types = json(join(receipt.cwd, 'focused-types-3810.json'));
  assert.equal(types.diagnostics, 0); assert.equal(types.sources, 1491);
  if (index === 1) for (const file of json(receipt.candidate).files)
    assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(receipt.cwd, file))), file);
}
assert.equal(report.frozen_inputs, 783); assert.equal(report.whole_clause_pass, false);
assert.deepEqual(report.diagnostic.submits, [1, 0]); assert.equal(report.diagnostic.workersExited, 2);
const linked = clauses.filter(row => row.cron_gateway_process_claim_20261025);
assert.equal(linked.length, 5);
for (const row of linked) assert.equal(row.cron_gateway_process_claim_20261025.original_remaining_preserved, row.remaining);
const support = rows('reviews/support-v4-backend-decoupled-20261025.jsonl'); assert.equal(support.length, 2);
assert.equal(support[0].issues.length, 1); assert.equal(support[0].existing_evidence_reused.behavioral_rerun, false);
assert.equal(support[0].existing_evidence_reused.new_behavior_coverage_credit, 0);
for (const item of support[0].existing_evidence_reused.current_frozen_comparisons)
  assert.ok(readFileSync(join(root, item.path)).equals(readFileSync(item.frozen)), item.path);
assert.equal(queue.filter(row => row.request_id === 'W5-CRON-GATEWAY-PROCESS-CLAIM-20261025').length, 1);
assert.equal(queue.filter(row => row.request_id === 'W5-SUPPORT-V4-BACKEND-DECOUPLED-20261025').length, 1);
const env = { ...process.env }; delete env.NODE_OPTIONS;
for (const file of ['W5-register-cron-gateway-claim-20261025.mjs', 'W5-support-v4-backend-decoupled-20261025.mjs', 'W5-check-checkpoint-20261025-claim-support.mjs']) {
  const check = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', file)], { env, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stdout + check.stderr);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'], { cwd: root, env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
console.log(JSON.stringify({ runs: 967, coordination: 455, defects: 73, clauses: 531,
  claim: { fixture_a: 'EXCLUDED_FIXTURE_FAILURE', final_b: '1/1', types_b: '0/1491', frozen_current_equal: 783 },
  support_documents: 2, reused_frozen_current_equal: 3, new_behavior_reruns: 0,
  ao31_ao32_preservation: 'passed', syntax_checks: 3, whole_clause_pass: false, local_exhaustion_proven: false }));
