import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const out = join(artifacts, 'automation-config-activation-followup-20261025');
const prior = join(artifacts, 'automation-terminal-config-current-20261025');
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json')), previous = json(join(prior, 'candidate.json'));
const run = json(join(out, 'receipt.json')), types = json(join(out, 'types-receipt.json'));
assert.deepEqual([run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit], [1, 0, 0, true]);
assert.deepEqual(run.drift, []); assert.equal(types.exit_code, 0);
const differences = [];
for (const row of manifest.inputs) {
  assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file);
  const previousCopy = join(previous.candidate, row.file);
  if (!existsSync(previousCopy) || !readFileSync(previousCopy).equals(readFileSync(row.copy))) differences.push(row.file);
}
assert.deepEqual(differences, ['tests/nonfrontend-conformance/W5-automation-watcher-start-refusal-20261025.spec.ts']);
const measured = JSON.parse(read(run.artifact).split('\n').find(line => line.startsWith('# {"acceptedVersion":')).slice(2));
assert.equal(measured.completionLogsAfterRefusal, 0); assert.equal(measured.unchangedReloadStarts, 0);
assert.equal(measured.unchangedReloadVersion, 3); assert.equal(measured.changedReloadVersion, 4);
assert.equal(measured.completionLogs, 1); assert.equal(measured.caughtReloads, 1);
const report = 'reviews/automation-config-activation-followup-20261025.md';
const verification = { run, types, measured, selected_current_inputs: manifest.inputs.length,
  only_selected_difference_from_prior: differences, prior_dependency_verification: join(prior, 'verification.json'),
  dependency_boundary: manifest.dependency_boundary, independent_review: 'PENDING_W4',
  activation_retry_policy_decided: false, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(path, value) {
  assert.ok(!existsSync(path));
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, row, count) {
  const path = join(base, name), lines = read(path).trimEnd().split('\n'); assert.equal(lines.length, count);
  replace(path, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(row));
}
add(join(out, 'verification.json'), JSON.stringify(verification, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(verification, null, 2));
add(join(base, report), `# Automation Configuration Activation Follow-Up

Frozen author follow-up1/1,natural exit0,no force-exit:${out}/receipt.json. Full raw:test.log. Type selected0/dependency0,1497 sources,exit0:types-raw.log/types-receipt.json.936 captured current inputs compare equal;only watcher test differs from previous terminal/config candidate within this selected closure. Private dependency provenance inherits1715-c capture;previous dependency verification remains separate,no new whole-current closure or package-installability acceptance.

Original native fs.watch startup-refusal scene is retained in this successor:version2 accepts both projects,added-project startup state read is held/refused,old/candidate managers drain,Cron identity stays stable,and manager2 restores only the prior project. Original Error remains inside the sole logged AggregateError,config diagnostics stay empty,and no successful completion log is produced for the refusal. This successor awaits admitted reloadChain without closing subscription so later public reloads can be observed. Original command2/2 remains unchanged at ${prior}.

Public ConfigStore.reload with unchanged accepted values advances version2-to3 but creates no new manager/publication and emits no additional error or completion log. It is a configuration reread,not a provider activation retry. Another explicit reload after removing the rejected added project advances version3-to4,constructs manager3,retires manager2,publishes the correct original-project control and emits exactly one successful completion log. Old controls refuse not_ready,new original-project lookup is plan_not_found,added project is project_not_found,original native state bytes and unchanged Cron identity persist. The original failed reload does not poison later queue progress. Measured:${JSON.stringify(measured)}.

First transition uses native file watching;follow-up reloads use the public manual reload method. Six original CLI subscriber statements execute in VM;existing constant-revision helper preload remains explicit. Native manager/Scheduler/storage and injected added-project state-read Error are exercised;no actual OS CLI process,model/provider business effect,physical release or changed-configuration retry toward the same failed target. No automatic retry policy/activation receipt requirement is invented and no product defect is inferred solely from the unchanged reload result. Independent W4 review pending.

1169 runs/596 coordination/74 raw defects/531 subrequirements/255 changes. Original67/1096 and reds preserved. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0;Windows USER_EXCLUDED_NOT_TESTED. No production/W4/W6 edits,cross-chat sends,build,commit,deployment or external provider effects.
`);
append('runs.jsonl', { ...run, review_report: report, focused_type_check: join(out, 'types-receipt.json'),
  classification: 'NATIVE_WATCHER_REFUSAL_UNCHANGED_RELOAD_NO_RETRY_AND_CHANGED_RELOAD_PROGRESS', production_edits: [] }, 1168);
append('coordination-requests.jsonl', { request_id: 'W5-AUTOMATION-CONFIG-ACTIVATION-FOLLOWUP-20261025', report,
  status: 'AUTHOR_BOUNDED1_PASS_POLICY_UNDECIDED_PENDING_W4', candidate: run.candidate, receipt: run.receipt,
  activation_retry_policy_decided: false, cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }, 595);
append('changes.jsonl', { change_id: 'W5-AUTOMATION-CONFIG-ACTIVATION-FOLLOWUP-20261025', report,
  runs_added: 1, production_edits: [], prior_candidate_unchanged: true, whole_clause_pass: false }, 254);
const clausePath = join(base, 'clauses.jsonl');
let linked = 0;
for (const line of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/CONF/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  replace(clausePath, line, JSON.stringify({ ...row, automation_config_activation_followup_20261025: {
    report, receipt: run.receipt, original_remaining_preserved: row.remaining, activation_retry_policy_decided: false, whole_clause_pass: false } }));
  linked++;
}
assert.equal(linked, 3);
for (const name of ['automation-config-publication-activation-20261025.md', 'automation-restoration-authority-20261025.md', 'automation-terminal-config-current-20261025.md']) {
  const path = join(base, 'reviews', name), first = read(path).split('\n')[0];
  replace(path, first, first + '\n\n2026-10-25 [activation follow-up](automation-config-activation-followup-20261025.md):native watcher/start-refusal plus unchanged manual reload/no activation retry and changed manual reload/successful queue progress are now executed1/1. Original scopes below remain historical;no new retry policy or independent acceptance.');
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 activation follow-up1/1 natural0,type0/1497:unchanged public config reload advances snapshot without activation retry;later changed reload publishes native replacement and success log.1169 runs/596 coordination/74 defects/531 subrequirements/255 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
