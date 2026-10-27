import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-gateway-controls-b';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))); assert.deepEqual(drift, []);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-2950-AO-GATEWAY-CONTROLS', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/ao-gateway-controls-2950.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, test: candidate.tests[0], captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'],
  covered: 'Actual createLocalGateway public alwaysOnApply/alwaysOnAbort reach ProjectAutomationBundle/default native manager/runtime/stores. Foreign session refuses before abort. Original cycle result_unknown and exact native lock parent run commit before single .apply dispatch; session override installed. Public abort forwards original session/.apply run/reason and returns original parent run. Bundle stop waits held original abort after apply result and close; apply waits held close, override retires, lock releases, session closes once. Controlled result_unknown stays native cycle state. Fresh native bundle/Gateway refuses same cycle result_unknown without replay/abort/close, original cycle/plan bytes unchanged.',
  reused: 'Original always-on-control-port RPC mapping and1150/1330 direct-runtime abort-drain plus1320 apply unknown settlement inspected, not rerun. New assertion joins actual public Gateway/native manager consumer path.',
  remaining: 'Native snapshot diff and persistent stores but controlled narrow turn facade; no actual model/tool apply/business filesystem modification or physical model cancellation. Fresh composition shares OS process, no crash/cold OS proof. Unknown cycle remains reconciliation requirement, no recovered business success or complete transport/protocol/observer claim. Concurrent bundle stop/reload2830 separate OPEN;W4 review pending.',
  failed_history: 'a0/1 reached native apply/abort cleanup then fixture read of never-created plans/index.json failed;two focused diagnostics missing error.recoverable/optional runId. b seeds unrelated native plan and supplies required typed event/runId narrowing. a frozen artifact retained/excluded, no product defect.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Always-On Public Gateway Controls 2950\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.reused + '\n\n' + entry.remaining + '\n\n' + entry.failed_history + '\n\nCaptured ' + candidate.files.length + ' files/drift[]. One name316 to317;54 W6 groups/historical41 reds31 findings unchanged. No production edit/provider send/cross-chat message. Goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_gateway_controls_2950); row.ao_gateway_controls_2950 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: 'W4 pending', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 317, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 54, whole_clause_pass: false });
const update = 'Checkpoint2960: actual Gateway/native AO apply-abort2950 b1/1/workspace types0/' + entry.focused_type_sources + ', four attachments. Exact parent/.apply/session, predispatch uncertainty/native lock, held close and abort drained by bundle stop, cold public result_unknown refusal/byte preservation/no replay. a missing plan fixture and two typing diagnostics retained/excluded. Selected316 to317/W6 groups54/historical41 reds31 findings unchanged. Controlled turn/no business apply/native model cancellation claim;2830 separate OPEN. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-2960.json'), JSON.stringify({ exit_code: 0, tests: 1, types: 0, sources: entry.focused_type_sources, captured_files: candidate.files.length,
  attachments: count, selected_w5_green_names: 317, bounded_w6_groups: 54, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 317 }));
