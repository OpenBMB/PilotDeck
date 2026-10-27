import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1071);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 523);
const captures = ['a', 'b', 'c', 'd', 'e'].map((suffix, index) => {
  const root = join(artifactBase, 'r3300-cron-manager-tool-projects-20261025-' + suffix), receipt = join(root, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, index < 3 ? 1 : 0); assert.deepEqual(run.drift, []);
  const types = existsSync(join(root, 'focused-types-3810.json')) ? json(join(root, 'focused-types-3810.json')) : null;
  const files = json(run.candidate).files;
  return { root, receipt, run, types, captured_inputs: files.length,
    current_drift_at_registration: files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file)))) };
});
const final = captures[4]; assert.equal(final.types.diagnostics, 0); assert.equal(captures[3].types.diagnostics, 2);
const measured = JSON.parse(read(final.run.artifact).split('\n').find(line => line.startsWith('# {"nativeProjects":')).slice(2));
assert.equal(measured.unscopedAmbiguityRefusals, 4); assert.equal(measured.secondRevision, 2); assert.equal(measured.conflictTaskValuesPreserved, true);
const report = 'reviews/cron-manager-tool-projects-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_CRON_MANAGER_TOOL_PROJECT_SELECTION', captures, measured,
  covered: 'Default native Cron Manager loads two project stores with same taskId/sessionKey and different original message/revision0/1. Unscoped update/delete/run-now/stop refuse ambiguous identifiers without native task mutation or UUID. Actual ToolRuntime rejects extra projectKey before permission;scoped cwd update changes first project revision0->1 only. Same revision0 edit in second returns conflict,preserving values/revision and first project bytes/ns mtime. Scoped lists each return one own task/history empty. Scoped delete removes first only and preserves second bytes/ns mtime from after its own conflict. Explicit second-project update succeeds revision1->2.',
  interpretation: 'Missing-project update is deliberately outside required CronUpdateInput type. With two matches it throws ambiguity;with only one it returns not_found because Runtime requires projectKey. This is not a supported unscoped-update defect. Conflict performs native normalized file rewrite,so semantic CAS refusal does not imply byte/mtime no-op;no revision lost update occurs. Required cross-process expectedRevision R57/R58/R59/public process receipts remain separate and are not rerun or replaced.',
  fixture: 'a0/1 overclaimed byte identity after conflict normalization;b0/1 expected absent rather than explicit optional stoppedRunId:undefined;c0/1 incorrectly expected untyped missing-project update to succeed. d behavior1/1 but strict2 reveals required projectKey;final e explicitly casts only deliberate untyped calls and passes1/1 strict0/1358. All predecessor source/logs retained;no product red/new canonical defect and only one distinct final assertion.',
  limits: 'Same-process native stores/controlled permission,Manager not started,no Scheduler/Gateway/model/provider effect. Same task sessionKey can collide in shared execution ownership;this case does not claim safe simultaneous same-ID business execution or foreign authorization. No full Gateway/cold multiwriter/physical lifecycle/whole-clause acceptance. Exact candidate pending W4;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# Cron Manager Tool Project Selection\n\n' + [evidence.status, evidence.covered, evidence.interpretation, evidence.fixture, evidence.limits,
  'Final' + final.captured_inputs + ' frozen inputs,current drift:' + JSON.stringify(final.current_drift_at_registration) + '.1076 run rows/524 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, focused_types: capture.types, review_report: report,
  classification: capture === final ? evidence.status : 'PRELIMINARY_FIXTURE_EXPECTATION_OR_TYPING_FAILURE' })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-MANAGER-TOOL-PROJECTS-20261025', status: evidence.status, report, candidate: final.run.candidate,
  independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['cron/CALL/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/RUNTIME/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_manager_tool_projects_20261025 = { report, candidate: final.run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', [{ id: 'W5-CRON-MANAGER-TOOL-PROJECTS-20261025', production: [], report, runs: 1076, coordination: 524, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Native Cron Manager/shared actual tools two-project same-task routing final1/1 strict0/1358:ambiguous controls refuse,cwd scopes list/update/delete,CAS conflict preserves task values;conflict normalization can rewrite file. Four expectation/type predecessors retained.1076 run rows/524 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1076, coordination: 524, linked, captured: final.captured_inputs, drift: final.current_drift_at_registration }));
