import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-real-provider-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString(), runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(new Set(runs.map(run => run.run_id)).size, runs.length); assert.equal(clauses.length, 531);
let attachments = 0; const names = new Set(), captureRelations = [];
for (const [report, key, count, newName] of [
  ['ao-config-loader-2370', 'ao_loader_2370', 2, true],
  ['cron-config-boundaries-2400', 'cron_config_2400', 3, true],
  ['automation-provider-original-2420', 'automation_provider_2420', 7, true],
  ['ao-standalone-original-2430', 'ao_standalone_2430', 2, true],
  ['linux-native-signal-2450', 'native_linux_2450', 2, true],
  ['cron-real-provider-2460', 'real_provider_2460', 1, true],
  ['linux-cron-recovery-2480', 'linux_cron_recovery_2480', 1, false],
  ['ao-real-provider-2500', 'ao_real_provider_2500', 1, true],
]) {
  const entry = jsonl(join(base, 'reviews/' + report + '.jsonl'))[0], run = runs.find(run => run.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.equal(run.passing.length, count); assert.deepEqual(run.drift, []);
  assert.equal(JSON.parse(read(entry.typecheck)).diagnostics, 0);
  const candidate = JSON.parse(read(run.candidate)), directory = join(run.candidate, '..');
  const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(directory, file))));
  for (const file of [...entry.source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
  captureRelations.push({ run_id: run.run_id, files: candidate.files.length, current_drift: drift, scope: 'frozen candidate evidence, no current full closure acceptance' });
  for (const name of entry.assertions) { if (newName) { assert.ok(!names.has(name)); names.add(name); } }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); attachments++;
  }
}
assert.equal(names.size, 18); assert.equal(attachments, 31);
const defects = jsonl(join(base, 'defects.jsonl'));
assert.deepEqual(defects.filter(row => row.status === 'OPEN_CONFIRMED'), []);
for (const id of ['W5-CR-14', 'W5-WF-02', 'W5-AO-16', 'W5-AO-17', 'W5-AO-18', 'W5-AO-19', 'W5-AO-20', 'W5-AO-21']) {
  const row = defects.find(row => row.id === id); assert.equal(row.status, 'FIXED_PENDING_REVIEW'); assert.ok(row.independent_review_2380);
}
const pt = defects.find(row => row.id === 'W5-PT-01'); assert.equal(pt.status, 'FIXED_PENDING_REVIEW'); assert.ok(pt.independent_review_2410);
const w4 = jsonl(join(base, 'reviews/W4-2240-received-2380.jsonl'))[0];
assert.equal(w4.separate_focused_runs.length, 10); assert.equal(w4.separate_focused_runs.reduce((sum, run) => sum + run.counts.pass, 0), 24);
assert.equal(w4.separate_original_workflow.counts.pass, 12); assert.equal(w4.exact_original_runs.length, 8);
assert.equal(w4.exact_original_runs.reduce((sum, run) => sum + run.counts.pass, 0), 11);
const ptReceipt = jsonl(join(base, 'reviews/W4-pt01-received-2410.jsonl'))[0]; assert.deepEqual(ptReceipt.separate_runs.map(run => run.counts.pass), [2, 5, 2, 3]);
const dialog = jsonl(join(base, 'reviews/w6-dialog-583-589-592-2390.jsonl'))[0];
assert.deepEqual(dialog.actual_commands_counts, [34, 15]); assert.equal(dialog.source_test_relations.length, 7);
const dialogRun = runs.find(run => run.run_id === dialog.run_id); assert.equal(dialogRun.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
for (const item of dialogRun.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
const files = ['W5-bind-loader-2370.mjs', 'W5-receive-w4-2380.mjs', 'W5-bind-dialog-2390.mjs', 'W5-bind-cron-config-2400.mjs',
  'W5-receive-pt01-2410.mjs', 'W5-bind-provider-2420.mjs', 'W5-bind-standalone-2430.mjs', 'W5-run-linux-2450.mjs',
  'W5-bind-environment-2470.mjs', 'W5-bind-recovery-2490.mjs', 'W5-bind-ao-provider-2510.mjs',
  'W5-run-obligations-0503.mjs', 'W5-validate-checkpoint-2520.mjs'];
for (const file of files) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + file]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation',
  ...files.map(file => 'tests/nonfrontend-conformance/' + file),
  'tests/nonfrontend-conformance/W5-cron-config-boundaries-2400.spec.ts', 'tests/nonfrontend-conformance/W5-linux-signal-2450.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-real-provider-2460.spec.ts', 'tests/nonfrontend-conformance/W5-ao-real-provider-2500.spec.ts'], { cwd });
const receipt = { run_id: 'W5-2520-checkpoint-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  new_selected_names_since2360: names.size, prior_selected_names: 280, unique_selected_green_names: 298,
  clause_attachments: attachments, historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 38,
  independent_reviewed_known_repairs: 9, author_status_preserved: 'FIXED_PENDING_REVIEW',
  separate_w4_2240_counts: { focused_commands: 10, focused_named_total: 24, workflow: 12, original_commands: 8, original_named_total: 11 },
  separate_w4_pt01_counts: [2, 5, 2, 3], separate_w6_dialog_counts: [34, 15],
  environment_profiles: { linux_signal: 2, linux_recovery: 1, real_cron: 1, real_always_on: 1, actual_real_http_sends: 3,
    linux_recovery_reuses_old_assertion_no_recount: true, credentials_process_local_only: true, windows: 'USER_EXCLUDED_NOT_TESTED' },
  capture_relations: captureRelations, syntax_scripts: files.length, whitespace_exit: 0,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(root, 'validation-2520.json'), JSON.stringify(receipt, null, 2) + '\n');
add(join(base, 'reviews/checkpoint-2520.md'), '# W5 Checkpoint 2520\n\nActual focused validator exit0 at' + receipt.finished_at + ':18 distinct new selected names since2360,31 clause attachments,13 script syntax checks and scoped diff whitespace0. Selected greens298, historical41 first-red assertions/31 findings,38 bounded W6 groups. No aggregate behavioral suite fabricated.\n\nActual separate new groups:2370 loader2/2,2400 Cron config3/3,2420 original option-forwarding7/7,2430 original standalone2/2,2450 Linux watcher/signal drain2/2,2460 real Cron b1/1,2480 Linux recovery1/1(reuses existing name, no recount),2500 real Always-On1/1. Each focused local dependency typecheck0. Real requests total3(1Cron+2Always-On),HTTP200, credentials only process-local. Linux remote source byte comparisons804/790; Windows user explicitly excluded/not tested.\n\nW4 independent bounded receipts received for all nine2240/PT01 repairs.2240 ten focused commands24 names, separate Workflow12/12,eight original commands11 names; PT01 four commands2/5/2/3. Author statuses retained; original reds/fixtures retained and AO21 original-test blanket claim corrected. W6 frozen592 separate34/15 supplies583/589/592 groups with seven byte comparisons; accepted-answer evolving cleanup excluded,586 source-only.\n\nCapture current-drift details are recorded in validation-2520.json; frozen conclusions are not complete current dependency closure acceptance. No production edit or shared dependency/build/permission change. Concrete Linux constrained task sandbox profile requires coordinator owner configuration; NodeSandboxPort is Seatbelt-only and nsjail absent noninteractive PATH. Full Gateway/AgentLoop real-provider profile remains separate from narrow controlled adapters. Goal stays active; no whole-clause or parent completion claim.\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(receipt));
