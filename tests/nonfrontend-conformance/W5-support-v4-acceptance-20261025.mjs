import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8');
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 970); assert.equal(rows('coordination-requests.jsonl').length, 456);
const doc = 'products/pilotdeck-staffdeck-sop/SOP_V4_ACCEPTANCE.zh-CN.md';
const runtime = 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py';
const script = 'scripts/accept-sop-v4-deployment.mjs';
const anchor = (path, text) => {
  const lines = read(join(root, path)).split('\n'), line = lines.findIndex(value => value.includes(text));
  assert.ok(line >= 0, path + ':' + text); return { path, line: line + 1, text: lines[line].trim() };
};
const anchors = [anchor(doc, '日期：2026-10-19'), anchor(doc, '租约 | PASS'),
  anchor(doc, '旧租约 submit 均拒绝'), anchor(doc, '没有执行旧版本镜像回滚'),
  anchor('scripts/test-sop-v4.mjs', 'PYTHONPATH: "packages/sop-runtime/src"'),
  anchor('scripts/test-sop-v4.mjs', 'SOP_V4_MODEL_CONFIG'),
  anchor('scripts/inspect-sop-v4-evidence.mjs', 'const db = new DatabaseSync'),
  anchor('scripts/inspect-sop-v4-evidence.mjs', 'assert.equal(invoiceRequests.length, 12)'),
  anchor('scripts/inspect-sop-v4-evidence.mjs', 'assert.ok(models.length >= 2)'),
  anchor(script, 'async function rejected(fn, label)'), anchor(script, "compose(['kill', '-s', 'SIGKILL', 'gateway'])"),
  anchor(script, 'evidence.checks.staleSubmitRejected'),
  anchor(script, 'leaseToken: leased.lease.token, status: \'completed\', output: { fake: true }'),
  anchor(script, "for (const directory of ['home', 'workspace', 'runtime-data'])"),
  anchor(script, "(await restoredStatus(killedRun.runId)).status, 'result_unknown'"),
  anchor(runtime, 'if reconcile and call["lease"]'),
  anchor(runtime, 'call = self.leased(call_id, data["leaseToken"], reconcile=True)'),
  anchor('packages/sop-runtime/tests/test_execution_v4.py', 'self.finish(call, output={"late": "confirmed"})')];
const localLinks = [...read(join(root, doc)).matchAll(/\]\(([^)]+)\)/g)].map(value => value[1]).filter(value => !value.includes('://'));
for (const value of localLinks) assert.ok(existsSync(resolve(root, dirname(doc), value)), value);
const reused = rows('reviews/sop-exact-reuse-1690.jsonl').find(row => row.id === 'W5-1690-sqlite-owner');
for (const item of reused.comparisons) assert.ok(readFileSync(join(root, item.file)).equals(readFileSync(item.copy)), item.file);
assert.ok(read(reused.original).includes('test_unknown_lease_no_replay_cancel_and_scope (test_execution_v4.ExecutionTests.test_unknown_lease_no_replay_cancel_and_scope) ... ok'));
const report = 'reviews/support-v4-acceptance-20261025.md';
const result = { file: doc, status: 'HISTORICAL_ACCEPTANCE_AND_CURRENT_LEASE_EXPECTATION_DIVERGENCE', anchors,
  supported: [
    'Report is explicitly dated2026-10-19 against PR660 base and independent branch. Counts/build/real-model/Linux-container/PID/private evidence statements are historical environment claims; no current whole-source equivalence, live-service or target-environment acceptance follows.',
    'test-sop-v4 requires prepared Python, sets current checkout PYTHONPATH, runs Python v4 named suites and TS host/execution tests; --real requires private model config and selects the real Agent case. Its operations are broader than this authorized W5 source-only review and were not executed.',
    'Inspector opens runtime SQLite read-only and scans model_request JSONL. It checks12 invoice requests/one invoice ID each, root references without invoice text, at least2 models, and observed peak<=run.concurrency; it prints actual models and outcomes. Source checks do not independently prove historical private files, exact provider names or universal per-item isolation.',
    'Deployment script records container details, registers/logs in users, invokes real model ledger tool, SIGKILLs Gateway, waits lease expiry, stops writers before backup and boots separate restore container. These are source-read operations only. Report itself limits ledger to local fixture and excludes version rollback, production data migration/TLS/cluster/enterprise effects.',
  ],
  finding: { classification: 'SOURCE_DOCUMENT_EXPECTATION_DIVERGENCE',
    statement: 'Lease PASS row and SIGKILL narrative say old submit is rejected. Current deployment runner explicitly expects rejection of original leased.lease.token after expiry; current Runtime submit(reconcile=True) and named Python test accept that original token late result.',
    exact_runner_condition: 'No deliberately wrong token: runner captures native lease from SQLite before kill, then uses that identical token and a fresh stale-* requestId in completed submit after observing SOP_LEASE_EXPIRED.',
    implication: 'Cannot transfer historical PASS to current stale-submit behavior or certify current deployment runner passes. Runtime explicit receipt reconciliation and runner expectation need owner disposition. No claim that historical author did not run reported older branch; no product repair or new raw defect counted.' },
  reuse: { prior_report: 'reviews/sop-exact-reuse-1690.jsonl', original_run: reused.source_run, original_log: reused.original,
    assertion: 'test_unknown_lease_no_replay_cancel_and_scope', current_frozen_equal_inputs: reused.comparisons.map(value => value.file),
    behavioral_rerun: false, new_behavior_coverage_credit: 0 },
  local_links_verified: localLinks,
  remaining: 'Historical private raw results/model requests/database/PIDs/backup not opened. No compose/model/provider/account/network/build/install execution. Same-token reconciliation versus documented stale lease is unresolved owner semantics, not automatically a production bug. Current complete execution, real business recovery, deployment performance and all input/provider matrix remain unaccepted.',
  whole_clause_pass: false, local_exhaustion_proven: false };
result.inputs = [...new Set([doc, ...anchors.map(value => value.path)])].map(path => {
  const stat = statSync(join(root, path)); return { path, bytes: stat.size, mtime_ms: stat.mtimeMs };
});
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 SOP v4 Historical Acceptance Applicability\n\n' + result.supported.join('\n\n') + '\n\n' +
  result.finding.statement + ' ' + result.finding.exact_runner_condition + ' ' + result.finding.implication + '\n\n' +
  'Original named Python evidence reused;3 frozen inputs current-equal,no behavior rerun or new coverage credit. Local Markdown links resolve.\n\n' + result.remaining + '\n\n' +
  '970 runs/457 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven. Windows USER_EXCLUDED_NOT_TESTED.\n');
append('coordination-requests.jsonl', [{ request_id: 'W5-SUPPORT-V4-ACCEPTANCE-20261025', report, status: result.status,
  owner: 'SOP runtime/acceptance/documentation owner', finding: result.finding, cross_chat_message_sent: false, whole_clause_pass: false }]);
append('changes.jsonl', [{ id: 'W5-SUPPORT-V4-ACCEPTANCE-20261025', production: [], new_runs: [], w5_runs: 970, queue_rows: 457, whole_clause_pass: false }]);
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!row.subrequirement_id?.startsWith('support-product/CODE/')) continue;
  row.support_v4_acceptance_20261025 = { report, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 support v4 acceptance source review:historical lease-PASS and deployment runner expect original-token expired submit refusal;current Runtime/named proof allow reconciliation.Original frozen3 inputs equal;no rerun,current deployment PASS withheld.970 runs/457 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 970, coordination: 457, documents: 1, behavior_rerun: false, frozen_current_equal: 3, finding: result.finding.classification }));
