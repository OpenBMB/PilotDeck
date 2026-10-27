import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative, resolve } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/automation-terminal-config-current-20261025';
const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json')), run = json(join(out, 'receipt.json')), types = json(join(out, 'types-receipt.json'));
assert.deepEqual([run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit], [2, 0, 0, true]);
assert.deepEqual(run.drift, []); assert.equal(types.exit_code, 0);
for (const row of manifest.inputs) assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file);
const predecessor = json(join(prior, 'candidate.json')), dependencies = json(join(prior, 'dependency-inputs.json'));
const dangling = [], changedDependencies = [];
for (const row of dependencies) {
  const file = relative(predecessor.candidate, row.path), copy = join(manifest.candidate, file);
  if (row.kind === 'symlink') {
    assert.equal(readlinkSync(copy), row.target, file);
    assert.ok(resolve(dirname(copy), row.target).startsWith(manifest.candidate + '/'), file);
    if (existsSync(copy)) assert.ok(realpathSync(copy).startsWith(manifest.candidate + '/'), file);
    else { assert.equal(existsSync(row.path), false); dangling.push(file); }
  } else if (!readFileSync(row.path).equals(readFileSync(copy))) changedDependencies.push(file);
}
assert.deepEqual(changedDependencies, []);
const measuredLine = read(run.artifact).split('\n').find(line => line.startsWith('# {"acceptedVersion":'));
const measured = JSON.parse(measuredLine.slice(2));
assert.equal(measured.acceptedVersion, 2); assert.equal(measured.completionLogs, 0);
assert.equal(measured.originalErrorRetained, true); assert.equal(measured.caughtReloads, 1);
const report = 'reviews/automation-terminal-config-current-20261025.md';
const verification = { run, types, captured_current_inputs: manifest.inputs.length, current_inputs_byte_equal: true,
  inherited_private_dependencies: dependencies.length, dependencies_byte_equal_predecessor: true,
  inherited_dangling_links: dangling, measured,
  older_unreceipted_current_log: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-terminal-retry-current-20261025/test.log',
  older_log_disposition: 'Retained exploratory1/1;no reconstructed command/times/source closure and no separate run-row credit.',
  independent_acceptance: false, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(file, value) {
  assert.ok(!existsSync(file));
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, row, count) {
  const file = join(base, name), lines = read(file).trimEnd().split('\n'); assert.equal(lines.length, count);
  replace(file, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(row));
}
add(join(out, 'verification.json'), JSON.stringify(verification, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(verification, null, 2));
add(join(base, report), `# Automation Terminal And Configuration Current Evidence

Actual frozen command2/2,natural exit0,no force-exit:${out}/receipt.json;raw TAP:test.log. Current source closure937 recorded inputs byte-equal after execution,drift0. Private70755 dependency/SDK/builtin entries equal1715-c predecessor;all symlink target paths/existing real targets remain candidate-local,with one inherited unused dangling pilotdeck-desktop link. Full selected two-test/imported-dependency type check1498 sources,selected0/dependency0,exit0;types-raw.log/types-receipt.json. Inherited files outside recorded inputs retain predecessor provenance;no all-current package installability or full-source acceptance.

Unchanged2270 original assertion now runs against captured current Runtime/StateStore closure:state/history refusal after execute/report preserves exact Error,completed_no_report plan and original fallback report. Another Runtime in the same process explicitly reruns both phases,new identities/four distinct session closures,only retry history,first report bytes retained. This is fresh phase execution,not reconciliation of first effects,automatic retry or process-crash recovery. Native state/history/report facts remain distinct;fallback report existence is not report-tool success. Old2270/a/b/c and the later unreceipted current exploratory1/1 log remain unchanged;the exploratory log receives no fabricated command/timestamp receipt or separate run credit. Reused assertion adds no unique coverage name.

One new composed boundary runs actual native fs.watch/ConfigStore,AO managers/storage and six source-extracted original CLI subscriber statements in VM. Added-project state startup read is held after snapshot version2 publication and original manager retirement. During hold,Cron identity stays unchanged,AO exposes standalone not_configured control and stopReloads remains pending. Releasing the original read Error drains candidate projects,constructs/restores manager2 with only the prior project,and logs exactly one AggregateError retaining that original Error. No success completion log is emitted. ConfigStore retains the accepted two-project snapshot and empty config diagnostics,while restored manager accepts old-project lookup and refuses added project_not_found. Old/candidate controls refuse not_ready. Original native state bytes remain equal. Measured joins:${JSON.stringify(measured)}.

This closes the previously source-only watcher/provider-start-refusal composition gap within that VM/native profile. It does not decide a new effective-configuration receipt policy or classify asynchronous publication as a defect. Real CLI process,real configuration content revision helper,active provider business effects,physical OS release,restore failure and unknown-workspace preparation are outside this command. Existing W5 constant-revision preload is explicitly retained;no new integrity computation is used. No production edits or independent W4 acceptance.

1166 runs/594 coordination/74 raw defects/531 subrequirements/253 changes. Original67/1096 unchanged. All historical reds preserved;W4 R70 independent disposition and actual Web participant integration remain pending separately. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0;Windows USER_EXCLUDED_NOT_TESTED. No cross-chat send,W4/W6 edit,build,commit,deployment or external provider effects.
`);
append('runs.jsonl', { ...run, review_report: report, classification: 'CURRENT_NATIVE_WATCHER_START_REFUSAL_AND_AO_TERMINAL_RETRY_BOUNDED_PASS',
  focused_type_check: join(out, 'types-receipt.json'), production_edits: [], windows: 'USER_EXCLUDED_NOT_TESTED' }, 1165);
append('coordination-requests.jsonl', { request_id: 'W5-AUTOMATION-TERMINAL-CONFIG-CURRENT-20261025', report,
  status: 'AUTHOR_CURRENT2_PASS_NATIVE_VM_PROFILE_PENDING_INDEPENDENT', candidate: run.candidate, receipt: run.receipt,
  original_error_retained: true, effective_config_receipt_policy_decided: false, cross_chat_message_sent: false,
  whole_clause_pass: false, parent_acceptance: 0 }, 593);
append('changes.jsonl', { change_id: 'W5-AUTOMATION-TERMINAL-CONFIG-CURRENT-20261025', report, production_edits: [],
  runs_added: 1, new_assertion_names: 1, reused_assertions: 1, whole_clause_pass: false }, 252);
const clausePath = join(base, 'clauses.jsonl');
const wanted = ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR',
  'always-on/CONF/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR'];
let linked = 0;
for (const line of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(line); if (!wanted.includes(row.subrequirement_id)) continue;
  replace(clausePath, line, JSON.stringify({ ...row, automation_terminal_config_current_20261025: {
    report, receipt: run.receipt, candidate: run.candidate, status: 'AUTHOR_BOUNDED2_PASS', original_remaining_preserved: row.remaining, whole_clause_pass: false } }));
  linked++;
}
assert.equal(linked, wanted.length);
for (const [name, note] of [['ao-terminal-retry-receipt-authority-20261025.md', 'Current successor reruns unchanged2270 against captured current Runtime/StateStore closure;original provenance and limits below remain historical.'],
  ['automation-config-publication-activation-20261025.md', 'Current successor executes native watcher plus original CLI subscriber VM with native added-project startup refusal/restoration;the source-only composition gap below is superseded only for that bounded case.']]) {
  const path = join(base, 'reviews', name), first = read(path).split('\n')[0];
  replace(path, first, first + '\n\n2026-10-25 successor:[current terminal/config evidence](automation-terminal-config-current-20261025.md).' + note);
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 current automation terminal/config2/2 natural0,type0/1498,937 selected inputs/private deps.2270 rerun rechecked;native watcher startup refusal retains accepted snapshot,restores prior effective manager,logs original error without success.1166 runs/594 coordination/74 defects/531 subrequirements/253 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
