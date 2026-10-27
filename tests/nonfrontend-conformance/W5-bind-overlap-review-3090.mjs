import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r3080-overlap-a'), read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
assert.deepEqual(run.executions.map(row => [row.name, row.exit_code, row.passing.length, row.failing.length]),
  [['original675', 1, 0, 1], ['contract-old', 1, 0, 1], ['contract675', 0, 1, 0], ['native675', 0, 3, 0]]);
const oldLog = read(run.executions[1].artifact), originalLog = read(run.executions[0].artifact);
assert.ok(oldLog.includes('Bundle stop must wait its admitted replacement startup'));
assert.ok(oldLog.includes('"stopReturnedWhileReplacementHeld":true,"cronPublishedAfterStop":true,"replacementPublished":true'));
assert.ok(originalLog.includes('Cron manager is draining.'));
assert.ok(originalLog.includes('"stopReturnedWhileReplacementHeld":false,"cronPublishedAfterStop":false,"replacementPublished":false'));
const original = 'tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts', derivative = 'tests/nonfrontend-conformance/W5-automation-stop-contract-3080.spec.ts';
assert.ok(readFileSync(join(cwd, original)).equals(readFileSync(join(run.old, original))));
const relations = ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/storage/CronTaskStore.ts'];
for (const file of relations) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, 'contract675', file))), file);
const currentDrift = relations.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(root, 'contract675', file))));
const managerOld = readFileSync(join(run.old, relations[1])); assert.ok(managerOld.equals(readFileSync(join(run.source, relations[1]))), 'Draining contract predates repair');
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile), options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram([join(cwd, derivative)], { ...options, noEmit: true, skipLibCheck: true }), diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const originals = [join(run.old, 'test.log'), ...['automation-2830-673.log', 'automation-overlap674.log'].map(name => join(artifacts, 'W6/remediation', name))];
const preserved = originals.map(file => ({ file, bytes: statSync(file).size, mtime: statSync(file).mtime.toISOString() }));
const entry = { id: 'W5-3090-W6-AUTOMATION-OVERLAP', disposition: 'ACCEPTED_BOUNDED_REPAIR', source_request: 'W6-W5-2830-AUTOMATION-STOP-OVERLAP-675',
  report: 'reviews/w6-automation-overlap-3090.md', run_id: run.run_id, artifact: run.artifact, frozen: run.source, original_run: 'W5-0503-automation-stop-overlap-a',
  tests: { unchanged_original_on675: '0/1 preserved draining refusal', derivative_on_old: '0/1 target stop assertion red', derivative_on675: '1/1', native675: '3/3' },
  original, derivative, exact_relations: relations, current_drift: currentDrift, focused_types: 0, type_sources: program.getSourceFiles().length, preserved,
  covered: 'Independent original native overlap rerun on repair675 retains all three target fields false, but original poststop manager.listTasks(projectKey) rejects draining. Original fixture/first-red remain unchanged. Existing original CronManager ensureRuntime asserts accepting before project read;exact manager source is unchanged across original2830 and675. W5 derivative differs only by native CronTaskStore poststop durable read and every exact manager draining refusal;both original target assertions remain text-identical. Same derivative with only bundle swapped to original2830 source fails original stop-wait assertion and records all three fields true;675 derivative passes and original task JSON/taskId retained. Three W6 native tests independently pass successful replacement,failed candidate restoration,initial start/stop/restart,admission refusal and final no-late-publication. All exact managers drain in finally.',
  remaining: 'Bounded frozen675 original overlap defect repaired;literal original fixture remains0/1 due incompatible poststop accepting assumption and is never marked green. Current bundle has W6 falsy-cleanup682 update;current dependency closure not accepted and separate latest-candidate review required. No provider/full AgentLoop,active task,OS process,arbitrary concurrent lifecycle or whole clause acceptance. Thirteen prior bundle controls and earlier cached-stop evidence reused by report only,not independently rerun here. W6 owns production;W5 edited only derivative/reviewer/report. W4 receipts2750/2890 never used to erase2830.',
  counting: 'One independently bounded W6 repair group54 to55. W5 selected author names320 unchanged;derivative is independent review control,not new author coverage count. Historical41 first reds31 findings unchanged;separate2830 original red retained.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Independent Original Automation Overlap3090\n\nACCEPTED_BOUNDED_REPAIR; original fixture remains red.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.counting + '\n\nFocused workspace types0/' + entry.type_sources + '. Four serial scenarios exit1/1/0/0 as expected;frozen captured files' + run.files.length + '/drift0. No production edit/provider send/shared build/cross-chat message. Goal active.\n');
const ledger = join(base, 'runs.jsonl'), before = read(ledger).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(ledger, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP', status: 'INDEPENDENTLY_ACCEPTED_BOUNDED_REPAIR',
  source_request: entry.source_request, candidate: run.source, report: entry.report, original_run: entry.original_run,
  original_fixture_status: 'UNCHANGED_RED_0_OF_1_POSTSTOP_DRAINING_REFUSAL', original_target_relation: 'derivative old0/1 ->6751/1;target assertions unchanged',
  independent_native_supplement: '3/3', current_drift: currentDrift, latest682_review: 'PENDING_SEPARATE_REVIEW', whole_clause_pass: false, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, bounded_w6_groups: 55, selected_w5_green_names: 320, new_groups: 1, whole_clause_pass: false });
const update = 'Checkpoint3090: W6 repair675 independently bounded accepted for2830. Unchanged original on675 stays0/1 draining read;W5 exact derivative old bundle0/1 with target true,true,true ->6751/1 false,false,false plus native3/3. Original test/red retained;poststop read uses original durable store and all exact managers refuse draining. Types0/' + entry.type_sources + ';W6 groups54 to55,W5 names320 unchanged. Local queue resolves target overlap only,no whole-clause acceptance. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-3090.json'), JSON.stringify({ exit_code: 0, executions: entry.tests, focused_types: 0, type_sources: entry.type_sources,
  bounded_w6_groups: 55, selected_w5_green_names: 320, original_fixture_preserved: true, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ executions: entry.tests, types: 0, groups: 55, names: 320 }));
