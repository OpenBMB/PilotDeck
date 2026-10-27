import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-active-reload-b';
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 2); assert.deepEqual(run.drift, []);
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts',
  'src/cron/runtime/CronFire.ts', 'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'];
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile);
assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
  getCanonicalFileName: file => file, getCurrentDirectory: () => root, getNewLine: () => '\n',
}));
const entry = { id: 'W5-2750-AUTOMATION-ACTIVE-RELOAD', status: 'AUTHOR_EXECUTED_BOUNDED',
  report: 'reviews/automation-active-reload-2750.md', source, test: candidate.tests[0], run_id: run.run_id,
  artifact: run.artifact, candidate: run.candidate, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/CONF/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'always-on/CONF/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'],
  covered: 'Actual ProjectAutomationBundle/default native managers and stores. Native timer starts one Cron task. Selective reload immediately unpublishes Cron, seals old control, retains exact AO owner and waits held original shutdown abort, original turn and original close; only then replacement reads exactly one stopped run with original task/session/run and no remaining one-time task. AO disable while original rerun executes seals old control, retains exact Cron owner, waits execution and held report close before resolving; original execute/report sessions close once, cold native plan/cycle/history identity survives and bundle stop does not rewrite or resend.',
  remaining: 'Local controlled Gateway facade, actual native Cron timer and filesystem; no real provider or physical Gateway session cancellation. One successful selective reload per family, no concurrent reload/stop/start or native failure/restoration assertion. During AO drain existing bundle design publishes a standalone fallback immediately; test claims reload completion and original control drainage, not absence of a fallback. No cold OS process, crash or all storage backends.',
  excluded_fixture: { run_id: 'W5-0503-automation-active-reload-a', reason: '300ms task was not due at first 250ms poke, then 60s idle polling exceeded test timeout before dispatch; no reload conclusion. Original log/candidate preserved. Corrected due time50ms without timer implementation replacement.' },
  focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length, type_profile: 'Original workspace strict TypeScript/noEmit, selected test as sole root, original d.mts declarations retained. Behavioral execution uses frozen candidate separately.',
  binder_setup_failures: ['Frozen runtime capture omits tsconfig.json; initial read failed before registration.', 'Frozen runtime capture omits original composition d.mts files: seven missing declarations, allowJs trial left one missing exported config type. Use original workspace focused typecheck with existing declarations, no source/shared dependency edits.'],
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Active Automation Reload 2750\n\nAUTHOR_EXECUTED_BOUNDED2/2, focused types0/' + program.getSourceFiles().length + '.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nInitial a cancelled by15s timeout before first dispatch, fixture excluded/preserved; corrected b2/2. Captured ' + candidate.files.length + ' files; drift ' + JSON.stringify(drift) + '. Two new selected names308 to310. W6 bounded groups51 and historical41 first-red assertions/31 W5 findings unchanged; W4 independent review pending. No production change/provider send/cross-chat message.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_active_reload_2750); row.automation_active_reload_2750 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 6);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 310,
  historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 51, whole_clause_pass: false });
const update = 'Checkpoint2760: native active automation reload2750 b2/2/types0/' + program.getSourceFiles().length + ', six clause attachments. Actual Cron timer + default managers/stores: changed Cron remains unpublished through held shutdown abort/original turn/session close, unchanged AO exact owner; replacement reads exact stopped run. AO disable drains original rerun/report close with exact Cron owner/native plan-cycle-history and no resend. a15s pre-dispatch timer fixture timeout retained/excluded. Two new names308 to310;51 bounded W6 groups/historical41 reds31 findings, task2650 FIXED_PENDING_REVIEW and Linux sandbox prerequisite retained. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2760.json'), JSON.stringify({ exit_code: 0, tests: 2, focused_type_diagnostics: 0,
  focused_type_sources: program.getSourceFiles().length, captured_files: candidate.files.length, current_drift: drift,
  clause_attachments: count, selected_w5_green_names: 310, bounded_w6_groups: 51, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 2, attachments: count, names: 310, focused_type_sources: program.getSourceFiles().length, captured_files: candidate.files.length }));
