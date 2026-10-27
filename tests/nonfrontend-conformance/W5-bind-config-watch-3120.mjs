import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-config-watch-b';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/cli/pilotdeck.ts', 'src/cli/ProjectAutomationBundle.ts', 'src/pilot/config/PilotConfigStore.ts', 'src/pilot/config/loadPilotConfig.ts',
  'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts'];
for (const file of [candidate.tests[0], ...source]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile), options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-3110-AUTOMATION-CONFIG-WATCH', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-config-watch-3110.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, test: candidate.tests[0], source, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/CONF/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/UNI-04/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
  covered: 'Native PilotConfigStore module/fs.watch observes actual owned YAML file. Fatal Cron array retains exact initial snapshot/version,diagnostic and original native manager/publication. Next valid timezone/concurrency update publishes version+1 and reaches exact six original CLI AST statements for reloadChain/subscription/drain/handleSubsystemReload without editing them. Native bundle/default Cron manager replacement holds original provider migration;old manager refuses draining,changed control unpublished. Original stopReloads seals/unsubscribes and stays pending until held admitted migration releases. Replacement preserves original task JSON/taskId and new task consumes Asia/Shanghai timezone. Bundle stop unpublishes;further actual watcher config change advances snapshot but creates no manager after unsubscribe. Watcher/every exact native manager closed in finally.',
  reused: '2370/2400 parser/loader/manual reload and2690 direct native bundle replacement already bounded;3110 adds native watcher -> original CLI subscriber -> native Cron chain only. AO remains disabled fixture;no AO watcher enablement proof.',
  remaining: 'Six original CLI AST statements execute in VM with controlled console/logging/withMainCleanup;not full CLI OS startup/shutdown or native signals. Configuration revision helper reuses2540 controlled constant;no digest computation/identity acceptance. No full Gateway/provider/AgentLoop,active task,live external channel,all config fields/platform watcher guarantee. AO enabled/disable watcher chain remains distinct next local audit. W4 separate stable review pending;no whole-clause/current closure acceptance.',
  preserved_attempt: 'a0/1 after watcher/replacement/drain reached;fixture expr versus protocol expression caused TypeError/one TS2353;original captured source/log/type receipt retained. b changes one field only.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Config Watch To Automation3110\n\nAUTHOR_EXECUTED_BOUNDED b1/1,workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.reused + '\n\n' + entry.remaining + '\n\n' + entry.preserved_attempt + '\n\nCaptured' + candidate.files.length + '/current drift' + JSON.stringify(drift) + '. One selected name320 to321;57 W6 groups/historical41 first reds31 findings unchanged. No production/provider/shared build/cross-chat send. Goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_config_watch_3110); row.automation_config_watch_3110 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report: entry.report, run_id: run.run_id,
  candidate: run.candidate, artifact: run.artifact, independent_review: 'W4 pending;native watcher/original CLI AST/native Cron chain separate from prior receipts', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 321, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 57, whole_clause_pass: false });
const update = 'Checkpoint3120:3110 native config watcher/original six CLI AST subscriber statements/native automation Cron b1/1/types0/' + entry.focused_type_sources + ',four attachments. Fatal snapshot retention,held migration/control unpublication/drain wait,original task preservation/new timezone and post-unsubscribe no reassembly. a protocol fixture/type fail retained. One W5 name320 to321,W6 groups57/historical41 reds31 findings unchanged. AO enabled watcher/full CLI process remains unproven. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-3120.json'), JSON.stringify({ exit_code: 0, tests: 1, types: 0, sources: entry.focused_type_sources, captured_files: candidate.files.length,
  current_drift: drift, attachments: count, selected_w5_green_names: 321, bounded_w6_groups: 57, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 321 }));
