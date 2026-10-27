import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const first = join(artifacts, 'ao-public-partial-unknown-successor-20261025'), out = first + '-b';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const runs = [first, out].map(path => json(join(path, 'receipt.json')));
const types = [first, out].map(path => json(join(path, 'types-receipt.json')));
const manifests = [first, out].map(path => json(join(path, 'candidate.json')));
assert.deepEqual(runs.map(run => [run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit]), [[0, 1, 1, true], [1, 0, 0, true]]);
assert.deepEqual(types.map(type => [type.selectedDiagnostics, type.otherDependencyDiagnostics, type.exit_code]), [[2, 0, 2], [0, 0, 0]]);
for (const run of runs) assert.deepEqual(run.drift, []);
for (const row of manifests[1].inputs) assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file);
const sourceDifferences = manifests[1].inputs.filter(row => {
  const previous = join(manifests[0].candidate, row.file);
  return !existsSync(previous) || !readFileSync(previous).equals(readFileSync(row.copy));
}).map(row => row.file);
assert.deepEqual(sourceDifferences, ['tests/nonfrontend-conformance/W5-ao-public-partial-unknown-successor-20261025.spec.ts']);
const prior = join(artifacts, 'r70-successor-frozen-20261025-1715-c');
const predecessor = json(join(prior, 'candidate.json')), dependencies = json(join(prior, 'dependency-inputs.json'));
const dangling = [];
for (const row of dependencies) {
  const file = relative(predecessor.candidate, row.path), copy = join(manifests[1].candidate, file);
  assert.equal(lstatSync(copy).size, row.bytes, file);
  if (row.kind === 'symlink') {
    assert.equal(readlinkSync(copy), row.target, file);
    assert.ok(resolve(dirname(copy), row.target).startsWith(manifests[1].candidate + '/'), file);
    if (existsSync(copy)) assert.ok(realpathSync(copy).startsWith(manifests[1].candidate + '/'), file);
    else { assert.equal(existsSync(row.path), false); dangling.push(file); }
  } else assert.ok(readFileSync(copy).equals(readFileSync(row.path)), file);
}
const historicalRoot = join(artifacts, 'r3300-ao-public-partial-workspace-20261025-a');
const originalTest = 'tests/nonfrontend-conformance/W5-ao-public-partial-workspace-20261025.spec.ts';
assert.ok(readFileSync(join(workspace, originalTest)).equals(readFileSync(join(historicalRoot, originalTest))));
assert.equal(json(join(historicalRoot, 'receipt.json')).exit_code, 1);
assert.ok(read(join(historicalRoot, 'test.log')).includes("+ 'result_unknown'"));
const measuredLine = read(runs[1].artifact).split('\n').find(line => line.startsWith('# {"originalUnknownPreserved":'));
const measured = JSON.parse(measuredLine.slice(2));
assert.equal(measured.originalUnknownPreserved, true); assert.equal(measured.originalEffectReconciled, false);
assert.equal(measured.closes, 4); assert.equal(measured.storageCreates, 2);
const report = 'reviews/ao-public-partial-unknown-successor-20261025.md';
const verification = { runs, types, measured, current_selected_inputs: manifests[1].inputs.length,
  source_differences_between_attempts: sourceDifferences, private_dependency_entries: dependencies.length,
  dependencies_equal_private_predecessor: true, inherited_dangling_links: dangling,
  original_failed_fixture_preserved: { receipt: join(historicalRoot, 'receipt.json'), test: originalTest,
    source_bytes_equal: true, source_mtime_ms: statSync(join(historicalRoot, originalTest)).mtimeMs },
  independent_review: 'PENDING_W4', original_effect_reconciled: false, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(file, value) {
  assert.ok(!existsSync(file));
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, rows, expected) {
  const file = join(base, name), lines = read(file).trimEnd().split('\n'); assert.equal(lines.length, expected);
  replace(file, lines.at(-1), lines.at(-1) + '\n' + rows.map(JSON.stringify).join('\n'));
}
add(join(out, 'verification.json'), JSON.stringify(verification, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(verification, null, 2));
add(join(base, report), `# AO Public Partial Unknown Successor

AO-PUBLIC-PARTIAL-FRESH now has an executed bounded successor,not recovery acceptance. Original failed fixture0/1 remains byte-unchanged at ${historicalRoot}. It stopped at its wrong workspace_prepare_failed expectation and receives no suffix coverage. New successor keeps result_unknown throughout public result,native state,history and run_failed event. First successor attempt a0/1 reaches the final report-content assertion but fails because free text outside recognized report sections is normalized away;its type check separately retains two TS2339 fixture diagnostics for native readIndex absent from declared runtime WorkCycleStorePort. Raw a logs/inputs are retained. B puts report text in Notes and uses concrete native WorkCycleStore observations;before its first execution the native-reader correction was recorded in candidate.json.

Frozen b1/1,natural exit0,no force-exit,drift0. Full type check1372 sources,selected0/dependency0,exit0. Full raw command/cwd/times:${out}/receipt.json and types-receipt.json;test.log/types-raw.log.811 captured current source inputs compare equal after execution;only test bytes differ between a/b.70755 private dependency/SDK/builtin entries equal1715-c,internal target paths/existing realpaths checked;one inherited unused dangling pilotdeck-desktop link remains. Inherited files outside selected closure are predecessor provenance. No full-current dependency/installability or Windows acceptance.

Actual public Manager.rerunPlan runs native workspace tool/provider. On macOS,the fast cp command is controlled to refuse;native recursive cp fallback writes one real residual file then throws while the Gateway iterator awaits it. stop remains pending until copy release;new admission refuses not_ready. Iterator disconnect returns result_unknown,one workspace session closes,override clears,plan remains ready,no cycle or report is published,and native state/history/events record the original unknown identity/error. A native reader queries these original records before any new command. No provider/model business effect is executed by the controlled Gateway.

After source change,a newly constructed manager and native stores in the same process receive an explicit new rerun. New run prepares a different clean snapshot with added/original source and no removed residual,executes/reports through three distinct new session keys,and publishes fresh-cycle/report/history joins. Original partial directory bytes/ns mtime,history prefix/unknown row and all original event rows remain unchanged. Latest state becomes fresh-parent/executed while original history remains unknown. Four total session closes/no leaked overrides/no discovery lock/source bytes and ns mtime are asserted. Native directories/reports remain retained for inspection. Measured:${JSON.stringify(measured)}.

This characterizes an explicit isolated new preparation after observing original unknown. It does not query or reconcile unknown provider effects,prove safe retry policy,claim automatic recovery,prove at-most-once business execution,or turn latest state into confirmation of the original run. ControlPort still has no original-operation query. Cold scope means new manager/native stores in the same process;no fresh OS process/crash proof. Existing apply/execution unknown fences remain separate. Workspace owner must decide any broader reconciliation/retry semantics.

1168 runs/595 coordination/74 raw defects/531 subrequirements/254 changes. Two actual successor attempts registered,one new passing assertion;no new product defect from fixture failures. Original67/1096 and all reds preserved. No production/W4/W6 edits,cross-chat sends,build,commit,deployment or external provider effects. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0;independent W4 disposition pending.
`);
append('runs.jsonl', runs.map((run, index) => ({ ...run, review_report: report, focused_type_check: join(index ? out : first, 'types-receipt.json'),
  classification: index ? 'EXPLICIT_NEW_NATIVE_PREPARATION_ORIGINAL_UNKNOWN_RETAINED_BOUNDED_PASS' : 'RETAINED_REPORT_FIXTURE_EXPECTATION_AND_PORT_TYPE_FAILURE',
  production_edits: [], windows: 'USER_EXCLUDED_NOT_TESTED' })), 1166);
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-PUBLIC-PARTIAL-UNKNOWN-SUCCESSOR-20261025', report,
  status: 'AUTHOR_B1_PASS_ORIGINAL_UNKNOWN_REMAINS_PENDING_POLICY_AND_W4', receipt: runs[1].receipt,
  candidate: runs[1].candidate, historical_red_preserved: true, original_effect_reconciled: false,
  cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }], 594);
append('changes.jsonl', [{ change_id: 'W5-AO-PUBLIC-PARTIAL-UNKNOWN-SUCCESSOR-20261025', report, runs_added: 2,
  production_edits: [], fixture_failure_preserved: true, original_unknown_preserved: true, whole_clause_pass: false }], 253);
const clauses = join(base, 'clauses.jsonl');
const wanted = ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR',
  'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR'];
let linked = 0;
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line); if (!wanted.includes(row.subrequirement_id)) continue;
  replace(clauses, line, JSON.stringify({ ...row, ao_partial_unknown_successor_20261025: { report, receipt: runs[1].receipt,
    candidate: runs[1].candidate, original_remaining_preserved: row.remaining, original_effect_reconciled: false, whole_clause_pass: false } }));
  linked++;
}
assert.equal(linked, wanted.length);
for (const name of ['ao-workspace-unknown-rerun-boundary-20261025.md', 'ao-public-partial-fixture-failure-20261025.md']) {
  const path = join(base, 'reviews', name), firstLine = read(path).split('\n')[0];
  replace(path, firstLine, firstLine + '\n\n2026-10-25 [executed bounded successor](ao-public-partial-unknown-successor-20261025.md):new b1/1 retains original result_unknown rows/residual and observes explicit isolated preparation with a new manager/native stores in the same process. Original0/1 remains unchanged;broader retry/reconciliation policy remains open. Documentary deferral below is historical and superseded for this executed scene only.');
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), firstLine = read(path).split('\n')[0];
  replace(path, firstLine, '2026-10-25 AO partial unknown successor-b1/1 natural0,type0/1372:original unknown history/events/residual preserved,new explicit isolated target/cycle/report observed,new manager/stores same process.Fixture a0/1/type2 retained.1168 runs/595 coordination/74 defects/531 subrequirements/254 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + firstLine);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
