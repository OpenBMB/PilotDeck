import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-reload-refusal-b';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts'];
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-2770-AUTOMATION-RELOAD-REFUSAL', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-reload-refusal-2770.md',
  source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/CONF/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'],
  covered: 'Default native ProjectAutomationBundle managers, native timer/store with selected appendRun fault only, original Error and undefined modes. Reload unpublishes changed Cron and retains exact AO owner while old history write is held. Refusal remains in exact ordered bundle->manager->fire AggregateError leaves, no replacement migration/discovery/project-store startup occurs, old control refuses draining. Original completed turn leaves native running claim byte-identical and no history. Final cached bundle stop reuses original manager error, does not repeat append/dispatch/close and unpublishes controls/tools.',
  remaining: 'A single selected native-store terminal refusal with two thrown values, not arbitrary backend failure. No automatic recovery/retry, atomicity or result success inferred from unchanged running claim. Replacement-start/restore failure and concurrent reload/stop/start remain separate. Local Gateway facade, no real provider/physical session closure or cold OS process.',
  focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length, type_profile: 'Original workspace strict TypeScript/noEmit with selected test as sole root; frozen behavioral execution separate.',
  excluded_fixture: 'Initial a behavioral1/1 but focused compiler eight TS7022/7006 circular inference diagnostics; explicit home/bundle/failure annotations only, final b rerun. Initial behavioral result retained, not counted twice.',
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Automation Reload Refusal 2770\n\nAUTHOR_EXECUTED_BOUNDED1/1, Error/undefined modes; focused types0/' + program.getSourceFiles().length + '.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nCaptured ' + candidate.files.length + ' files, drift ' + JSON.stringify(drift) + '. One new name310 to311, historical41 reds/31 findings/51 bounded W6 groups unchanged. W4 pending; no production change/provider send/cross-chat message.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_reload_refusal_2770); row.automation_reload_refusal_2770 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 3);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 311, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 51, whole_clause_pass: false });
const update = 'Checkpoint2780: native Cron reload history refusal2770 b1/1/Error+undefined/types0/' + program.getSourceFiles().length + ', three clause attachments. Exact nested original error, held-drain seal, unchanged AO owner, zero replacement startup, native running claim/no history and cached final stop/no repeated effects. Initial a1/1 with eight fixture type diagnostics preserved/excluded. One name310 to311;51 bounded W6 groups/historical41 reds31 findings retained.2750 active reload2/2 remains separate;goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2780.json'), JSON.stringify({ exit_code: 0, tests: 1, thrown_value_modes: 2, focused_type_diagnostics: 0,
  focused_type_sources: program.getSourceFiles().length, captured_files: candidate.files.length, current_drift: drift, clause_attachments: count,
  selected_w5_green_names: 311, bounded_w6_groups: 51, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, attachments: count, names: 311, focused_type_sources: program.getSourceFiles().length, captured_files: candidate.files.length }));
