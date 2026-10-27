import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-cron-gateway-controls-b';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
assert.deepEqual(drift, ['src/tool/execution-world/ExecutionWorldBundle.ts']);
for (const file of [candidate.tests[0], 'src/cli/ProjectAutomationBundle.ts', 'src/gateway/client/InProcessGateway.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts']) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-2920-CRON-GATEWAY-CONTROLS', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/cron-gateway-controls-2920.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, test: candidate.tests[0], captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'],
  covered: 'Actual createLocalGateway public Cron controls reach original ProjectAutomationBundle/default native manager/runtime/store. Conflicting expectedRevision does not alter original task; valid update increments exactly once and preserves task/session ownership. Delete removes only selected future task and closes its session. Public run-now creates original child, actual timer dispatches once; public cronStop by original runId waits held original abort even after turn/session close. One native stopped history matches exact child/run/session, child removed, updated parent unchanged. Fresh native bundle/Gateway public cronList restores only original parent plus one stopped run with byte-identical history/no additional submissions or aborts.',
  reused: 'Original tests/gateway/capabilities.spec.ts named Gateway Cron RPCs delegate every operation to the configured host controller and1200 direct runtime held-abort controls inspected; not rerun.2920 adds actual native chain rather than recounting delegation/direct runtime cases.',
  remaining: 'Controlled turn facade, no full AgentLoop/provider or physical model cancellation. Fresh composition in same OS process, not cold process/crash. One captured dependency current drift ExecutionWorldBundle.ts is concurrent W3 dual-failure disposal repair;2920 never creates a session/turn/execution-world via Gateway and uses controlled automation turn facade. Frozen behavior valid for captured closure only, workspace type check separate;no current full closure acceptance. No complete protocol transport or multiproject mutation acceptance;2830 concurrent bundle lifecycle remains separate OPEN. Independent W4 review pending.',
  failed_history: 'a behavior1/1 but focused check reports three optional legacy revision diagnostics; b asserts native revision exists and uses narrowed numeric value. a frozen test/result retained, no product defect.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Cron Public Gateway Controls 2920\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.reused + '\n\n' + entry.remaining + '\n\n' + entry.failed_history + '\n\nCaptured ' + candidate.files.length + ' files/current drift ' + JSON.stringify(drift) + '. Initial binder full-closure assertion stopped before mutations when concurrent W3 change appeared;source-inspected unrelated disposal branch excluded. One name315 to316;53 W6 groups/historical41 reds31 findings unchanged. No production edit/provider send/cross-chat message. Goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.cron_gateway_controls_2920); row.cron_gateway_controls_2920 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: 'W4 pending', cross_chat_message_sent: false });
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-2930-RQ29-DISPATCH-RECEIVED', status: 'COORDINATOR_DISPATCH_RECORDED', received: '2026-10-23 17:04 Asia/Shanghai',
  task2720: 'W4 independently accepted consumer separate7/7,6/6,3/3,legacy1/1;2650 whole group NOT accepted:W2 reports W3 provider dual-failure loses original error, W3 repair dispatched',
  review668: 'W6-WEB-KNOWLEDGE-STARTUP-668 stable queued for W5 independent review;6632910 already bounded/no rerun;native OS signal evidence remains W6 in progress', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 316, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 53, whole_clause_pass: false });
const update = 'Checkpoint2930: actual Gateway/native Cron controls2920 b1/1/workspace types0/' + entry.focused_type_sources + ', four attachments. Original conflict/update/delete, held active stop and cold parent/history/no resend. a optional revision typing retained. Selected315 to316/W6 groups53/historical41 reds31 findings unchanged. Coordinator17:04:W4 accepts task2720 consumer7/6/3/legacy1 separately;2650 whole group remains pending W3 provider dual-failure repair per W2.668 stable review queued,6632910 not repeated. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-2930.json'), JSON.stringify({ exit_code: 0, tests: 1, types: 0, sources: entry.focused_type_sources, captured_files: candidate.files.length,
  attachments: count, selected_w5_green_names: 316, bounded_w6_groups: 53, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 316 }));
