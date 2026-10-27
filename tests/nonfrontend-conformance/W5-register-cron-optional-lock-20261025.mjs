import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1091);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 533);
const captures = ['a', 'b'].map(suffix => {
  const root = join(artifacts, 'r3300-cron-optional-lock-shutdown-20261025-' + suffix), receipt = join(root, 'receipt.json');
  const run = json(receipt), types = existsSync(join(root, 'focused-types-3810.json')) ? json(join(root, 'focused-types-3810.json')) : null;
  const files = json(run.candidate).files;
  return { receipt, run, types, captured_inputs: files.length,
    current_drift_at_registration: files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file)))) };
});
assert.equal(captures[0].run.counts.fail, 1); assert.equal(captures[1].run.counts.pass, 1);
assert.equal(captures[1].types.diagnostics, 0); assert.deepEqual(captures[1].current_drift_at_registration, []);
const measured = JSON.parse(read(captures[1].run.artifact).split('\n').find(line => line.startsWith('# {"optionalExecutionLock":')).slice(2));
assert.equal(measured.optionalExecutionLock, false); assert.equal(measured.runningOverrideRetained, true);
assert.equal(measured.scheduledOverrideRemoved, true); assert.equal(measured.terminalHistory, 0);
const report = 'reviews/cron-optional-lock-shutdown-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_CRON_OPTIONAL_LOCK_SHUTDOWN', captures, measured,
  covered: 'Custom typed CronTaskStorePort forwards original native methods but omits optional task-execution lock;native root mutation lock still applies. Due once turn reaches held original appendRun refusal;second task remains scheduled. Stop enters original fire.drain before release,collects exact original Error in AggregateError,retains unproven running task session/override and cold running state/no terminal history. Scheduled session override is removed and its controlled close is awaited before stop rejects. One submit,no retry;both active/pending counts0 and shared stop promise retained.',
  interpretation: 'R65 exclusive-lock repair can safely release failed-terminal running task sessions only when capability excludes live owners. No-lock fallback deliberately skips running sessions because physical ownership is unproven. This case executes the formerly source-only fallback and separately verifies scheduled-task close drain;it is not multiwriter support or a new repair. Required native multiwriter expectedRevision remains R57/R58/R59/public-process evidence.',
  fixture_history: 'a0/1 released receipt before stop reached fire.drain,so fire promise had left pending and expected AggregateError was absent. b preserves same behavior assertions but explicitly signals original drain invocation before releasing refusal. a is retained as an out-of-scope timing observation,not a product red or proof that settled historical failures must reject later stop. Scheduler logs original fire rejections;failure-retention policy is not defined by this fixture.',
  limits: 'Author1/1 strict0/1357,exact candidate pending W4 review. Native task file persistence with controlled appendRun/AgentGateway/close gates;no physical process/session disposal proof,arbitrary cleanup aggregation,all missing-capability-provider races or full compatibility matrix. Optional capability absent is not accepted for native multiple independent writers. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Cron Optional Execution Lock Shutdown\n\n' + [evidence.covered, evidence.interpretation, evidence.fixture_history, evidence.limits,
  '1093 run rows/534 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', captures.map((capture, index) => ({ ...capture.run, receipt: capture.receipt, focused_types: capture.types, review_report: report,
  classification: index === 0 ? 'PRELIMINARY_FIXTURE_UNGATED_DRAIN_WINDOW' : evidence.status })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-OPTIONAL-LOCK-SHUTDOWN-20261025', report, status: evidence.status,
  candidate: captures[1].run.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['cron/LIFE/BEHAVIOR', 'cron/UNI-01/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_optional_lock_shutdown_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', [{ id: 'W5-CRON-OPTIONAL-LOCK-SHUTDOWN-20261025', report, production: [], runs: 1093, coordination: 534, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron optional execution-lock fallback1/1 strict0/1357:failed running ownership retained,scheduled close drained,original receipt refusal preserved;ungated fixture predecessor retained.1093 runs/534 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1093, coordination: 534, linked, captured_inputs: captures[1].captured_inputs }));
