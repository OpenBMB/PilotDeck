import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 964); assert.equal(rows('coordination-requests.jsonl').length, 452);
const receipt = join(artifacts, 'private-extension-rollback-shutdown-independent-20261025/receipt.json'), run = json(receipt);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(run.source_files, 903); assert.equal(run.controlComparison.common, 902); assert.deepEqual(run.controlComparison.changed, []);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const selectors = [
  { name: 'cron-gateway-process-cas-20261025', suffix: 'a',
    test: 'tests/nonfrontend-conformance/W5-cron-gateway-process-cas-20261025.spec.ts',
    selector: 'W5 independent local Gateways preserve public Cron expectedRevision across native process writers' },
  { name: 'cron-trace-enabled-query-20261025', suffix: 'b',
    test: 'tests/nonfrontend-conformance/W5-cron-trace-enabled-query-20261025.spec.ts',
    selector: 'W5 enabled native runtime trace does not replay original Cron mutation facts into durable Gateway entity queries' },
].map(item => {
  const folder = join(artifacts, 'r3300-' + item.name + '-' + item.suffix), receipt = join(folder, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0);
  assert.ok(read(join(folder, item.test)).includes("test('" + item.selector + "'"));
  assert.ok(read(run.artifact).includes('ok 1 - ' + item.selector));
  assert.ok(readFileSync(join(root, item.test)).equals(readFileSync(join(folder, item.test))));
  const types = json(join(folder, 'focused-types-3810.json')); assert.equal(types.diagnostics, 0);
  const candidate = json(run.candidate);
  const current_drift = candidate.files.filter(file => !existsSync(join(root, file)) || !readFileSync(join(root, file)).equals(readFileSync(join(folder, file))));
  return { ...item, run_id: run.run_id, frozen_root: folder, candidate: run.candidate, receipt, raw_log: run.artifact,
    focused_types: join(folder, 'focused-types-3810.json'), frozen_files: candidate.files.length, current_drift,
    command: run.command, selected_counts: run.counts, exact_test_file_current_equal: true,
    selector_flag_in_original_command: false, original_command_scope: 'One test file containing one named assertion;no name-pattern flag used',
    whole_clause_pass: false };
});
const duplicateGroups = [
  { latest: 'W5-W6-TELEMETRY-ATOMIC-INDEPENDENT-20261025', earlierReport: 'reviews/w6-telemetry-atomic-persist-independent-20261025.json',
    earliestReport: 'reviews/w6-telemetry-storage-independent-20261025.json', kind: 'atomic-persist' },
  { latest: 'W5-W6-TELEMETRY-RETRY-INDEPENDENT-20261025', earlierReport: 'reviews/w6-telemetry-persist-retry-independent-20261025.json',
    earliestReport: 'reviews/w6-telemetry-storage-independent-20261025.json', kind: 'persist-retry' },
].map(item => {
  const latest = rows('runs.jsonl').find(row => row.run_id === item.latest); assert.ok(latest);
  const previous = json(join(base, item.earlierReport));
  const early = json(join(base, item.earliestReport)).receipts.find(row => row.receipt.includes('/' + item.kind + '/'));
  assert.ok(early); assert.equal(previous.run.counts.pass, 2); assert.equal(early.counts.pass, 2);
  const latestCandidate = json(latest.candidate), previousCandidate = json(previous.run.candidate);
  assert.deepEqual(latestCandidate.files, previousCandidate.files);
  for (const file of latestCandidate.files) assert.ok(readFileSync(join(latest.cwd, file)).equals(readFileSync(join(previous.run.cwd, file))), file);
  return { ...item, prior_run_id: previous.run.run_id, earliest_run_id: early.run_id,
    duplicate_input_files_equal: latestCandidate.files.length, new_coverage_credit: 0,
    disposition: 'REPEATED_EXECUTION_RETAINED_NOT_NEW_COVERAGE', actual_execution_row_preserved: true };
});
const report = 'reviews/w6-extension-rollback-shutdown-independent-20261025.md';
const review = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX', receipt, run_id: run.run_id,
  counts: run.counts, source_files: 903, controls_common_equal: 902, controls_rerun: false,
  initial_fixture_only_delta: run.initial_fixture_only_delta, initial_is_product_red: false,
  evidence: run.evidence, boundary: run.boundary, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(review, null, 2));
add(join(base, report), `# W5 Extension Rollback Shutdown Independent Suffix\n\nINDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX. fixture2 original two Gateway barrier/refusal assertions independently2/2. Frozen903 inputs all current-equal;902 common inputs equal preceding42-control candidate,only suffix fixture added.42 controls not rerun. Author source,fixture1/2 logs/receipts/manifests and evidence retained byte/mtime unchanged.\n\nHeld candidate rollback keeps original reload and both close calls pending. Fresh refresh rejects without new build;selected/unrelated published runtimes remain active,abort signals live and published disposal count0. Release makes management and shutdown reject;shutdown retains exact refresh failure and,for refusal,original cleanup Error. Repeated/later close retains lifecycle Error identity. No blocking finding in these two schedules.\n\nFixture1 initial1/2 is not product red/green:no production delta and product checks already pass. Exact only correction changes separate direct registry cleanup expectation to success and labels failed-candidate recovery unclaimed. Direct fixture cleanup disposes published generations1/2;failed candidate generation3 cleanup refusal is not retried or physically resolved by that cleanup.\n\n${run.boundary}\n\nReceipt:${receipt}. No strict rerun for mjs-only suffix. No production/W6 edits,provider business call,network/account effect,build,subagent or cross-chat send.965 runs/453 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
add(join(base, 'reviews/cron-gateway-cas-trace-selector-handoff-20261025.json'), JSON.stringify({ selectors,
  excluded_trace_fixture: { receipt: join(artifacts, 'r3300-cron-trace-enabled-query-20261025-a/receipt.json'),
    counts: { tests: 1, pass: 0, fail: 1 }, type_diagnostics: 1, reason: 'Required CronUpdateInput.schedule omitted;not product defect' },
  actual_cross_chat_send: false, whole_clause_pass: false }, null, 2));
add(join(base, 'reviews/cron-gateway-cas-trace-selector-handoff-20261025.md'), '# W5 Original Frozen Cron Gateway Selectors\n\n' + selectors.map(item => `Selector:${item.selector}\n\nFrozen:${item.frozen_root}\n\nManifest:${item.candidate}\n\nReceipt:${item.receipt}\n\nRaw:${item.raw_log}\n\nTypes:${item.focused_types}\n\nOriginal command ran one test file with one named assertion,no --test-name-pattern flag.1/1,strict0/1491;current frozen differences:${JSON.stringify(item.current_drift)}.\n`).join('\n') + '\nTrace a remains excluded missing-required-schedule fixture0/1/type1. Review trace b only. Gateway CAS uses local public facade in two OS processes,not WebSocket/HTTP;trace query verifies unavailable durable domain history,not an implemented replay repair. Original frozen roots/logs/receipts unchanged;no behavior rerun or cross-chat send.\n');
add(join(base, 'reviews/telemetry-repeat-evidence-correction-20261025.json'), JSON.stringify({ duplicates: duplicateGroups,
  correction: 'Two latest telemetry2/2 reruns duplicate already-registered independent original assertions. Keep actual run totals/receipts but assign zero new coverage credit. No new defect,repair or independent acceptance category.', whole_clause_pass: false }, null, 2));
add(join(base, 'reviews/telemetry-repeat-evidence-correction-20261025.md'), '# W5 Repeated Telemetry Evidence Correction\n\nLatest atomic/retry2/2 executions repeat original assertions already independently registered at871 and922 checkpoints. Six inputs each equal their prior independent candidates. Actual run/log/receipt rows remain preserved;these two repeats add zero new coverage and no new repair/acceptance. Their narrow conclusions remain valid but do not represent newly missing evidence. JSON names original and repeated run IDs. No prior evidence removed or rewritten.\n');
append('runs.jsonl', [{ ...run, receipt, review_report: report, evidence_classification: review.status }]);
append('coordination-requests.jsonl', [{ request_id: run.run_id, receipt, report, status: review.status,
  cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 delegated extension rollback/shutdown fixture2 independently2/2,903 current-equal inputs/902 common control-equal,42 controls not rerun;initial1/2 fixture-only correction.Original frozen Cron Gateway CAS/trace b selectors handed off locally.Telemetry latest repeats retained with zero new coverage credit.965 runs/453 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
