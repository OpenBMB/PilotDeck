import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2480-linux-cron-recovery-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.run_id, 'W5-2480-linux-cron-recovery-a'); assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
assert.equal(run.remote_frozen_files_byte_equal, true); assert.equal(run.profile.platform, 'linux'); assert.equal(run.profile.files, 790);
assert.equal(JSON.parse(read(join(root, 'typecheck-2480.json'))).diagnostics, 0);
const assertion = run.passing[0].replace(/^ok \d+ - /, '');
const historical = new Set(jsonl(join(base, 'runs.jsonl')).filter(row => !['W5-2480-linux-cron-recovery-a'].includes(row.run_id))
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(historical.has(assertion), 'Linux run intentionally reuses the existing 2220 assertion name; profile evidence is distinct and is not recounted as a new green.');
const files = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const file of ['src/cron/runtime/CronRuntime.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/runtime/CronSchedule.ts', ...candidate.tests]) assert.ok(!files.includes(file), file);
const entry = { id: 'W5-2480-linux-cron-recovery', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['cron/LIFE/BOUNDARY', 'cron/PERSIST/BEHAVIOR', 'cron/PERSIST/BOUNDARY', 'cron/PROJECTION/BOUNDARY'],
  source: ['src/cron/runtime/CronRuntime.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/runtime/CronSchedule.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions: [assertion],
  profile: run.profile,
  covered: 'Actual jinan40 Linux x64 run of unchanged original 2220 cold recovery assertion with 790 frozen files byte-compared remotely. Two cold runtime generations consume prewritten terminal records only: once task is deleted, recurring task reschedules exactly once, result_unknown remains unknown, run-history bytes and mtime remain unchanged, no Gateway submit/abort effect occurs, and finished-session close occurs exactly once.',
  remaining: 'One Linux Node/kernel/filesystem profile and injected native JSONL records; no power-loss/fsync, cross-process concurrent recovery, corrupted path repair, or all-platform atomicity. Windows user explicitly excluded. Recovery/projection evidence only, not full Cron lifecycle closure.',
  typecheck: join(root, 'typecheck-2480.json'), focused_current_dependency_diagnostics: 0, captured_files: candidate.files.length,
  current_drift: files, independent_review: 'W4 pending', windows: 'USER_EXCLUDED_NOT_TESTED', report: 'reviews/linux-cron-recovery-2480.md',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Linux Cron Cold Recovery 2480\n\nAUTHOR_EXECUTED_BOUNDED actual1/1 on jinan40 Linux; remote frozen source comparison790/790; focused diagnostics0.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nCurrent drift at binding: ' + files.join(', ') + '. Frozen result retained, no current full closure acceptance. Binder preliminary failures before writes corrected duplicate-name accounting then explicit foreign dependency drift; no passed tests rerun.\n\nWindows user explicitly excluded/not tested; no PASS or evidence-based NOT_APPLICABLE. No shared environment mutation, provider credential, production edit or cross-chat send.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.linux_cron_recovery_2480); row.linux_cron_recovery_2480 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 4);
const report = 'reviews/environment-authorization-2470.md', reportPath = join(base, report); const reportBefore = read(reportPath);
replace(reportPath, reportBefore, reportBefore + '\n2480 Linux Cron cold recovery b1/1 on jinan40, 790 frozen files remotely equal, no Gateway effects; Windows remains user-excluded/not tested.\n');
const update = 'Checkpoint2490: 2480 Linux Cron cold recovery bound separately: b1/1 on jinan40 Linux x64,790 frozen files remotely equal, terminal records reused without Gateway effects. Existing 2220 assertion name is reused for a distinct Linux profile, so selected-green count remains297; four clause attachments added. Environment authorization progress2470 now includes2450 watcher/AO19,2460 real provider Cron and2480 recovery; pending Always-On real provider consumer and Linux task sandbox assessment. Goal active, Windows explicitly excluded/not tested, no production/shared changes.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
for (const [name, row] of [
  ['coordination-requests.jsonl', { request_id: 'W5-2490-LINUX-CRON-RECOVERY', status: 'AUTHORIZED_MINIMUM_EXECUTED', report: entry.report, run_id: run.run_id, windows: 'USER_EXCLUDED_NOT_TESTED', cross_chat_message_sent: false }],
  ['changes.jsonl', { id: 'W5-2490-LINUX-CRON-RECOVERY', production: [], report: entry.report, unique_selected_green_names: 297, historical_first_red_assertions: 41, findings: 31, whole_clause_pass: false }],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(root, 'validation-2490.json'), JSON.stringify({ run_id: 'W5-2490-linux-cron-recovery-validation', exit_code: 0, tests: 1,
  captured_files: candidate.files.length, remote_frozen_files: run.profile.files, current_drift: files, clause_attachments: count,
  type_diagnostics: 0, unique_selected_green_names: 297, historical_first_red_assertions: 41, findings: 31,
  accepted_bounded_w6_groups: 38, windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false, goal_complete: false }, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ selected_names: 297, clause_attachments: count, remote_frozen_files: run.profile.files }));
