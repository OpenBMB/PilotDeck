import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-native-reload-a';
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
assert.equal(JSON.parse(read(join(root, 'typecheck-2690.json'))).diagnostics, 0);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/always-on/runtime/AlwaysOnManager.ts'];
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const entry = { id: 'W5-2690-AUTOMATION-NATIVE-RELOAD', status: 'AUTHOR_EXECUTED_BOUNDED',
  report: 'reviews/automation-native-reload-2690.md', source, test: candidate.tests[0], run_id: run.run_id,
  artifact: run.artifact, candidate: run.candidate, captured_files: candidate.files.length, current_drift: drift,
  typecheck: join(root, 'typecheck-2690.json'), assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/CONF/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'always-on/CONF/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'],
  covered: 'Original ProjectAutomationBundle with default native Cron/Always-On managers and native storage. Changed Cron family is unpublished while unchanged Always-On owner remains exact instance; replacement differs, prior control refuses draining, new control reads exact original future task. Disabling Always-On retains Cron owner, old rerun refuses not_ready, fallback is published, original plan index stays byte-identical. Cached stop unpublishes controls/tools and plan remains unchanged.',
  remaining: 'Direct typed configs, local Gateway facade that must never dispatch, no active turn or timer tick. Selected successful reload only; malformed construction/start failure/restoration covered by existing fake-provider cases separately, not native failure acceptance. No concurrent reload/stop/start, live Gateway watcher, actual provider, cold OS process, power loss or all storage/backend acceptance.',
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Automation Reload 2690\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused types0/922 sources.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nCaptured closure ' + entry.captured_files + ' files; current drift: ' + JSON.stringify(drift) + '. W4 independent review pending. One new selected W5 name302 to303, historical41 first reds/31 W5 findings/48 bounded W6 groups unchanged. Separate native task descendant finding remains OPEN; no production edit/provider send/cross-chat message.\n');
let count = 0; const clausesPath = join(base, 'clauses.jsonl');
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_native_reload_2690); row.automation_native_reload_2690 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 6);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report,
  run_id: run.run_id, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report,
  selected_w5_green_names: 303, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 48, whole_clause_pass: false });
const update = 'Checkpoint2700: native automation generation reload2690 a1/1/types0/922 sources, six clause attachments. Real default managers/stores preserve original future task and plan index; selected Cron replacement fences old control/retains unchanged AO owner; AO disable keeps Cron owner/publishes fallback and cached stop unpublishes all. No dispatched turn/active reload concurrency/native failure restoration claim. One new selected name302 to303; historical41 reds/31 findings/48 W6 groups and separate task descendant OPEN retained. W3 stable2650 delivery awaited; goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2700.json'), JSON.stringify({ exit_code: 0, tests: 1, focused_type_diagnostics: 0,
  captured_files: candidate.files.length, clause_attachments: count, selected_w5_green_names: 303, bounded_w6_groups: 48,
  whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, attachments: count, names: 303, captured_files: candidate.files.length }));
