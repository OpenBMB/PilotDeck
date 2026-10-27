import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file)), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
let attachments = 0, frozenFiles = 0, preserved = 0;
for (const [name, key, count] of [['automation-gateway-observation-2890', 'automation_gateway_observation_2890', 6],
  ['cron-gateway-controls-2920', 'cron_gateway_controls_2920', 4], ['ao-gateway-controls-2950', 'ao_gateway_controls_2950', 4]]) {
  const entry = jsonl(join(base, 'reviews/' + name + '.jsonl'))[0], run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []); assert.equal(entry.focused_type_diagnostics, 0);
  const candidate = json(run.candidate); frozenFiles += candidate.files.length;
  assert.ok(existsSync(run.artifact)); assert.ok(readFileSync(join(cwd, candidate.tests[0])).equals(readFileSync(join(run.cwd, candidate.tests[0]))));
  assert.equal(entry.clauses.length, count);
  for (const id of entry.clauses) { const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); assert.equal(row[key].whole_clause_pass, false); attachments++; }
}
for (const [name, expected] of [['w6-knowledge-process-2910', [14]], ['w6-web-knowledge-2940', [11, 0]]]) {
  const entry = jsonl(join(base, 'reviews/' + name + '.jsonl'))[0], run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.deepEqual(run.executions.map(row => row.passing.length), expected); assert.deepEqual(run.drift, []);
  for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(run.cwd, file))));
  frozenFiles += run.comparisons.length;
  for (const row of entry.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++; }
}
assert.equal(preserved, 8);
const reuse = jsonl(join(base, 'reviews/automation-exact-reuse-2970.jsonl'))[0]; assert.equal(reuse.behavioral_tests_added, 0); assert.equal(reuse.mappings.length, 10);
for (const mapping of reuse.mappings) { const row = clauses.find(row => row.subrequirement_id === mapping.id); assert.equal(row.automation_exact_reuse_2970.evidence.id, mapping.evidence_id); attachments++; }
assert.equal(attachments, 24);
const red = jsonl(join(base, 'reviews/automation-stop-overlap-2830.jsonl'))[0]; assert.equal(red.status, 'OPEN_CONFIRMED');
for (const row of red.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); preserved++; }
const goal = json(join(base, 'reviews/goal-receipt-2980.json')); assert.equal(goal.goal.status, 'active');
const scripts = ['W5-review-frozen-1710.mjs', 'W5-run-obligations-0503.mjs', 'W5-bind-gateway-observation-2900.mjs',
  'W5-bind-process-review-2910.mjs', 'W5-bind-cron-controls-2930.mjs', 'W5-bind-web-review-2940.mjs',
  'W5-bind-ao-controls-2960.mjs', 'W5-bind-automation-reuse-2970.mjs', 'W5-validate-checkpoint-2980.mjs'];
for (const name of scripts) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + name]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation', ...scripts.map(name => 'tests/nonfrontend-conformance/' + name),
  'tests/nonfrontend-conformance/W5-automation-gateway-observation-2890.spec.ts', 'tests/nonfrontend-conformance/W5-cron-gateway-controls-2920.spec.ts',
  'tests/nonfrontend-conformance/W5-ao-gateway-controls-2950.spec.ts'], { cwd });
const validation = { run_id: 'W5-2980-checkpoint-validation', finished_at: new Date().toISOString(), exit_code: 0, selected_w5_green_names: 317,
  historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 54, unique_clauses: 531, prior_unique_runs: runs.length,
  new_selected_assertions: 3, new_types: [0, 0, 0], new_clause_attachments: attachments, captured_files: frozenFiles, preserved_originals: preserved,
  w6_independent_commands: { frozen663: [14], frozen668: [11, 'syntax0'] }, syntax_checks: scripts.length, scoped_whitespace_exit: 0,
  provider_sends_new: 0, provider_total: 10, task2720: 'W4 consumer independently accepted7/6/3/legacy1 separate runs;2650 group pending W3 provider dual-failure repair/W2',
  separate_open: '2830 direct public bundle stop/reload;normal CLI outer serial drain inspected2880', constrained_linux_sandbox: 'W5-2510 exact prerequisite pending',
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/validation-2980.json'), JSON.stringify(validation, null, 2));
const update = 'Checkpoint2980: focused consistency exit0;three native public Gateway assertions2890/2920/2950 each1/1/types0/1488 plus24 direct/reused clause attachments. W6 independent66314/14 and66811/11+syntax0,663 CLI reused for668 not rerun;11 historical originals preserved.531 unique clauses/' + runs.length + ' prior unique runs,' + frozenFiles + ' new captured files,nine syntax/scoped whitespace0. Selected W5 names317/W6 bounded groups54/historical41 first reds31 findings. Coordinator17:04 task2720 consumer W4 accepted separately;2650 group still pending W3 dual-failure/W2.2830 direct bundle OPEN/CLI outer serialization retained. No new provider sends(total10)/production edits/cross-chat messages;goal actual ACTIVE.';
add(join(base, 'reviews/checkpoint-2980.md'), '# W5 Checkpoint 2980\n\n' + update + '\n\nPublic Cron native update/delete/stop and AO native apply/abort gaps now have bounded actual Gateway consumer evidence. Shared native sink public query proves approved projection and memory-only cold boundary. Controlled automation turn facades exclude full AgentLoop/provider/physical cancellation/business apply;fresh composition is not cold OS process.2920 captured ExecutionWorldBundle disposal branch drift excluded and recorded, no current full closure acceptance.\n\nNext local audit continues concrete protocol transport/assembly/config consumers by named source reuse before any missing minimal assertion. W6 actual OS CLI/Web signal work remains separate and should not be inferred from663/668 VM emitters. Linux constrained task sandbox needs exact executable/rootfs/config/delegated cgroup;Windows user excluded/not tested. Preserve existing reds,await original W3 stable dual-failure provider disposition and coordinator/W2 evidence rather than repairing production here. No whole clause or goal completion.\n');
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
const runsFile = join(base, 'runs.jsonl'), last = read(runsFile).trimEnd().split('\n').at(-1); replace(runsFile, last, last + '\n' + JSON.stringify(validation));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
