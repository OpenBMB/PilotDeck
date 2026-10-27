import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 970); assert.equal(queue.length, 457);
assert.equal(rows('defects.jsonl').length, 73); assert.equal(clauses.length, 531);
const reports = ['reviews/cron-gateway-process-claim-20261025.json', 'reviews/cron-gateway-stale-snapshot-20261025.json'].map(name => json(join(base, name)));
const checked = [];
for (const report of reports) {
  for (const [index, item] of report.runs.entries()) {
    const found = runs.filter(run => run.run_id === item.run_id); assert.equal(found.length, 1);
    const receipt = json(item.receipt), final = index === report.runs.length - 1;
    assert.equal(receipt.exit_code, final ? 0 : 1); assert.deepEqual(receipt.drift, []);
    assert.equal(found[0].evidence_classification, final ? report.status : 'EXCLUDED_FIXTURE_FAILURE');
    const types = json(join(receipt.cwd, 'focused-types-3810.json'));
    assert.equal(types.diagnostics, 0); assert.equal(types.sources, 1491);
    if (final) for (const file of json(receipt.candidate).files)
      assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(receipt.cwd, file))), file);
    checked.push({ run_id: item.run_id, pass: receipt.counts.pass, fail: receipt.counts.fail, fixture_only: !final });
  }
  assert.equal(report.frozen_inputs, 783); assert.equal(report.whole_clause_pass, false);
}
assert.deepEqual(reports[0].diagnostic.submits, [1, 0]); assert.equal(reports[1].diagnostic.submits, 0);
for (const field of ['cron_gateway_process_claim_20261025', 'cron_gateway_stale_snapshot_20261025']) {
  const linked = clauses.filter(row => row[field]); assert.equal(linked.length, 5);
  for (const row of linked) assert.equal(row[field].original_remaining_preserved, row.remaining);
}
const support = rows('reviews/support-v4-backend-decoupled-20261025.jsonl'); assert.equal(support.length, 2);
assert.equal(support[0].issues.length, 1); assert.equal(support[0].existing_evidence_reused.behavioral_rerun, false);
for (const item of support[0].existing_evidence_reused.current_frozen_comparisons)
  assert.ok(readFileSync(join(root, item.path)).equals(readFileSync(item.frozen)), item.path);
const acceptance = json(join(base, 'reviews/support-v4-acceptance-20261025.json'));
assert.equal(acceptance.reuse.behavioral_rerun, false); assert.equal(acceptance.reuse.new_behavior_coverage_credit, 0);
assert.equal(acceptance.finding.classification, 'SOURCE_DOCUMENT_EXPECTATION_DIVERGENCE');
for (const id of ['W5-CRON-GATEWAY-PROCESS-CLAIM-20261025', 'W5-SUPPORT-V4-BACKEND-DECOUPLED-20261025',
  'W5-CRON-GATEWAY-STALE-SNAPSHOT-20261025', 'W5-SUPPORT-V4-ACCEPTANCE-20261025'])
  assert.equal(queue.filter(row => row.request_id === id).length, 1);
const env = { ...process.env }; delete env.NODE_OPTIONS;
const scripts = ['W5-register-cron-gateway-claim-20261025.mjs', 'W5-support-v4-backend-decoupled-20261025.mjs',
  'W5-register-cron-stale-snapshot-20261025.mjs', 'W5-support-v4-acceptance-20261025.mjs', 'W5-check-checkpoint-20261025-0645.mjs'];
for (const file of scripts) {
  const check = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', file)], { env, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stdout + check.stderr);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'], { cwd: root, env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const result = { runs: 970, coordination: 457, defects: 73, clauses: 531, checked_runs: checked,
  final_frozen_current_equal: [783, 783], types_all: '0/1491', support_documents: 3,
  reused_python_frozen_current_equal: 3, reused_behavior_reruns: 0,
  ao31_ao32_preservation: 'passed', syntax_checks: scripts.length, whole_clause_pass: false, local_exhaustion_proven: false };
let patch = '*** Begin Patch\n';
for (const [name, value] of [
  ['reviews/local-checkpoint-20261025-0645.json', JSON.stringify(result, null, 2)],
  ['reviews/local-checkpoint-20261025-0645.md', '# W5 Local Checkpoint20261025-0645\n\n970 run rows/457 coordination/73 raw defects/531 clauses. Two final Gateway process assertions pass1/1 each,strict0/1491 each,783 frozen inputs each current-equal. Three fixture-only failures retained;no production defect/red-green assigned. Three support documents source-reviewed;original-token late receipt exception and deployment runner expectation divergence recorded,existing Python proof reused without rerun.\n\nNew registration uniqueness and original clause remaining fields verified. Five new script syntax checks and AO31/AO32 preservation passed. No production edit,external effect,build/install,subagent,cross-chat send or parent acceptance. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n'],
]) {
  const file = join(base, name); assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' });
console.log(JSON.stringify(result));
