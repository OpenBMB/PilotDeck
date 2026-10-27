import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1055); assert.equal(rows('coordination-requests.jsonl').length, 513);
const report = 'reviews/cron-tool-terminal-drain-20261025.md';
const executions = ['a', 'b', 'c'].map((name, index) => {
  const root = join(artifacts, 'r3300-cron-tool-terminal-drain-20261025-' + name), receipt = join(root, 'receipt.json');
  const run = json(receipt); assert.equal(run.exit_code, index ? 0 : 1); assert.deepEqual(run.drift, []);
  assert.equal(run.counts.pass, index ? 1 : 0); assert.equal(run.counts.fail, index ? 0 : 1);
  const types = index ? json(join(root, 'focused-types-3810.json')) : undefined;
  if (types) assert.equal(types.diagnostics, index === 1 ? 3 : 0);
  return { ...run, receipt, focused_types: types, review_report: report,
    evidence_classification: index === 0 ? 'FIXTURE_OPTIONAL_UNDEFINED_COMPARISON_FAILURE' : index === 1 ? 'BEHAVIOR_GREEN_FIXTURE_TYPE_INTERFACE_DIAGNOSTICS' : 'AUTHOR_EXECUTED_BOUNDED_NATIVE_TOOL_TERMINAL_DRAIN' };
});
const final = executions[2], files = json(final.candidate).files;
for (const file of files) assert.ok(readFileSync(join(final.cwd, file)).equals(readFileSync(join(workspace, file))), file);
const measured = JSON.parse(read(final.artifact).split('\n').find(line => line.startsWith('# {"runNowCreatedSeparateTask":')).slice(2));
assert.equal(measured.terminalHeldStopPending, true); assert.equal(measured.requests, 1); assert.equal(measured.decisions, 3);
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_NATIVE_TOOL_TERMINAL_DRAIN', executions, captured_inputs: files.length, measured,
  covered: 'Actual ToolRegistry/ToolRuntime schema and controlled permission invoke original cron_run_now,cron_stop,cron_delete over native selected storage. Extra projectKey schema refusal reaches no permission and preserves bytes/ns mtime. Run-now returns separate due one-time child before scheduler submission,preserving original repeating task/schedule/revision/message and origin. Original Scheduler tick submits that child once. Actual stop aborts original session/run and remains pending while native terminal append is held,with running task,history absent and override retained. Release yields original success wrapper/stop result,one stopped history,child removed and override/session released. Actual delete removes original repeating task,keeps original child history,and retains call/tool/data identities.',
  reuse: 'Earlier actual ToolRuntime boundary covered only create/update/list;direct4230 and active-control1200 retain separate scope. New one composed scene covers missing three wrapper consumers and native terminal-wait boundary. Manual tick,not public real timer.',
  fixture_history: 'a fails comparing native optional undefined keys with JSON-normalized task. b normalizes both sides and passes1/1 but strict flags three getTask calls absent from declared CronTaskStorePort. c uses public listTasks/find only,passes1/1 strict0/1357. Original a/b source/log/diagnostics retained. No production change.',
  limits: 'Controlled PermissionDecisionPort and Gateway terminal facade;no model/AgentLoop,default permission/hooks,Gateway wire,physical Session release,multiwriter or all schedule/platform profiles. Required cross-process expectedRevision remains separate existing R57/R58/R59 evidence. Snapshot equality relates declared native state;no global transaction/crash acceptance. Exact candidate pending W4.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, data) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + data.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# Cron Actual Tool Terminal Drain\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.fixture_history, evidence.limits,
  'Final1/1 strict0/1357;' + files.length + ' captured inputs current-equal.1058 run rows/514 coordination rows/73 raw defects/531 subrequirements. Goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', executions);
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-TOOL-TERMINAL-DRAIN-20261025', report, status: evidence.status, candidate: final.candidate,
  independent_review: 'PENDING_W4', fixture_attempts_retained: 2, whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['cron/CALL/BEHAVIOR', 'cron/RUNTIME/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/EXT/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_tool_terminal_drain_20261025 = { report, candidate: final.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 5);
const prior = join(base, 'reviews/cron-tool-runtime-boundary-20261025.md'), first = read(prior).split('\n')[0];
replace(prior, first, first + '\n\n2026-10-25 successor:cron-tool-terminal-drain-20261025.md fills run-now/active-stop/delete actual wrapper consumers1/1 strict0/1357,including held native terminal commit. Earlier three-tool scope below remains historical.');
append('changes.jsonl', [{ id: 'W5-CRON-TOOL-TERMINAL-DRAIN-20261025', production: [], report, new_run_rows: 3, runs: 1058, coordination: 514, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), firstLine = read(file).split('\n')[0];
  replace(file, firstLine, '2026-10-25 Actual Cron ToolRuntime run-now/stop/delete final1/1 strict0/1357:native terminal hold keeps stop pending,original child/history/session identities retained;two fixture predecessors preserved.1058 run rows/514 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + firstLine);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1058, coordination: 514, linked, captured: files.length }));
