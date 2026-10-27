import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-text-protocol-b';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const file of [candidate.tests[0], 'src/gateway/client/RemoteGateway.ts', 'src/gateway/server/GatewayWsConnection.ts']) assert.ok(!drift.includes(file));
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-3000-AUTOMATION-TEXT-PROTOCOL', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-text-protocol-3000.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, test: candidate.tests[0], captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/CALL/BOUNDARY', 'cron/TYPES/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/TYPES/BEHAVIOR'],
  covered: 'Original RemoteGateway and GatewayWsConnection use actual JSON text handshake/request/response frames through controlled text connection. Seven previously unselected operations create/list/delete/stop/run-now/apply/rerun preserve original methods, request project/task/run/cycle/plan fields, correlated response IDs, business false/refusal/result_unknown payloads, one call/response per operation and unchanged caller input. All executed serially. Prior Cron update dispatcher/client named test and AO abort Remote mapping source-inspected and reused, not recounted.',
  remaining: 'Controlled Gateway business handlers and client.request/text connection;not actual native GatewayWsClient/socket/auth transport or domain persistence. No validation/all malformed inputs/notification disconnect/unknown-result recovery claim. Existing native Gateway consumers2920/2950 remain separate and pending W4 review, not wire acceptance. Current frozen dependency drift recorded without whole closure acceptance.',
  failed_history: 'a transform failure before execution due missing object-literal brace;initial focused check10 derivative parse diagnostics. b fixes brace only;original failed artifact retained/excluded as fixture error.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Automation Text Protocol 3000\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.failed_history + '\n\nCaptured ' + candidate.files.length + ' files/current drift ' + JSON.stringify(drift) + '. One selected name317 to318;54 W6 groups/historical41 reds31 findings unchanged. No production edit/provider send/cross-chat message. Goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_text_protocol_3000); row.automation_text_protocol_3000 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report: entry.report, run_id: run.run_id,
  candidate: run.candidate, artifact: run.artifact, independent_review: 'W4 pending;separate from2750/2890 and2920/2950', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 318, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 54, whole_clause_pass: false });
const update = 'Checkpoint3010: original Remote/WebSocket JSON text protocol3000 b1/1/workspace types0/' + entry.focused_type_sources + ', four call/type attachments. Seven uncovered operation mappings/correlated results/input preservation, existing update/abort mapping reused. Controlled text/business facade,no native socket/domain inference. a parse fixture retained. Selected317 to318/W6 groups54/historical41 reds31 findings unchanged. New stable W4 queue separate;2830 W6 dispatched OPEN. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-3010.json'), JSON.stringify({ exit_code: 0, tests: 1, types: 0, sources: entry.focused_type_sources, captured_files: candidate.files.length,
  current_drift: drift, attachments: count, selected_w5_green_names: 318, bounded_w6_groups: 54, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 318 }));
