import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-ao-restore-a';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryScheduler.ts'];
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-2850-AUTOMATION-AO-PARTIAL-RESTORE', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-ao-restore-2850.md',
  source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), clauses: ['always-on/CONF/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'],
  covered: 'Original bundle/default native AO managers and native project stores; factory captures original managers only. Replacement first project reaches original scheduler startup before second project selected state read is held/refused. Exact original error remains caller-visible after candidate every-project stop and original one-project config reconstruction. Both candidate controls refuse not_ready, restored second project returns project_not_found, exact Cron owner retained. Original plan/state bytes unchanged before explicit rerun; restored first project completes original execute/report with exact run/plan/cycle native history, two closes and override retirement. Finally all captured managers stop, no physical model/agent work.',
  remaining: 'Selected second-project startup read refusal, no arbitrary provider rollback or cross-file transaction claim. Startup timers are original but no due scheduler tick/watch or all resource cleanup acceptance. Local controlled Gateway facade, no real provider/cold OS process/concurrent lifecycle;2830 stop/reload cross-owner OPEN remains independent.',
  focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length, type_profile: 'Workspace strict TypeScript/noEmit selected root; frozen execution separate.',
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Always-On Partial Restore 2850\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused types0/' + program.getSourceFiles().length + '.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nCaptured ' + candidate.files.length + ' files, drift ' + JSON.stringify(drift) + '. One new selected name313 to314; historical41 reds31 findings/52 W6 groups unchanged. W4 pending; no production edit/provider send/cross-chat message.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_ao_restore_2850); row.automation_ao_restore_2850 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 3);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 314, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 52, whole_clause_pass: false });
const update = 'Checkpoint2860: native AO partial two-project startup/restore2850 a1/1/types0/' + program.getSourceFiles().length + ', three attachments. First original project scheduler starts before second state read refuses; all candidate controls seal, restored config excludes second project, exact Cron owner and original plan/state retained; explicit restored rerun preserves native identity/close/override. One name313 to314;52 bounded W6 groups/historical41 reds31 findings unchanged. Separate2830 stop/reload OPEN recorded for W6;no production edit/provider send,goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2860.json'), JSON.stringify({ exit_code: 0, tests: 1, focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  captured_files: candidate.files.length, current_drift: drift, clause_attachments: count, selected_w5_green_names: 314, bounded_w6_groups: 52, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, attachments: count, names: 314, types: 0, captured_files: candidate.files.length }));
