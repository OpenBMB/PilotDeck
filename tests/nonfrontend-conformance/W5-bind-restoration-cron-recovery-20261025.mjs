import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const profiles = [
  { name: 'automation-config-restoration-queue-20261025', count: 1, typeSources: 1497, inputs: 936,
    field: 'automation_config_restoration_queue_20261025', classification: 'NATIVE_WATCHER_DOUBLE_STARTUP_FAILURE_AND_QUEUED_CORRECTION',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/CONF/BEHAVIOR'],
    predecessors: ['automation-restoration-authority-20261025.md', 'automation-config-publication-activation-20261025.md'],
    prose: `Actual fs.watch accepts version2 with an added project while its native state read is held. Public ConfigStore.reload accepts corrected version3 while the earlier activation is still pending. The candidate startup refuses with the original Error;restoration of the prior native project then refuses with a distinct original Error. The restore-manager stop wrapper holds before calling native stop:the queued corrected snapshot creates/starts no manager and logs no completion/error until that cleanup is released. This asserts ordered asynchronous provider cleanup settlement,not measured physical descriptor release.

After cleanup,the first reload logs exactly one AggregateError whose errors are [startupFailure,restoreFailure] and cause is startupFailure. Neither failed candidate nor failed restoration manager is published. The queued correction constructs manager3 and publishes it only after native startup,with exactly one completion log for that correction. All three retired managers refuse not_ready;new original-project lookup is plan_not_found,added project is project_not_found. ConfigStore remains on corrected snapshot with empty diagnostics. Cron identity and native original state bytes remain unchanged. Measured events bind these facts to the single raw TAP run.

The six original CLI subscriber statements are extracted by TypeScript AST and executed in VM. Native ConfigStore/watcher/Bundle/managers/Schedulers/storage are used,with injected read refusals and a controlled restoration-stop gate. Existing constant-revision config preload is explicit. This is not a full OS CLI process,external business effect,arbitrary cleanup refusal or full assembly/rollback acceptance. Direct native2790 failure remains separate existing evidence;this run adds the previously missing watcher/queued-snapshot combination. No activation retry policy is invented.`,
    addendum: 'Watcher startup/restoration double refusal plus a queued corrected public snapshot now executes1/1 with ordered original errors,cleanup gate and later native activation. Earlier direct/frozen scopes remain historical;no full assembly or physical-release acceptance.' },
  { name: 'cron-recovery-write-refusal-current-20261025', count: 2, typeSources: 1359, inputs: 798,
    field: 'cron_recovery_write_refusal_current_20261025', classification: 'CURRENT_NATIVE_RECOVERY_COMMIT_REFUSAL_AND_EXPLICIT_RETRY',
    clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
    predecessors: ['cron-recovery-receipt-authority-20261025.md'],
    prose: `Two branches inject original Error/undefined at the native CronTaskStore.writeTaskFile boundary reached by current recovery updateTask,after original appendRun has committed. The earlier2230 fixture still intercepts putTask and is untouched;its green remains historical and was not rerun. Current public Runtime.start calls share the same admitted promise while the commit is held. A fresh native reader observes exactly one original-run result_unknown/cron_run_interrupted history record while the task remains running and task bytes/ns mtime are unchanged.

Each rejected start preserves the exact reason,including undefined distinguished by an explicit rejection flag. Explicit same-Runtime start retries the actual task commit,keeps revision7,and sets task status result_unknown without dispatch,abort or another append. Total native task commit attempts2/history appends1/effects0. Original history bytes/ns mtime remain unchanged. After stop,a new Runtime with a fresh native store in the same process starts/ticks/stops and preserves both task/history bytes and ns mtimes;unknown remains unknown. This is partial-commit settlement,not automatic provider-effect reconciliation,safe replay or multi-file atomicity.

No config preload is imported by the Cron child command. The frozen candidate manifest inherited a generic config_revision_helper sentence from the reusable runner;the exact receipt command is authoritative and this companion corrects applicability:configuration revision is not exercised here. R57/R58/R59 and public two-Gateway CAS evidence remain separate existing process scopes. The mandatory multiwriter/cross-process expectedRevision requirement is unchanged. New same-process retry does not independently reaccept those process scopes or prove fsync/power-loss durability.`,
    addendum: 'Current native writeTaskFile refusal successor now executes2/2 for Error/undefined with original unknown history,same-Runtime explicit retry and fresh native Runtime preservation. The putTask-based2230 original remains untouched;documentary-only deferral below is historical for this newly executed assertion.' },
];
const verification = [];
let patch = '*** Begin Patch\n';
function add(path, value) {
  assert.ok(!existsSync(path), path);
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  assert.ok(read(path).includes(before), path);
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
for (const profile of profiles) {
  const out = join(artifacts, profile.name), manifest = json(join(out, 'candidate.json'));
  const run = json(join(out, 'receipt.json')), types = json(join(out, 'types-receipt.json'));
  assert.deepEqual([run.exit_code, run.natural_exit, run.counts.pass, run.counts.fail], [0, true, profile.count, 0]);
  assert.deepEqual(run.drift, []); assert.equal(run.force_exit, false);
  assert.deepEqual([types.exit_code, types.sources, types.selectedDiagnostics, types.otherDependencyDiagnostics], [0, profile.typeSources, 0, 0]);
  assert.equal(manifest.inputs.length, profile.inputs);
  for (const row of manifest.inputs) assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file);
  const measured = read(run.artifact).split('\n').filter(line => line.startsWith('# {')).map(line => JSON.parse(line.slice(2)))
    .filter(row => profile.count === 1 ? row.queuedCorrectedVersion !== undefined : row.refusedAtNativeTaskCommit === true);
  assert.equal(measured.length, profile.count);
  if (profile.count === 1) {
    assert.equal(measured[0].queuedCorrectedVersion, 3); assert.equal(measured[0].restorationCleanupHeldQueue, true);
    assert.equal(measured[0].completionLogs, 1); assert.equal(measured[0].caughtReloads, 1);
  } else for (const row of measured) {
    assert.equal(row.historyAppends, 1); assert.equal(row.taskWrites, 2); assert.equal(row.effects, 0);
  }
  const report = 'reviews/' + profile.name + '.md';
  const row = { ...run, review_report: report, focused_type_check: join(out, 'types-receipt.json'),
    classification: profile.classification, production_edits: [] };
  const evidence = { run, types, measured, selected_current_inputs: manifest.inputs.length,
    source_comparisons: 'All recorded selected source bytes equal current workspace at binding time;unrecorded inherited sources are not current claims.',
    dependency_boundary: manifest.dependency_boundary,
    prior_private_dependency_verification: join(artifacts, 'automation-terminal-config-current-20261025', 'verification.json'),
    config_revision_boundary: profile.count === 1 ? 'Existing constant-revision preload;real revision helper not tested.' : 'No config preload imported;generic frozen manifest sentence is inapplicable.',
    independent_review: 'PENDING_W4', whole_clause_pass: false, parent_acceptance: 0 };
  verification.push({ profile, evidence, row, out, report });
  add(join(out, 'verification.json'), JSON.stringify(evidence, null, 2));
  add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
  add(join(base, report), `# ${profile.count === 1 ? 'Automation Watcher Restoration Refusal And Queued Correction' : 'Current Cron Recovery Native Commit Refusal'}

Frozen author evidence:${profile.count}/${profile.count},natural exit0,no force-exit,drift0. Raw receipt/log:${out}/receipt.json and test.log. Focused types:selected0/dependency0,${types.sources} sources,exit0. ${manifest.inputs.length} selected current inputs compare equal. Private1715-c dependencies remain predecessor provenance with earlier separate verification;no full current dependency or standalone-installability claim.

${profile.prose}

Independent W4 review pending. Reports/fixtures remain W5 only;no production,W4/W6 edits,cross-chat/provider sends,build,deployment or commit.1175 runs/600 coordination/74 raw defects/531 original subrequirements/257 changes. Physical clauses537;historical67/1096 and all reds retained. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0;Windows USER_EXCLUDED_NOT_TESTED;local exhaustion unproved.
`);
  for (const name of profile.predecessors) {
    const path = join(base, 'reviews', name), first = read(path).split('\n')[0];
    replace(path, first, first + '\n\n2026-10-25 [' + profile.name + '](' + profile.name + '.md):' + profile.addendum);
  }
}
function append(name, values, expected) {
  const path = join(base, name), lines = read(path).trimEnd().split('\n'); assert.equal(lines.length, expected);
  replace(path, lines.at(-1), [lines.at(-1), ...values.map(JSON.stringify)].join('\n'));
}
append('runs.jsonl', verification.map(item => item.row), 1173);
append('coordination-requests.jsonl', verification.map(({ row, report }) => ({ request_id: row.run_id, report,
  status: 'AUTHOR_BOUNDED_PASS_PENDING_W4', receipt: row.receipt, candidate: row.candidate,
  cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 })), 598);
append('changes.jsonl', [{ change_id: 'W5-RESTORATION-CRON-RECOVERY-CURRENT-20261025',
  reports: verification.map(item => item.report), runs_added: 2, production_edits: [],
  prior_candidates_and_reds_unchanged: true, whole_clause_pass: false }], 256);
const clausesPath = join(base, 'clauses.jsonl');
let linked = 0;
for (const line of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(line), selected = verification.find(item => item.profile.clauses.includes(row.subrequirement_id));
  if (!selected) continue;
  replace(clausesPath, line, JSON.stringify({ ...row, [selected.profile.field]: {
    report: selected.report, receipt: selected.row.receipt, original_remaining_preserved: row.remaining, whole_clause_pass: false } }));
  linked++;
}
assert.equal(linked, 7);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 watcher double refusal/queued correction1/1 + current Cron native recovery commit refusal2/2,natural0/types0.1175 runs/600 coordination/74 defects/531 subrequirements/257 changes;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', maxBuffer: 4 * 1024 ** 2 });
console.log(JSON.stringify({ registered: verification.map(item => item.row.run_id), run_rows_added: 2,
  assertions_passed: 3, clause_attachments: linked, whole_clause_pass: false, parent_acceptance: 0 }));
