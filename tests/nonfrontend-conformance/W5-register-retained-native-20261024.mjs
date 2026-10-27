import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const privateRoot = join(artifacts, 'private-retained-native-20261024-b');
const native = json(join(privateRoot, 'receipt.json'));
const review = json(join(privateRoot, 'review.json'));
assert.equal(native.exit_code, 0); assert.equal(native.counts.pass, 1);
assert.equal(native.trace.length, 12); assert.deepEqual(native.drift, []);
assert.equal(review.comparisons.length, 12); assert.equal(review.retained_stats_before_after_equal, 873);
const disposition = json(join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/retained-evidence-disposition-20261024.json'));
const reused = [];
for (const row of disposition.source_review_dispositions.filter(row => row.correspondence.some(item => !item.bytes_equal))) {
  const old = row.existing_independent_review;
  const previous = json(old.report);
  const group = [...(Array.isArray(previous.groups) ? previous.groups : []),
    ...(Array.isArray(previous.source_review_groups) ? previous.source_review_groups : [])].find(item => item.id === old.group);
  assert.ok(group); assert.equal(group.disposition, old.disposition);
  reused.push({ facet: row.id, report: old.report, group: old.group, disposition: group.disposition });
}
assert.equal(reused.length, 12);
const cli = json(join(base, 'reviews/w6-cli-code-959-independent-20261024.json'));
assert.equal(cli.anchors.length, 9); assert.equal(cli.behavior_rerun, false);
const cronRoots = ['', '-b', '-c'].map(suffix => join(artifacts, 'cron-pending-claim-drain-20261024' + suffix));
const cronRuns = cronRoots.map((root, index) => {
  const receipt = json(join(root, 'receipt.json'));
  assert.equal(receipt.exit_code, index === 2 ? 0 : 1);
  assert.deepEqual(receipt.counts, { tests: 2, pass: index === 2 ? 2 : 0, fail: index === 2 ? 0 : 2, cancelled: 0, skipped: 0 });
  assert.deepEqual(receipt.drift, []);
  return { ...receipt, run_id: receipt.run_id + '-' + 'abc'[index], receipt: join(root, 'receipt.json'),
    classification: index === 2 ? 'AUTHOR_EXECUTED_BOUNDED_PENDING_CLAIM_DRAIN' : 'FIXTURE_FAILURE_RETAINED_NOT_PRODUCT_RED',
    review_report: 'reviews/cron-pending-claim-drain-20261024.md' };
});
const nativeSetupRoot = join(artifacts, 'private-retained-native-20261024');
const nativeSetup = json(join(nativeSetupRoot, 'receipt.json'));
assert.equal(nativeSetup.exit_code, 1); assert.deepEqual(nativeSetup.trace, []);
const runs = [...cronRuns,
  { ...nativeSetup, run_id: nativeSetup.run_id + '-setup', classification: 'PRIVATE_COPY_MODULE_CONFIG_FAILURE_NO_BEHAVIOR_ASSERTION',
    receipt: join(nativeSetupRoot, 'receipt.json'), review_report: 'reviews/w6-retained-native-independent-20261024.md' },
  { ...native, receipt: join(privateRoot, 'receipt.json'), review_report: 'reviews/w6-retained-native-independent-20261024.md' }];
const observations = [
  { file: 'src/composition/runtimePorts.ts', conclusion: 'Actual adapter objects retain validated selection. Default scope uses original sessionId; existing model/tool/context calls remain delegated. composeToolPorts does not copy nonenumerable metadata; no all-caller claim.' },
  { file: 'src/composition/domainPorts.ts', conclusion: 'Selection is optional for compatibility. Selected discovery/management/call objects attach records before freeze; no-selection callers return original ports without fabricated lifetime. Existing operation/error dispatch remains domain-owned. This does not certify absent dependency/capability metadata.' },
  { file: 'src/composition/types.ts', conclusion: 'Named ModulePortSelection reuses ModuleAssemblyScope; literal MODULE_DOMAIN_IDS is frozen. Readonly is shallow at the type boundary; downstream validation clones and recursively freezes its record.' },
  { file: 'src/composition/portAssembly.ts', conclusion: 'Required methods are checked before singleton validation. Metadata is on the exact object through a private symbol descriptor, nonenumerable/nonwritable/nonconfigurable. Duplicate attachment refuses. validateModuleAssembly clones and freezes records; supplied moduleId/instancePolicy defaults remain explicit. No remote-policy or full graph acceptance.' },
  { file: 'src/cli/createLocalGateway.ts', conclusion: 'Root keeps existing assembly records and returns frozen array copies. SOP Knowledge and Skill paths supply explicit operation/project scope; Skill mutation reuses original operationId. Test hooks are forwarded. Skill management record retention on the port does not establish inclusion in the root inventory or a complete manifest; hooks may throw.' },
  { file: 'src/cli/ProjectRuntimeRegistry.ts', conclusion: 'Only three optional observation callback declarations and forwarding hunks differ. No new runtime lease/invalidation/model operation algorithm appears in these patches. No callback-containment claim.' },
  { file: 'src/cli/ProjectSessionRuntimeBundle.ts', conclusion: 'Actual Skill/Knowledge/descriptor selection records are collected. Descriptor-only scope is operation. Publication hook runs before toolsTransferred; catch retains existing resources.release rollback and AggregateError. Disposal notification follows actual registry.dispose. Full callback schedule and remote capabilities remain unaccepted.' },
];
let patch = '*** Begin Patch\n';
function add(path, value) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const w6Result = { id: 'W5-W6-RETAINED-NATIVE-INDEPENDENT-20261024', status: 'INDEPENDENT_BOUNDED_REVIEW_COMPLETE',
  authority: 'Coordinator 22:25 limited delivery', comparisons: review.comparisons, observations,
  source_delta_files: 7, source_delta_pairs: 12, reused_source_groups: reused,
  source_behavior_runs: 0, new_native_suffix: { receipt: join(privateRoot, 'receipt.json'), counts: native.counts,
    source_files: 866, copied_files: 869, retained_stats_unchanged: 873, trace: native.trace },
  setup_failure: { receipt: join(nativeSetupRoot, 'receipt.json'), reason: 'Private copy omitted package.json/tsconfig/lockfile outside manifest.files; tsx selected CJS and rejected dependency top-level await. No behavior assertion ran. Original failed copy retained; successor copies exact frozen metadata.' },
  cli_958_959_mapping: { report: 'reviews/w6-cli-code-959-independent-20261024.md', structured: 'reviews/w6-cli-code-959-independent-20261024.json',
    id: cli.id, facets: [...new Set(cli.anchors.map(item => item.facet))], anchors: 9, frozen_equal: true, rerun: false,
    author_pending_text: 'Historical pending mapping superseded by existing exact W5 source receipt; no W6 edit' },
  evidence_correction: { records: ['source-reviews-1226', 'http-source-review-1225'], disposition: 'STRUCTURAL_ANCHOR_CHECK_ONLY',
    independently_read_generators: ['source-reviews-reconcile-1226.mjs', 'http-source-reconcile-1225.mjs'], behavior_tests: 0,
    explanation: 'Generators assert source text includes anchors and synthesize TAP-shaped lines; manifests reference current workspace without freezing source. Not behavior or independent semantic review.' },
  no_actionable_new_finding_in_inspected_deltas: true, original_ENOTEMPTY_overlap: 'NOT_REPRODUCED',
  original_1645_native2_repair686_rerun: false, whole_U02_accepted: false, parent_acceptance: 0,
  whole_clause_pass: false, production_writes: 0, w6_writes: 0, cross_chat_message_sent: false,
  windows: 'USER_EXCLUDED_NOT_TESTED' };
add(join(base, 'reviews/w6-retained-native-independent-20261024.json'), JSON.stringify(w6Result, null, 2));
add(join(base, 'reviews/w6-retained-native-independent-20261024.md'), `# W6 Retained Deltas And Native Lock Suffix

Independent bounded review of the Coordinator22:25 delivery. No newly actionable finding in the seven inspected files. Twelve stored old/current patches exactly equal freshly read diffs; all seven current files equal the typed startup frozen candidate. Read complete changed hunks, plus original validator freeze and session rollback context. This is source review, not twelve behavior tests or whole-file style acceptance.

${observations.map(item => '- ' + item.file + ': ' + item.conclusion).join('\n')}

Original source groups remain references only:4820/1074 HTTP,4900/1112 A2A,4940/1153 channels,4980/1178 public host. All twelve affected facet-to-group mappings were checked in retained W5 JSON. Their original frozen scope and limits remain; this delta review adds no method evidence or automatic full-facet acceptance. Other unchanged source groups and global scope accounting were not rerun.

CLI958/959 already has exact W5 source receipt W5-W6-CLI-CODE-959-20261024 in reviews/w6-cli-code-959-independent-20261024.md/.json. It maps all three cli-host/CODE facets through nine source observations, actual lifecycle-region review and current=frozen713. The existing7/7 behavior receipt was reused, not rerun; full author66/whole CLI was not inherited. Retained-disposition text saying no exact source-review receipt selected is stale mapping, not a new blocker. Cron multiwriter choice is resolved separately.

Read both1225/1226 generators:they read current source,check anchor inclusion,and write TAP-shaped text plus source-path manifests. Correct role is STRUCTURAL_ANCHOR_CHECK_ONLY. No production behavior or source freeze occurs there. Retain historical outputs; do not count them as independent semantic review or behavior tests.

New native suffix:${privateRoot}/receipt.json. Exact author-frozen test executed alone in a private W5 copy:1/1 exit0,fail/cancel/skip0;866 manifest files plus exact frozen package.json/tsconfig.json/pnpm-lock.yaml,borrowed read-only dependencies. Candidate drift0;873 author file size/mtime records unchanged. Initial private-copy load failure is preserved separately at ${nativeSetupRoot};missing module metadata caused CJS/top-level-await transform refusal before assertions. Successor copies all three metadata files without production/test modification.

Actual default Gateway/native FileRunRegistry acquired two wx FileHandles,each native lock existed while disposal stayed pending,and both unlink calls completed. Native recovery persisted interrupted revision2,settled at trace9,Gateway disposal resolved at10,root rm entered11 and resolved12 with maxRetries0. Root stayed absent after an event-loop turn. Raw sparse-candidate warnings and approval ERR_SQLITE_ERROR remain in the log and do not accept unrelated services.

This verifies post-drain removal ordering under barriers after native open. It does not reproduce original R03-13 concurrent ENOTEMPTY or certify crash/cross-process/all-native-resource behavior. W4-U02 whole original counterexample remains open. Old1645/native2/2/repair686 were not rerun. No W6/production edit,cross-owner request or cross-chat send;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
add(join(base, 'reviews/cron-pending-claim-drain-20261024.md'), `# Cron Pending Claim Drain

Final private candidate2/2 exit0,fail/cancel/skip0,current604 copied source files unchanged. Sole explicit test-root strict noEmit0 diagnostics/1357 sources. Test tests/nonfrontend-conformance/W5-cron-pending-claim-drain-20261024.spec.ts;receipt ${cronRuns[2].receipt}. No production repair.

Native runtime/start/store/scheduler fire is held immediately before original withTaskExecutionLock acquisition. Scheduler tick returns with activeRuns0 and no submit. stop remains pending and refuses late run-now. Success path releases native lock acquisition after stop:the previously admitted turn submits once,no shutdown abort was sent because initial active snapshot was empty,and stop waits its original held turn. Voluntary completion produces one completed history,deletes once task,closes original session once,clears original override,and native lock reacquisition succeeds.

Refusal path throws a controlled exact Error before native acquisition. stop remains pending until release,then rejects AggregateError.errors=[original Error],performs no submission/history,and closes original scheduled-task session once. Scheduled record remains;override is cleared and lock can be acquired. This covers promise ownership and local drain,not cancellation of pending acquisition or physical model/session abort.

Earlier isolated fixtures remain preserved:attempt a omitted logger.info and failed during startup;attempt b queried a nonexistent public override getter and expected bare Error instead of documented Fire AggregateError. Neither is a product red. Final uses the actual borrowed SessionConfigOverrides and asserts exact Error identity inside AggregateError. No historical red replacement,no cross-process claim beyond existing dedicated CAS evidence,no whole lifecycle acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false.
`);
add(join(base, 'reviews/cron-pending-claim-drain-20261024.json'), JSON.stringify({ id: cronRuns[2].run_id,
  runs: cronRuns, focused_types: { diagnostics: 0, sources: 1357, noEmit: true, sole_root: true },
  claim: 'Pending fire promise owned before activeRuns registration; stop drains success/refusal and retains exact error in AggregateError',
  no_pending_abort_claim: true, production_writes: 0, whole_clause_pass: false }, null, 2));
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: w6Result.id, status: w6Result.status, report: 'reviews/w6-retained-native-independent-20261024.md',
    source_pairs: 12, source_files: 7, native_suffix: '1/1 exit0', cli_958_959_existing_mapping: cli.id,
    original_physical_overlap: 'NOT_REPRODUCED', old_1645_native2_repair686_rerun: false,
    request: 'Coordinator consume bounded delta review, existing CLI source receipt and new native suffix; retain anchor-only1225/1226 and original U02 stronger gap.',
    cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: cronRuns[2].run_id, status: 'AUTHOR_EXECUTED_BOUNDED_DRAIN_W4_REVIEW_PENDING',
    report: 'reviews/cron-pending-claim-drain-20261024.md', request: 'Review two pending-claim drain assertions only; retain CR19 capacity red and no pending-claim cancellation guarantee.',
    cross_chat_message_sent: false, whole_clause_pass: false },
]);
const clauseFile = join(base, 'clauses.jsonl');
for (const line of read(clauseFile).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.pending_claim_drain_20261024 = { report: 'reviews/cron-pending-claim-drain-20261024.md',
      receipt: cronRuns[2].receipt, counts: '2/2', original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauseFile, line, JSON.stringify(row));
  }
}
const totalRuns = read(join(base, 'runs.jsonl')).trimEnd().split('\n').length + runs.length;
const totalQueue = read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length + 2;
const checkpoint = '2026-10-24 retained/native checkpoint:Coordinator22:25 limited W6 delivery independently reviewed7 files/12 exact semantic deltas;old source groups reference-only. New native suffix1/1 actual lock acquisition/unlink -> recovery settled -> dispose -> rm;original ENOTEMPTY overlap NOT_REPRODUCED. CLI958/959 existing exact W5 source receipt located,no rerun.1225/1226 anchor-only correction retained. Cron pending-claim stop success/refusal2/2 strict0/1357;three private setup/fixture failures preserved. No production/W6/cross-chat writes;' + totalRuns + ' runs/' + totalQueue + ' queue/531 clauses;whole_clause_pass=false;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, checkpoint + '\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ totalRuns, totalQueue, deltaFiles: 7, deltaPairs: 12, native: native.counts, cron: cronRuns[2].counts }));
