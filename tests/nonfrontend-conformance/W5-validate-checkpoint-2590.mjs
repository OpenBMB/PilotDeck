import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length); assert.equal(clauses.length, 531);
const dialog = jsonl(join(base, 'reviews/w6-dialog-drain-2530.jsonl'))[0];
const dialogRun = runs.find(row => row.run_id === dialog.run_id); assert.ok(dialogRun);
assert.deepEqual(dialogRun.executions.map(row => [row.exit_code, row.passing.length]), [[0, 8], [0, 6], [0, 13], [0, 3], [0, 2], [0, 15]]);
assert.equal(dialog.relations.length, 5); assert.equal(dialogRun.comparisons.length, 795);
for (const row of dialogRun.comparisons) assert.ok(readFileSync(join(dialogRun.source, row.file)).equals(readFileSync(join(dialogRun.cwd, row.file))));
for (const row of dialogRun.preserved) {
  assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
  assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime);
}
const finding = jsonl(join(base, 'reviews/w6-dialog-cancel-emitter-2530.jsonl'))[0];
assert.equal(finding.status, 'OPEN_CONFIRMED'); assert.equal(finding.owner, 'W6');
const red = runs.find(row => row.run_id === 'W5-2530-cancel-emitter-red'); assert.equal(red.exit_code, 1);
assert.match(read(red.artifact), /# pass 0\n# fail 1/);
let attachments = 0; const names = new Set(), captures = [];
for (const [report, key] of [['cron-gateway-real-provider-2540', 'cron_gateway_real_provider_2540'],
  ['ao-gateway-real-provider-2570', 'ao_gateway_real_provider_2570']]) {
  const entry = jsonl(join(base, 'reviews/' + report + '.jsonl'))[0], run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
  assert.equal(JSON.parse(read(entry.typecheck)).diagnostics, 0);
  for (const name of entry.assertions) { assert.ok(!names.has(name)); names.add(name); }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); attachments++;
  }
  const candidate = JSON.parse(read(run.candidate)), root = join(run.candidate, '..');
  const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
  for (const file of [...entry.source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
  captures.push({ run_id: run.run_id, files: candidate.files.length, current_drift: drift });
}
assert.equal(names.size, 2); assert.equal(attachments, 8);
const environment = jsonl(join(base, 'reviews/w6-environment-615-2560.jsonl'))[0];
assert.equal(environment.disposition, 'RECEIVED_REVIEWED_AUTHOR_ENVIRONMENT_EVIDENCE');
assert.equal(environment.independent_behavioral_rerun, false); assert.equal(environment.comparisons.length, 15);
assert.ok(environment.comparisons.every(row => row.equal));
const failed = runs.find(row => row.run_id === 'W5-0503-ao-gateway-real-provider-a'); assert.equal(failed.exit_code, 1);
const failureRoot = join(failed.candidate, '..'); assert.equal(JSON.parse(read(join(failureRoot, 'typecheck-2570.json'))).diagnostics, 2);
assert.match(read(failed.artifact), /result_unknown/);
const goal = JSON.parse(read(join(base, 'reviews/goal-receipt-2590.json'))); assert.equal(goal.goal.status, 'active');
const scripts = ['W5-review-frozen-1710.mjs', 'W5-run-obligations-0503.mjs', 'W5-bind-dialog-2530.mjs',
  'W5-dialog-cancel-emitter-drain-2530.spec.mjs', 'W5-native-config-loader-2540.mjs', 'W5-bind-gateway-provider-2550.mjs',
  'W5-review-environment-2560.mjs', 'W5-bind-ao-gateway-provider-2580.mjs', 'W5-validate-checkpoint-2590.mjs'];
for (const file of scripts) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + file]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation',
  ...scripts.map(file => 'tests/nonfrontend-conformance/' + file),
  'tests/nonfrontend-conformance/W5-cron-gateway-real-provider-2540.spec.ts',
  'tests/nonfrontend-conformance/W5-ao-gateway-real-provider-2570.spec.ts'], { cwd });
const validation = { run_id: 'W5-2590-checkpoint-validation', exit_code: 0, finished_at: new Date().toISOString(),
  new_selected_names_since2520: 2, unique_selected_green_names: 300, clause_attachments: attachments,
  historical_first_red_assertions: 41, w5_findings: 31, separate_cross_owner_open_findings: 1,
  accepted_bounded_w6_groups: 43, separate_dialog_counts: [8, 6, 13, 3, 2, 15],
  original_logs_preserved: 7, retained_test_relations: 5, environment_receipt_source_comparisons: 15,
  independent_environment_behavioral_rerun: false, provider_actual_sends_since2520: 7,
  provider_actual_sends_w5_total: 10, failed_fixture_sends_included: 3,
  focused_type_diagnostics_final: [0, 0], captures, syntax_checks: scripts.length, whitespace_exit: 0,
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/validation-2590.json'), JSON.stringify(validation, null, 2));
const update = 'Checkpoint2590: actual focused validator exit0; two distinct new full-Gateway/AgentLoop provider assertions bring W5 greens300, eight clause attachments, final types0/0, nine syntax checks/scoped whitespace0. Frozen W6 dialog five new bounded groups, separate8/6/13/3/2/15 commands,795 files/five retained tests/seven original logs verified; groups43. Separate new W6 cancel-emitter early-rejection counterexample0/1 remains OPEN. W6 environment615 receipt15 named source comparisons reviewed without new sends/remote rerun. Actual W5 provider sends since2520=7(Cron1+AO fixture3+AO final3), total10 including earlier3; failed fixture retained. Historical41 first reds/31 W5 findings unchanged. Windows excluded/not tested; Linux constrained sandbox binding pending. Goal receipt2590 ACTIVE, no completion/current complete closure/whole-clause claim.';
add(join(base, 'reviews/checkpoint-2590.md'), '# W5 Checkpoint 2590\n\n' + update + '\n\nCron2540 original automation/Gateway/stdio AgentLoop one real HTTP200 text turn completes native child and cold original composition keeps parent scheduled/history bytes unchanged without resend. Always-On2570 final b three HTTP200 sends execute original report host tool once, cold native plan/cycle/report/history/lock/overrides verified. Seeded snapshot/cycle, phase tool restriction, borrowed real modelFactory and constant config revision helper remain explicit limits; no all-provider/tool/cancel or full-discovery acceptance.\n\nAO a0/1 and two type diagnostics retained: model invoked report tool prematurely during execution, extra followup used capped request, final report continuation was refused before a fourth send. Corrected phase override excludes report tool during execution and optional Gateway type narrowed; final b1/1/types0. Not a product finding. Provider artifact scans Cron1769 and AO3554 files0 credential matches, values never printed.\n\nW6 new cross-owner finding W5-2530-W6-CANCEL-EMITTER-DRAIN: cancellation event sender throws after bus consumption and before held remove completes; tool rejects early. W5-only counterexample and exact failure retained, coordination request recorded for W6 owner; no production repair/cross-chat send. Five existing named drain repairs accepted only in bounded profiles, with this combination open.\n\nW6 environment615 author provider/public model_stream and Linux process evidence reviewed via original specs/logs/15 source comparisons. No new behavioral execution; native transcript directory already removed by author, so cold public accounting remains author-executed evidence. Linux warnings/old timeouts retained. No nsjail/cgroup/crash claim.\n\nNext concrete work: coordinator dispatch W6 cancellation finding; receive W4 independent bounded review for new provider2540/2570; approved original Linux task sandbox executable/rootfs/config/delegated cgroup binding for constrained background-task consumer. Remaining lifecycle/cancel/provider variants require exact missing-branch selection, no repeated easy calls or benchmark expansion. All current runners terminal; goal stays active.\n');
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
