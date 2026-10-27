import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-native-wire-a';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/gateway/client/RemoteGateway.ts', 'src/gateway/client/GatewayWsClient.ts', 'src/gateway/server/GatewayWsConnection.ts',
  'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts', 'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'];
for (const file of [candidate.tests[0], ...source]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-3030-AUTOMATION-NATIVE-WIRE', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-native-wire-3030.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, test: candidate.tests[0], source, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/CALL/BOUNDARY', 'cron/TYPES/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/TYPES/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'],
  covered: 'Actual native loopback ws WebSocketServer plus Node native WebSocket/GatewayWsClient/RemoteGateway authenticate and exchange original JSON request/response through original GatewayWsConnection and actual createLocalGateway/default native automation managers/stores. Cron create/update retains original task/session and increments revision, stale original revision conflicts, list returns exact committed record, delete removes it, stop and run-now refuse missing original. AO apply persists result_unknown before original .apply dispatch, public abort reaches exact original session/child/reason and held response stays pending after apply result. Native original cycle refuses a second apply/no replay; missing plan rerun refuses. One submit/abort and exact session closes. Client sockets/server close in finally before native owners dispose.',
  reused: '3000 controlled JSON seven-operation mapping and2920/2950 direct public native lifecycle evidence reused;this assertion adds native client/socket plus actual original domain consumer chain. No earlier assertions rerun/recount.',
  remaining: 'ws server adapts text frames to original GatewayWsConnection;native GatewayServer HTTP upgrade/framing implementation not executed and current HTTP host avoided. Controlled automation turn facade,not full AgentLoop/provider/business apply/physical cancellation. Same-process runtime,no cold OS recovery/disconnect-mid-business claim.3030 stable candidate requires separate W4 review;old2750/2890 acceptance does not cover it.2830 direct bundle overlap OPEN/W6 dispatched;2650 provider repair W2 pending.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Automation WebSocket Consumer 3030\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.reused + '\n\n' + entry.remaining + '\n\nCaptured ' + candidate.files.length + ' files/current drift ' + JSON.stringify(drift) + '. One selected name318 to319;54 W6 groups/historical41 reds31 findings unchanged. No production edit/provider send/cross-chat message. Goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_native_wire_3030); row.automation_native_wire_3030 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 6);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report: entry.report, run_id: run.run_id,
  candidate: run.candidate, artifact: run.artifact, independent_review: 'W4 pending;new native wire chain separate from prior receipts', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 319, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 54, whole_clause_pass: false });
const update = 'Checkpoint3040: native loopback WebSocket automation3030 a1/1/types0/' + entry.focused_type_sources + ', six attachments. Original native client/Remote/connection/public Gateway/default domain controls and stores preserve Cron CAS/ownership,AO exact apply-abort/unknown-no-replay. ws text adapter excludes native HTTP upgrade/framing;controlled turn excludes model/business apply. One name318 to319/W6 groups54/historical41 reds31 findings unchanged. Separate stable W4 queue;2830 W6 dispatched OPEN. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-3040.json'), JSON.stringify({ exit_code: 0, tests: 1, types: 0, sources: entry.focused_type_sources, captured_files: candidate.files.length,
  current_drift: drift, attachments: count, selected_w5_green_names: 319, bounded_w6_groups: 54, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 319 }));
