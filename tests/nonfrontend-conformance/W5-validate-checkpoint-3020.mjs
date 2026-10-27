import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file)), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl')), queue = jsonl(join(base, 'coordination-requests.jsonl'));
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531); assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
const entry = jsonl(join(base, 'reviews/automation-text-protocol-3000.jsonl'))[0], run = runs.find(row => row.run_id === entry.run_id);
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.equal(entry.focused_type_diagnostics, 0); assert.deepEqual(run.drift, []);
for (const file of [entry.test, 'src/gateway/client/RemoteGateway.ts', 'src/gateway/server/GatewayWsConnection.ts']) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))));
for (const id of entry.clauses) { const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row.automation_text_protocol_3000.evidence, entry); assert.equal(row.automation_text_protocol_3000.whole_clause_pass, false); }
const failed = runs.find(row => row.run_id === 'W5-0503-automation-text-protocol-a'); assert.equal(failed.exit_code, 1); assert.ok(read(failed.artifact).includes('TransformError'));
for (const id of ['W5-2920-CRON-GATEWAY-CONTROLS', 'W5-2950-AO-GATEWAY-CONTROLS', 'W5-3000-AUTOMATION-TEXT-PROTOCOL']) {
  const delivery = queue.filter(row => row.request_id === id).at(-1); assert.equal(delivery.status, 'STABLE_CANDIDATE_READY_FOR_W4'); assert.ok(existsSync(delivery.candidate)); assert.ok(existsSync(delivery.artifact));
}
const overlap = queue.filter(row => row.request_id === 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP').at(-1);
assert.equal(overlap.status, 'OPEN_CONFIRMED_DISPATCHED_TO_W6'); assert.equal(overlap.candidate_review, 'AWAIT_STABLE_W6_DELIVERY');
const previous = json(join(base, 'reviews/validation-2980.json')); assert.equal(previous.exit_code, 0); assert.equal(previous.bounded_w6_groups, 54);
assert.equal(json(join(base, 'reviews/goal-receipt-3020.json')).goal.status, 'active');
const scripts = ['W5-run-obligations-0503.mjs', 'W5-bind-coordination-2990.mjs', 'W5-bind-text-protocol-3010.mjs', 'W5-validate-checkpoint-3020.mjs'];
for (const name of scripts) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + name]);
execFileSync('git', ['diff', '--check', '--', 'docs/plan/nonfrontend-conformance/W5/remediation', ...scripts.map(name => 'tests/nonfrontend-conformance/' + name), 'tests/nonfrontend-conformance/W5-automation-text-protocol-3000.spec.ts'], { cwd });
const validation = { run_id: 'W5-3020-checkpoint-validation', exit_code: 0, finished_at: new Date().toISOString(), selected_w5_green_names: 318, bounded_w6_groups: 54,
  historical_first_red_assertions: 41, w5_findings: 31, unique_clauses: 531, prior_unique_runs: runs.length, text_protocol_pass: 1, text_protocol_types: 0,
  type_sources: entry.focused_type_sources, captured_files: entry.captured_files, attachments: 4, stable_w4_deliveries: 3, syntax_checks: 4, scoped_whitespace_exit: 0,
  overlap2830: 'OPEN_CONFIRMED_DISPATCHED_TO_W6/original counterexample relation required', task2720: 'W4 consumer bounded accepted,2650 group W3 provider dual-failure/W2 pending',
  provider_sends_new: 0, provider_total: 10, goal_status: 'active', whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/validation-3020.json'), JSON.stringify(validation, null, 2));
const update = 'Checkpoint3020: four focused syntax/scoped whitespace0,531 unique clauses/' + runs.length + ' prior run IDs, text protocol3000 b1/1/types0/1335/four attachments and a transform failure preserved.318 selected W5/54 bounded W6 groups/historical41 first reds31 findings.2920/2950/3000 stable candidates individually queued W4,2830 formally dispatched W6 with original relation required. W4 accepts2750/2890/task2720 consumer only;2650 provider dual-failure W3/W2 remains pending. No sends/production edits/cross-chat messages;goal actual ACTIVE.';
add(join(base, 'reviews/checkpoint-3020.md'), '# W5 Checkpoint 3020\n\n' + update + '\n\nThis segment completes three actual native Gateway consumer/observation assertions and one controlled JSON protocol mapping assertion, plus independent frozen W6 knowledge CLI listener663 and Web startup668 repairs. Separate review and execution scopes remain explicit. No broad suites or accepted historical cases rerun.\n\nNext audit should inspect concrete remaining original protocol/assembly/config evidence before new tests. Native GatewayWsClient/socket integration remains unproven by3000;public query remains memory-only,controlled turns exclude physical provider cancellation/business apply and fresh compositions exclude cold OS process.2830 awaits stable W6 candidate/original test combination;2650 provider dual-failure awaits original owner/W2 receipt. Actual OS signals/Python/Web resource cleanup remain W6/W3 scope. Linux constrained sandbox exact executable/rootfs/config/delegated cgroup remains pending;Windows user excluded/not tested. Full objective not completed;goal active.\n');
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
const runsFile = join(base, 'runs.jsonl'), last = read(runsFile).trimEnd().split('\n').at(-1); replace(runsFile, last, last + '\n' + JSON.stringify(validation));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
