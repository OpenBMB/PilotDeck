import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const runs = ['', '-b'].map((suffix, index) => {
  const root = join(artifacts, 'W5/ao-apply-input-20261024' + suffix);
  const r = JSON.parse(read(join(root, 'receipt.json'))), log = read(r.artifact);
  assert.equal(r.exit_code, 1); assert.equal(r.counts.fail, 2); assert.equal(r.counts.pass, index);
  assert.equal(r.counts.cancelled, 0); assert.equal(r.counts.skipped, 0); assert.deepEqual(r.drift, []);
  for (const [key, value] of Object.entries(r.counts)) assert.ok(log.split('\n').includes(`# ${key} ${value}`));
  return { ...r, run_id: r.run_id + '-' + 'ab'[index], receipt: join(root, 'receipt.json'),
    classification: 'AUTHOR_EXECUTED_PRODUCT_COUNTEREXAMPLES', review_report: 'reviews/ao-apply-input-20261024.md' };
});
const final = runs.at(-1), manifest = JSON.parse(read(final.candidate));
assert.ok(manifest.files.every(file => readFileSync(join(final.cwd, file)).equals(readFileSync(join(cwd, file)))));
const id = 'W5-AO-25';
assert.equal(read(join(base, 'defects.jsonl')).split('\n').filter(Boolean).some(line => JSON.parse(line).id === id), false);
const finding = { id, canonical_id: id, priority: 1, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  owner: 'W5 Always-On provider/runtime owner; coordinator disposition and W4 independent review pending',
  summary: 'Admitted apply retains mutable caller input: standalone can switch project/cycle before acquisition; direct enabled runtime can use a later project cwd with the original cycle/session.',
  source: ['src/always-on/runtime/createApplyHandler.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'],
  test: 'tests/nonfrontend-conformance/W5-ao-apply-input-20261024.spec.ts', first_red: runs[0].run_id,
  receipt: runs[0].receipt, confirmation: final.receipt, report: 'reviews/ao-apply-input-20261024.md',
  authority: 'docs/architecture/module-entity-contract.zh.md:193,306,547 input ownership and immutable-input evidence; retain original admitted identity through await.',
  proven: 'Standalone published by actual disabled-AO bundle selects later project storage and cycle after immediate caller mutation, then safely returns missing_workspace. Direct native enabled runtime reads original cycle, holds its native lookup, and dispatches original apply session/run with later cwd after mutation; controlled unknown result persists original uncertainty and original close/override cleanup completes. Native manager contrast snapshots scalars and preserves original missing-cycle identity.',
  remaining: 'No real model/tool/channel effect, authorization bypass or wire caller mutation shown. Enabled Manager copies input synchronously and its missing-cycle contrast passes; no affected enabled Gateway/Manager claim. No production repair or whole-clause acceptance.',
  source_anchors: [
    { path: 'src/always-on/runtime/createApplyHandler.ts', line: 151, text: 'Promise.resolve().then(() => execute(input))' },
    { path: 'src/always-on/runtime/AlwaysOnRuntime.ts', line: 364, text: 'await this.cycleStore.getRecord(input.workCycleId)' },
    { path: 'src/always-on/runtime/AlwaysOnRuntime.ts', line: 379, text: 'projectRoot: input.projectKey' },
    { path: 'src/always-on/runtime/AlwaysOnManager.ts', line: 219, text: 'return runtime.applyCycle({' },
  ], production_repair: false, repair_authorized: false, whole_clause_pass: false };

const runtimeFile = 'src/cron/runtime/CronRuntime.ts';
const ast = ts.createSourceFile(runtimeFile, read(join(cwd, runtimeFile)), ts.ScriptTarget.Latest, true);
const calls = [];
function visit(node) { if (ts.isCallExpression(node) && node.expression.getText(ast) === 'domainModuleAssembly') calls.push(node); ts.forEachChild(node, visit); }
visit(ast);
const call = calls.find(node => node.arguments[0].getText(ast).includes('moduleId: "CronControlPort"'));
const dependency = call.arguments[0].properties.find(node => node.name?.getText(ast) === 'dependencies');
assert.ok(dependency); assert.equal(dependency.getText(ast).includes('withTaskExecutionLock'), false);
assert.ok(read(join(cwd, 'src/cron/runtime/CronProjectStorageProvider.ts')).includes('Partial<Pick<CronTaskStore, "withTaskExecutionLock">>'));
const assembly = { id: 'W5-CRON-OPTIONAL-LOCK-ASSEMBLY-20261024', classification: 'STATIC_SOURCE_DECLARATION_GAP',
  source: runtimeFile, dependency_line: ast.getLineAndCharacterOfPosition(dependency.getStart(ast)).line + 1,
  dependency_expression: dependency.getText(ast), optional_capability: 'withTaskExecutionLock',
  consumed_at: ['CronFire.ts:79-80', 'CronRuntime.ts:584', 'CronRuntime.ts:652', 'CronRuntime.ts:720'],
  declared: false, execution_failure_claimed: false, new_behavior_runs: 0, whole_clause_pass: false };

const author = JSON.parse(read(join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/cli-code-review-958.json')));
const source = read(join(cwd, author.source));
const frozen = join(artifacts, 'W6/remediation/automation-fallback-713', author.source);
assert.equal(source, read(frozen));
const anchors = author.reviews.flatMap(review => review.observations.map(item => {
  const text = source.split('\n')[item.line - 1]; assert.ok(text.includes(item.anchor));
  return { facet: review.facet_id, ...item, exact_anchor_verified: true };
}));
assert.equal(anchors.length, 9);
const receipt = JSON.parse(read(join(artifacts, 'W5/r3520-fallback-713-a/receipt.json')));
const log = read(receipt.artifact);
assert.equal(receipt.exit_code, 0); assert.equal(receipt.counts.pass, 7);
for (const anchor of receipt.passing) assert.ok(log.split('\n').includes(anchor));
const w6 = { id: 'W5-W6-CLI-CODE-959-20261024', disposition: 'INDEPENDENT_BOUNDED_SOURCE_REVIEW',
  source: author.source, frozen_equal: true, author_reviews: 'W6/remediation/cli-code-review-958.json;cli-code-review-959.md',
  anchors, reused_receipt: join(artifacts, 'W5/r3520-fallback-713-a/receipt.json'),
  behavior_rerun: false, current_full_closure_accepted: false, new_groups: 0, whole_clause_pass: false };

let patch = '*** Begin Patch\n';
function add(file, content) { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-apply-input-20261024.md'), `# Always-On Apply Input Ownership

OPEN_AUTHOR_COUNTEREXAMPLE ${id}. Original private candidate0/2 exit1; successor adds one native Manager contrast,1/3 exit1 with the same two intended reds. Both input candidates remain separate and preserved. Final649 source files equal current checkout; borrowed read-only node_modules is not independently frozen. Strict sole-root noEmit0 diagnostics/1491 sources, including the final three-case fixture. No production repair.

Standalone:the actual ProjectAutomationBundle with config:{} publishes its native fallback. Two real native project stores each contain one cycle without workspace cwd. Immediately after applyCycle(original project,cycle-0), caller input is changed to later project/cycle-1. The deferred handler acquires only later project storage and reads cycle-1,returns missing_workspace,and performs no Gateway submit/abort/close or cycle-index rewrite. This proves changed selection at the provider boundary without any apply business effect. It does not prove a foreign project was authorized or modified.

Direct enabled runtime:a native original cycle,plan and snapshot workspace are seeded. Its first original cycle read is gated after delegating to the native read;caller then changes projectKey/name/cycleId. The original cycle is retained,original discovery lock/session/run identity is used,but submit observes session override cwd=later project. The narrow local Gateway yields controlled result_unknown and executes no model/tools. Original cycle remains result_unknown,plan index and both project files are unchanged;original session close happens once and override/lock cleanup completes before the intended assertion fails. Changing workCycleId after the read does not change that already-read cycle;only the later-used root/name remain mutable here.

Manager contrast:actual createAlwaysOnManager synchronously copies projectKey,workCycleId,projectName into a fresh object before runtime.applyCycle. A held original missing-cycle read followed by caller mutation still returns original-cycle not found and one original-cycle read. This green limits the claim:the same mutable-object schedule is not shown to affect the enabled Manager/Gateway path. InProcessGateway currently forwards its object to the selected control;only the disabled bundle fallback path was exercised through publication here,not full Gateway ingress or SDK wire mutation.

Source:createApplyHandler149-154 registers pending work but invokes execute(input) in a microtask without a command snapshot. AlwaysOnRuntime364 awaits original cycle and369 awaits plan index,then378-379 rereads caller projectName/projectKey. Manager219-223 makes a scalar snapshot. Contract193/306/547 requires immutable input evidence and retained operation attribution. Existing abort-input AO24 and plan-tool AO23 cover other commands;they do not close this apply boundary. Coordinator should assign original provider/runtime owner;W5 does not repair production in this continuation.

Original receipt:${runs[0].receipt}
Final receipt:${final.receipt}
Final log:${final.artifact}

No physical cancellation,remote model/channel effect,authorization bypass,cross-process storage,crash/fsync or full lifecycle acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;all runner/compiler handles terminal.
`);
add(join(base, 'reviews/ao-apply-input-20261024.jsonl'), JSON.stringify({ ...finding, runs,
  focused_types: { diagnostics: 0, sources: 1491, noEmit: true, scope: 'Current workspace final sole test root' } }));
add(join(base, 'reviews/cron-optional-lock-assembly-20261024.json'), JSON.stringify(assembly, null, 2));
add(join(base, 'reviews/cron-optional-lock-assembly-20261024.md'), `# Cron Optional Task Lock Declaration

STATIC_SOURCE_DECLARATION_GAP;no behavior runner or new defect count. CronTaskStorePort now includes optional withTaskExecutionLock. Actual native storage supplies it and Fire/recovery/migration/session cleanup conditionally consume it. CronRuntime constructor's options.store declaration at104 still lists only seven pre-existing methods;the borrowed provides and runtime requires therefore omit this selected capability. Default provider construction records provider.create only and does not describe the returned store's lock capability. DomainModuleAssembly validates supplied lists and gives both records empty capability arrays;it does not discover optional runtime methods.

This is a precise manifest reconciliation request under authority-manifest requires/optionalCapabilities,not evidence that native locking failed or that injected legacy stores must implement it. Existing same-task claim/live-owner behavior remains bounded green;optional stores intentionally retain their previous behavior.3470 tests verify public CronControlPort method exhaustiveness,not transitive optional store capability. Owner must decide how selected native support versus absent injected support is exposed in the equivalent assembly record. W5 makes no metadata or contract change. No wire/protocol version,automatic fallback requirement or parent acceptance is invented. Whole clause false;Windows USER_EXCLUDED_NOT_TESTED.
`);
add(join(base, 'reviews/w6-cli-code-959-independent-20261024.json'), JSON.stringify(w6, null, 2));
add(join(base, 'reviews/w6-cli-code-959-independent-20261024.md'), `# W6 CLI Lifecycle Source Review

INDEPENDENT_BOUNDED_SOURCE_REVIEW of ProjectAutomationBundle.ts. Current source equals exact frozen713. All nine958 observation line anchors resolve;read current start/admitLifecycle/stopOwnedGeneration and fallback seal/drain paths directly. No behavior rerun or new independent group. Existing W5 frozen7137/7 exact passing anchors are retained;native717 remains a separate earlier independent supplement. Full author66/66 is not inherited.

The unknown[] failure list and combineFailure retain arbitrary original rejection values. admitLifecycle registers ownership before provider callbacks;sealFallbackControls caches a shared Promise before calling provider stop,including synchronous reentry. The void catch at476 handles early rejection while the same rejected Promise stays in the map;allSettled later observes it,returns the original reason and removes only successful controls. Bundle owns provider generation composition and retained control handles;it does not implement a second scheduler/apply event writer. This supports the named language/design source observations within the changed region. It is not full-file lint/style certification or all-generation behavior acceptance.

The author references Google TS and Clean Code guidance;this review independently checks the concrete current source and repository ownership/error semantics,not whether those external documents were freshly fetched. No newly actionable finding in the inspected lifecycle/handle region.959's native Cron writer-decision-pending text is historical:the user chose multi-writer and later W5 candidates exist. New Cron capacity red CR19 and AO apply-input AO25 belong original domain implementations and are not repaired/accepted by this bundle source review. No QQ/HTTP changes,production edit,W6 write or cross-chat message;whole_clause_pass=false.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'defects.jsonl'), [finding]);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: final.run_id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPOSITION_REQUIRED', finding: id,
    report: finding.report, receipt: final.receipt, request: 'Assign original AO provider/runtime owner to retain admitted apply fields across deferred acquisition and held reads. Preserve two reds and actual Manager snapshot contrast; no W5 production repair.', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: assembly.id, status: assembly.classification, report: 'reviews/cron-optional-lock-assembly-20261024.md',
    request: 'Cron assembly owner reconcile selected optional withTaskExecutionLock capability in equivalent dependency records; source gap only, no mandatory injected-store or runtime repair inferred.', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: w6.id, status: w6.disposition, report: 'reviews/w6-cli-code-959-independent-20261024.md',
    resolves_source_request: 'W5-W6-CLI-CODE-959', behavior_rerun: false, cross_chat_message_sent: false, whole_clause_pass: false },
]);
const clauseFile = join(base, 'clauses.jsonl');
for (const line of read(clauseFile).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/CONF/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.apply_input_20261024 = { finding: id, report: finding.report, original_red: runs[0].receipt,
      contrast: final.receipt, disposition: 'OPEN_AUTHOR_COUNTEREXAMPLE_MANAGER_CONTRAST_BOUNDED_GREEN', original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauseFile, line, JSON.stringify(row));
  } else if (row.subrequirement_id === 'cron/MAN/INVENTORY') {
    row.optional_task_lock_declaration_20261024 = { report: 'reviews/cron-optional-lock-assembly-20261024.md', disposition: assembly.classification, original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauseFile, line, JSON.stringify(row));
  }
}
const update = '2026-10-24 apply/assembly checkpoint:AO25 original two input-ownership reds0/2 retained;successor1/3 adds passing actual Manager scalar-snapshot contrast. Standalone switches project/cycle before deferred acquisition;direct runtime retains original session/cycle but observes later cwd. Strict0/1491. Cron optional task-lock capability declaration source gap separately recorded;no execution defect inferred. W6 CLI959 nine anchors/current713 bytes independently source-reviewed with existing7/7 receipt only,no rerun/new group. 802 run rows/315 queue rows;whole_clause_pass=false;goal ACTIVE. No production/W6 edit or cross-chat send.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), first = read(file).split('\n')[0]; replace(file, first, first + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ finding: id, runs: runs.map(r => r.counts), manifest_files_equal: manifest.files.length, w6_anchors: anchors.length }));
