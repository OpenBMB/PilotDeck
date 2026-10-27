import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const disk = statfsSync(artifacts), availableBytes = disk.bavail * disk.bsize;
assert.ok(availableBytes >= 10 * 1024 ** 3, 'Do not start an artifact task below10GiB available');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const frozen = json(join(artifacts, 'W5/r1710-frozen685-a/receipt.json'));
const overlap = json(join(artifacts, 'W5/r3080-overlap-c685/receipt.json'));
const watchRoot = join(artifacts, 'W5/r0503-automation-ao-watch-a'), watch = json(join(watchRoot, 'receipt.json')), candidate = json(watch.candidate);
assert.equal(frozen.source, join(artifacts, 'W6/remediation/repair685'));
for (const [run, count] of [[frozen, 16], [overlap, 1]]) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, count]]);
}
assert.ok(read(overlap.executions[0].artifact).includes('"stopReturnedWhileReplacementHeld":false,"cronPublishedAfterStop":false,"replacementPublished":false'));
for (const item of frozen.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
for (const file of ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/storage/CronTaskStore.ts'])
  assert.ok(readFileSync(join(frozen.cwd, file)).equals(readFileSync(join(overlap.cwd, 'contract685', file))), file);
for (const file of ['tests/nonfrontend-conformance/W6-remediation-automation-falsy.spec.ts', 'tests/cli/project-automation-bundle.spec.ts'])
  assert.ok(readFileSync(join(artifacts, 'W6/remediation/repair682', file)).equals(readFileSync(join(frozen.source, file))), file);
assert.equal(watch.exit_code, 0); assert.equal(watch.passing.length, 1); assert.deepEqual(watch.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(watchRoot, file))));
const source = ['src/cli/pilotdeck.ts', 'src/cli/ProjectAutomationBundle.ts', 'src/pilot/config/PilotConfigStore.ts',
  'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/createApplyHandler.ts'];
for (const file of [candidate.tests[0], ...source]) assert.ok(!drift.includes(file), file);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const entry = { id: 'W5-3180-AO-CONFIG-WATCH', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/ao-config-watch-3180.md',
  run_id: watch.run_id, artifact: watch.artifact, candidate: watch.candidate, test: candidate.tests[0], source,
  captured_files: candidate.files.length, current_drift: drift, assertions: watch.passing.map(line => line.replace(/^ok \d+ - /, '')),
  focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['always-on/CONF/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  covered: 'Actual owned config file/native fs.watch and exact six original CLI AST statements feed native ProjectAutomationBundle. Fatal AO projects section retains original snapshot/version/control with no AO manager/storage creation. Valid enable advances version,holds first native scheduler state read,keeps same Cron owner and fallback not_configured until startup finishes,then publishes exact original AO manager. Enabled missing-plan refuses plan_not_found without dispatch. Disable stops exact original manager,publishes fallback not_configured rerun/abort preserving session identity;retired manager returns not_ready. Original stopReloads waits admitted disable while a controlled post-native-stop return gate is held. Original Cron task and AO plan/state/cycle bytes retained. Post-unsubscribe native watcher advances snapshot but creates no manager or publication. Watcher and exact manager/bundle drains finally.',
  reused: '2370 fatal parser/manual store,2690 direct native replacement,2750 active execute/report drain,2430 standalone refusal and3110 Cron watcher reused without rerun.3180 closes only combined enabled-AO watcher consumer boundary.',
  remaining: 'Six CLI statements run in VM,not full OS CLI. Controlled2540 config revision helper,no digest calculation. State read delegates native after gate;manager stop delegates native then holds its return. No active business/model/provider send,physical cancellation,all config fields/platform watcher guarantee or standalone actual apply lifecycle3150. W4 independent review pending;current full dependency closure and whole clauses unaccepted.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const review = { id: 'W5-3170-W6-PUBLICATION-685', disposition: 'ACCEPTED_BOUNDED_REPAIR',
  report: 'reviews/w6-publication-3170.md', source_request: 'W6-AUTOMATION-PUBLICATION-RESTORATION-685',
  run_id: frozen.run_id, artifact: frozen.artifact, candidate: frozen.candidate, source: frozen.source,
  count: 16, derivative_run: overlap.run_id, derivative_count: 1, captured_files: frozen.comparisons.length,
  preserved: frozen.preserved, current_drift: frozen.comparisons.filter(row => !existsSync(join(cwd, row.file))
    || !readFileSync(join(cwd, row.file)).equals(readFileSync(join(frozen.cwd, row.file)))).map(row => row.file),
  covered: 'Twelve publication/restoration controls plus four native replacement/start controls independently pass on exact frozen685. Original publication Error/undefined/false failure drains exact started provider;held cleanup delays result;ordered publication/provider/unpublish errors and cause retained. Failed restored start or publish drains exact restored provider before reload settles;all candidate/cleanup/restore/unpublish failures ordered. Final stop preserves provider plus unpublish error and cached rejection. Concurrent stop joins held restoration cleanup and seals admission. Native Cron future task preserved across success,candidate failure and restoration failure with exact old managers draining. Explicit restart control uses reusable injected provider only. W5 unchanged3080 derivative passes with all original three late-publication target fields false.',
  remaining: 'Original683 log preserved;exact original test relation already reviewed3140,not raw-prefix claim. Literal original2830 unchanged red0/1 poststop manager read;3090 old-source0/1 versus6751/1 relation retained.68216 falsy/13 bundle and67917 controls not rerun or inherited. Controlled publication providers/native future tasks,not active business/full Gateway/model cancellation. Native restart,reentry-tail and failed-startup ownership685 followups retain separate W6 ownership. Current bundle has later drift;this acceptance covers frozen685 only.',
  bounded_w6_groups: 58, selected_w5_green_names: 322, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file), file); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, review.report.replace(/\.md$/, '.jsonl')), JSON.stringify(review));
add(join(base, review.report), '# W5 Independent Exact Frozen685 Review3170\n\nACCEPTED_BOUNDED_REPAIR16/16 plus separate3080 derivative1/1.\n\n' + review.covered + '\n\n' + review.remaining
  + '\n\nCaptured' + review.captured_files + ' import-closure files,current drift' + JSON.stringify(review.current_drift) + '. Original red bytes/mtime retained. Source closure only,no dist build;tsx cache disabled. Available bytes before frozen task' + json(frozen.candidate).available_bytes_before + ',before derivative' + overlap.available_bytes_before + '. Single serial runners. W6 groups57 to58;W5 names not recounted for this review. No production edit/provider send/cross-chat message.\n');
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native AO Watcher Consumer3180\n\nAUTHOR_EXECUTED_BOUNDED1/1,workspace strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.reused + '\n\n' + entry.remaining
  + '\n\nCaptured' + entry.captured_files + '/current drift' + JSON.stringify(drift) + '. Available bytes before task' + candidate.available_bytes_before + '. No dist build;tsx cache disabled. One new W5 name321 to322;58 bounded W6 groups/historical41 reds31 findings/provider10 retained. Goal ACTIVE.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_config_watch_3180); row.ao_config_watch_3180 = { report: entry.report, evidence: entry.report.replace(/\.md$/, '.jsonl'),
    run_id: entry.run_id, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 4);
const ledger = join(base, 'runs.jsonl'), before = read(ledger).trimEnd().split('\n').find(line => JSON.parse(line).run_id === frozen.run_id);
frozen.independent_disposition = review.disposition; frozen.review_report = review.report; replace(ledger, before, JSON.stringify(frozen));
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-3190-DISK-RELEASE1840-CONSUMED', status: 'NAMED_MINIMUM_TASKS_RESUMED',
  received: '2026-10-23 18:40 Asia/Shanghai', authorized: ['repair685 minimum16 plus3080 derivative', '3140 AO watcher minimum'],
  min_available_gib: 10, no_global_snapshot_or_historical_dist_rebuild: true, no_evidence_deletion: true, report: review.report, cross_chat_message_sent: false });
append(join(base, 'coordination-requests.jsonl'), { request_id: review.id, status: review.disposition, source_request: review.source_request,
  report: review.report, run_id: frozen.run_id, derivative_run: overlap.run_id, bounded_w6_groups: 58, current_whole_dependency_closure_accepted: false, cross_chat_message_sent: false });
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report: entry.report,
  run_id: watch.run_id, candidate: watch.candidate, artifact: watch.artifact, independent_review: 'W4 pending;enabled-AO watcher separate from3110', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: review.id, production: [], report: review.report, new_groups: 1, bounded_w6_groups: 58, whole_clause_pass: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 322, bounded_w6_groups: 58, whole_clause_pass: false });
const update = 'Checkpoint3190:18:40 disk release consumed for named tasks only,every task guarded >=10GiB. Exact frozen68516/16 plus3080 derivative1/1 independently bounded accepted;current later bundle drift excluded,682/679 not rerun.3180 native AO watcher/original six CLI AST/default manager enable-disable1/1/types0/' + entry.focused_type_sources
  + ',four clause links;fatal snapshot retention,held startup fallback,exact manager publication,retired not_ready/fallback not_configured,Cron/AO durable identity and unsubscribe drain verified. Controlled post-native-stop return gate/config revision/VM bounds retained. W5 names321 to322,W6 groups57 to58,historical41 reds31 findings/provider10 unchanged. W4 pending3000/3110/new3180;3160 signed four captures retained. Standalone3150 execution outside named resumption. Goal ACTIVE,no production/send/deletion.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(watchRoot, 'validation-3190.json'), JSON.stringify({ exit_code: 0, frozen685: 16, derivative685: 1, ao_watch: 1,
  type_diagnostics: 0, type_sources: entry.focused_type_sources, captured_files: candidate.files.length, clause_links: count,
  available_bytes_before: availableBytes, selected_w5_green_names: 322, bounded_w6_groups: 58, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 }));
console.log(JSON.stringify({ frozen685: 16, derivative: 1, ao_watch: 1, types: diagnostics.length, sources: program.getSourceFiles().length,
  files: candidate.files.length, clause_links: count, names: 322, groups: 58 }));
