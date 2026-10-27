import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-stop-overlap-a';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 1); assert.equal(run.failing.length, 1); assert.equal(run.passing.length, 0); assert.deepEqual(run.drift, []);
const log = read(run.artifact); assert.ok(log.includes('"stopReturnedWhileReplacementHeld":true,"cronPublishedAfterStop":true,"replacementPublished":true'));
assert.ok(log.includes('Every exact original/candidate native manager explicitly stopped in finally; no timer remains owned by fixture.'));
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts'];
for (const file of [...source, ...candidate.tests]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const preserved = [run.artifact, join(root, candidate.tests[0]), join(root, source[0])].map((original, index) => ({ original,
  copy: join(root, 'preserved-2840-' + index + '.txt'), original_mtime: statSync(original).mtime.toISOString() }));
const entry = { id: 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP', status: 'OPEN_CONFIRMED', owner: 'W6: src/cli/ProjectAutomationBundle.ts; W5 counterexample and original combination',
  report: 'reviews/automation-stop-overlap-2830.md', source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  captured_files: candidate.files.length, focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/LIFE/BEHAVIOR', 'cron/CONF/BEHAVIOR'],
  trigger: 'Start native bundle/default Cron manager/store, create future task, reload changed Cron while second native migrateLegacy call is held. Call original bundle.stop and observe settlement before releasing original startup.',
  actual: { stopReturnedWhileReplacementHeld: true, cronPublishedAfterStop: true, replacementPublished: true, reloadResult: { cron: true, alwaysOn: false } },
  expected: 'Completed stop must fence the admitted reload: either join and drain its candidate or cancel its publication, with no live Cron facade/timer published after successful stop.',
  cause: 'reload captures previous generation and awaits candidate.start without registering a lifecycle generation fence. stopOwnedGeneration drains this.generation (still previous), marks started false/unpublishes and resolves. Original reload resumes unconditionally assigns candidate and publishes after stop.',
  cleanup: 'Factory override only captures exact original native manager objects and delegates unmodified createCronManager. Finally releases held migration, joins reload, awaits bundle stop and explicitly stops every captured native manager. Native task business record unchanged, no submitTurn/abortTurn.',
  request: 'Coordinator dispatch W6 sole-owner lifecycle repair for reload/stop overlap; retain this original first-red/test/candidate, exact native manager cleanup, stable candidate for W5 independent original re-review. Scope must fence all admitted candidate start/publication and stop completion; do not substitute a second registry or infer arbitrary concurrent start/reload contract.',
  remaining: 'Selected native Cron startup hold and local Gateway facade; no actual provider, native process, active task, concurrent reload/reload/start or all lifecycle acceptance. W5 does not edit W6 production.',
  preserved, whole_clause_pass: false, independent_acceptance: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
for (const row of preserved) add(row.copy, read(row.original));
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Automation Stop Reload Overlap 2830\n\nOPEN_CONFIRMED, original a0/1 exit1; focused types0/' + program.getSourceFiles().length + '.\n\n' + entry.trigger + '\n\nObserved stopReturnedWhileReplacementHeld=true, cronPublishedAfterStop=true, replacementPublished=true; original reload returns cron:true after successful stop.\n\n' + entry.cause + '\n\n' + entry.cleanup + '\n\n' + entry.request + '\n\n' + entry.remaining + '\n\nSeparate new cross-owner finding;313 selected W5/41 historical first-red assertions31 W5 findings/52 bounded W6 groups unchanged. Original log/test/source preserved with original mtimes recorded. No production edit/provider send/cross-chat message; goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_stop_overlap_2830); row.automation_stop_overlap_2830 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 2);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, owner: entry.owner, report: entry.report, request: entry.request,
  source: source[0], run_id: run.run_id, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 313, historical_first_red_assertions: 41,
  w5_findings: 31, bounded_w6_groups: 52, separate_new_cross_owner_open: 1, whole_clause_pass: false });
const update = 'Checkpoint2840: original native automation stop/reload overlap2830 a0/1/types0/' + program.getSourceFiles().length + ' confirms new separate W6-owned lifecycle finding: stop resolves while candidate migration held, original reload then publishes live Cron after stop. Every exact native manager finally stopped/no timer retained, original task unchanged/no dispatch. First-red log/test/source preserved; coordinator request recorded/no cross-chat send or production edit.313 greens/historical41 reds31 findings/52 W6 groups unchanged; task2720 W4/W2 review dispatched. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2840.json'), JSON.stringify({ exit_code: 0, behavioral_exit: 1, tests: 1, pass: 0, fail: 1, focused_type_diagnostics: 0,
  focused_type_sources: program.getSourceFiles().length, cleanup_confirmed: true, preserved_originals: preserved, clause_attachments: count,
  selected_w5_green_names: 313, bounded_w6_groups: 52, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
for (const row of preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); }
console.log(JSON.stringify({ behavioral_exit: 1, types: 0, cleanup: true, attachments: count, separate_cross_owner_open: 1 }));
