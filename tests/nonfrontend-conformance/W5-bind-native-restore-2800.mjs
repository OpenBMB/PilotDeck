import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-native-restore-c';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 2); assert.deepEqual(run.drift, []);
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronProjectStorageProvider.ts', 'src/cron/storage/CronStoreMigration.ts'];
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-2790-AUTOMATION-NATIVE-RESTORE', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-native-restore-2790.md',
  source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/CONF/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'],
  covered: 'Default native automation managers/stores and original bundle lifecycle. Selected native provider migration call2 is held then refuses candidate startup. Old control remains draining, changed Cron unpublished and exact AO owner retained. Successful original-config reconstruction creates a new Cron owner, reads original scheduled task with exact identity/schedule/revision, and next created task uses original UTC instead of rejected Asia/Shanghai config; original startup Error remains caller-visible. Separate call3 restore refusal retains exact ordered [startupError,restoreError], starts no project runtime, leaves Cron unpublished and original native task bytes intact. Final stop unpublishes remaining owner; no task dispatch/abort.',
  remaining: 'Provider migration method is a selected controlled failure; all other migration/discovery/storage and managers are original. No OS failure at an arbitrary migration write, active task, concurrent reload/stop/start, restoration after partial project activation, physical Gateway resource or real provider claim. Successful migration may reformat JSON while preserving business record; byte identity asserted only before migration and on no-successful-restore branch.',
  excluded_fixture: 'a1/2: cold normalized task adds lastRunId:undefined; b1/2: demanded byte identity after native migration which rewrites JSON formatting. Corrected c preserves deep exact business fields and parsed native JSON equality, retains failed logs/candidates; not product findings.',
  focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length, type_profile: 'Original workspace strict TypeScript/noEmit selected test root; frozen behavior separate.',
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Automation Restore 2790\n\nAUTHOR_EXECUTED_BOUNDED2/2, focused types0/' + program.getSourceFiles().length + '.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.excluded_fixture + '\n\nCaptured ' + candidate.files.length + ' files; drift ' + JSON.stringify(drift) + '. Two new names311 to313. Historical41 reds/31 findings/51 W6 bounded groups unchanged. W4 pending, no production change/provider send/cross-chat message.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_native_restore_2790); row.automation_native_restore_2790 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 3);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-2800-RQ28-DISPATCH-RECEIVED', source: 'Coordinator16:34 delegation',
  responds_to: 'W5-2720-TASK-GROUP-CONSUMER', status: 'FORMALLY_DISPATCHED_INDEPENDENT_REVIEW', consumer_reviewer: 'W4', provider_reviewer: 'W2',
  prior_7_6_tests_repeated: false, catalog_linux_2_2_repeated: false, historical_39_1_reclassified: false, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 313, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 51, whole_clause_pass: false });
const update = 'Checkpoint2800: native replacement startup/restore2790 c2/2/types0/' + program.getSourceFiles().length + ', three clause attachments. Exact old config/new owner/original future task under successful restore; exact ordered startup+restore errors and no Cron publication on failed restore. a/b fixture normalization/JSON formatting assumptions retained/excluded. Two names311 to313;51 bounded W6 groups/historical41 reds31 findings unchanged. Coordinator16:34 confirms2720 review formally W4 consumer/W2 provider; original7/6 and catalog2/2 not repeated,39/1 not recast. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2800.json'), JSON.stringify({ exit_code: 0, tests: 2, focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  captured_files: candidate.files.length, current_drift: drift, clause_attachments: count, selected_w5_green_names: 313, bounded_w6_groups: 51, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 2, attachments: count, names: 313, focused_type_sources: program.getSourceFiles().length, captured_files: candidate.files.length }));
