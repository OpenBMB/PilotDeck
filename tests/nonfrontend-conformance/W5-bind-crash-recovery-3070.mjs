import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-crash-recovery-b';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/cron/runtime/CronRuntime.ts', 'src/cron/storage/CronTaskStore.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts',
  'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts', 'tests/nonfrontend-conformance/W5-automation-crash-entry-3060.ts'];
for (const file of [candidate.tests[0], ...source]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const original = JSON.parse(read('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-crash-recovery-a/types-3060.json'));
assert.equal(original.exit_code, 1); assert.equal(original.diagnostics.length, 2);
const entry = { id: 'W5-3060-AUTOMATION-CRASH-RECOVERY', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-crash-recovery-3060.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, test: candidate.tests[0], source, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/PERSIST/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'],
  covered: 'Actual owned native OS child dispatches one original Cron run and one AO apply through native runtimes/stores and controlled turn facade. Parent waits both original dispatch records, sends SIGKILL to exact owned child, waits physical close and verifies ESRCH. Separate second OS process starts native Cron runtime and recovers exactly original task/session/run as result_unknown with one cron_run_interrupted history record, refuses run-now already_running. Original AO cycle remains result_unknown and apply preflight refuses without dispatch or cycle-index mutation. Exactly two original effect lines remain byte-identical;second process exits0 and all owned children drained.',
  reused: 'Prior2920/2950 fresh-object persistence and3030 native wire evidence retained without rerun/recount.3060 adds real killed-process/separate-process recovery only.',
  remaining: 'Controlled turn facade excludes real provider/business apply. SIGKILL fixture is not machine crash/power-loss/fsync durability,graceful shutdown,transport reconnect or physical model cancellation. Original AO stale discovery lock retains killed pid/original parent run because unknown-cycle preflight refuses before lock acquisition;this is explicit retained state,not lock cleanup proof. AO scheduler startup/reconciliation not exercised. W4 independent review pending;2830 separately delivered W6 candidate requires original relation review;2650 W3/W2 pending.',
  preserved_attempt: 'a behavior1/1 with two TS18047 diagnostics;original captured test/log/types-3060.json retained; b adds explicit pipe assertions only.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Actual Process Crash Recovery3060\n\nAUTHOR_EXECUTED_BOUNDED b1/1, workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.reused + '\n\n' + entry.remaining + '\n\n' + entry.preserved_attempt + '\n\nCaptured' + candidate.files.length + '/current drift' + JSON.stringify(drift) + '. One selected name319 to320;54 W6 groups/historical41 first reds31 findings unchanged. No production/provider/shared build/cross-chat send. Goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_crash_recovery_3060); row.automation_crash_recovery_3060 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report: entry.report, run_id: run.run_id,
  candidate: run.candidate, artifact: run.artifact, independent_review: 'W4 pending;actual killed-process recovery candidate separate from earlier same-process chains', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 320, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 54, whole_clause_pass: false });
const update = 'Checkpoint3070: actual killed-process automation3060 b1/1/types0/' + entry.focused_type_sources + ',four persistence/lifecycle attachments. Exact owned child SIGKILL/physical close/ESRCH then separate native process preserves original Cron unknown/history and AO unknown/no-replay/effect bytes;stale AO lock explicitly retained,not cleanup claim. a1/1/two type diagnostics preserved. One W5 name319 to320,W6 groups54/historical41 reds31 findings unchanged. Separate W4 stable queue. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-3070.json'), JSON.stringify({ exit_code: 0, tests: 1, types: 0, sources: entry.focused_type_sources, captured_files: candidate.files.length,
  current_drift: drift, attachments: count, selected_w5_green_names: 320, bounded_w6_groups: 54, preserved_type_diagnostics: 2, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 320 }));
