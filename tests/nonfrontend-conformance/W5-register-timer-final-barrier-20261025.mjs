import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1051); assert.equal(rows('coordination-requests.jsonl').length, 511);
const timerRoot = join(artifacts, 'r3300-ao-manager-timer-four-phase-20261025-a');
const timerRun = json(join(timerRoot, 'receipt.json')), types = json(join(timerRoot, 'focused-types-3810.json'));
assert.deepEqual(timerRun.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(timerRun.exit_code, 0); assert.deepEqual(timerRun.drift, []); assert.equal(types.diagnostics, 0);
const timerFiles = json(timerRun.candidate).files;
for (const file of timerFiles) assert.ok(readFileSync(join(timerRoot, file)).equals(readFileSync(join(workspace, file))), file);
const diagnostic = read(timerRun.artifact).split('\n').find(line => line.startsWith('# {"requests":'));
assert.ok(diagnostic); const measured = JSON.parse(diagnostic.slice(2));
assert.equal(measured.actualTimer, true); assert.equal(measured.manualTickCalls, 0);
assert.equal(measured.publicStopWaited, true); assert.equal(measured.prepares, 1); assert.equal(measured.reports, 1);
assert.equal(measured.originalSourceBytesAndNsMtimePreserved, true); assert.equal(measured.modelCalls, 0);
const timerReport = 'reviews/ao-manager-timer-four-phase-20261025.md';
const timer = { status: 'AUTHOR_EXECUTED_PUBLIC_MANAGER_REAL_TIMER_FRESH_FOUR_PHASE_DRAIN', run: timerRun,
  focused_types: types, captured_inputs: timerFiles.length, measured,
  covered: 'Public AlwaysOnManager.start uses the original real timer with parsed zh-CN/tickInterval0.001min/budget1/cooldown0,including native minimum1000ms. Default runtime/workspace registry and native storage run original discovery/workspace/execute/report. Actual plan tool creates timer-plan,actual workspace tool copies owned source once via macOS clonefile,execution writes only inside snapshot,and actual report tool writes report. Holding original report stream leaves three sessions closed,lock held,history absent,started1/outcome absent. Public stop shared Promise remains pending,retains report override,rejects start while draining and rerun returns not_ready. Releasing original report lets stop await native terminal commit:four closes ordered,overrides absent,lock gone,one executed parent history,completed plan linked timer-cycle,and original source bytes/ns mtime unchanged.',
  reuse: 'Old0503 four-phase evidence manually called Scheduler.runTickOnce;prior public reruns established en/zh-CN reused/fresh workspace language. This single new scene composes public start,real timer,fresh discovery/plan/workspace and stop drain without rerunning those scenes.',
  limits: 'Controlled Gateway terminal facade and empty selected session catalog;no model/AgentLoop,physical Session release,full public Gateway chain,cross-process AO ownership,crash or full configuration/platform acceptance. Original selected native macOS snapshot path only. Author evidence pending W4 exact review.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
const finalReport = 'reviews/w6-sdk-native-final-barrier-independent-20261025.md';
const reviewDirs = ['private-selected-closure-independent-20261025/sdk-native-final-barrier',
  'private-selected-closure-independent-20261025/sdk-native-final-barrier-fixture2', 'sdk-final-barrier-fixture3'];
const reviews = reviewDirs.map((folder, index) => {
  const receipt = join(artifacts, folder, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.equal(run.exit_code, index === 2 ? 0 : 1);
  assert.equal(run.counts.pass, [0, 1, 2][index]); assert.equal(run.counts.fail, index === 2 ? 0 : 1);
  assert.deepEqual(run.current_drift, ['packages/sdk/src/session-store.ts', 'src/composition/HttpModuleClient.ts', 'src/extension/plugins/runtime/PluginRuntime.ts']);
  for (const item of run.preserved) { assert.equal(statSync(item.file).size, item.size); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); }
  return { ...run, receipt, review_report: finalReport,
    evidence_classification: index === 0 ? 'REVIEW_FIXTURE_MISSING_GENERATED_PROTOCOL' : index === 1 ? 'REVIEW_FIXTURE_PATH_LENGTH_FAILURE_PARTIAL_GREEN' : run.evidence_classification };
});
const [missing, longPath, final] = reviews;
assert.ok(read(missing.artifact).includes('ERR_MODULE_NOT_FOUND'));
assert.ok(read(longPath.artifact).includes('ENAMETOOLONG'));
assert.equal(final.source_files, 899); assert.equal(missing.source_files, 889);
const observations = ['confirmed', 'refused'].map(name => {
  const file = join(final.cwd, '..', 'runtime', name + '.json'), x = json(file);
  assert.equal(x.before.settled, false); assert.equal(x.before.results, 0);
  assert.equal(x.before.writes, 1); assert.equal(x.before.requests, 2); assert.equal(x.before.finalAppends, 1);
  assert.notEqual(x.before.toolReceipt, x.before.finalReceipt);
  assert.equal(x.effects.writes, 1); assert.equal(x.requests, 2);
  assert.equal(x.result.status, name === 'confirmed' ? 'completed' : 'result_unknown');
  return { file, outcome: name, before: x.before, result: x.result, consumed: x.consumed, effects: x.effects, requests: x.requests };
});
const finalEvidence = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_SDK_NATIVE_FINAL_CONFIRMATION', executions: reviews, observations,
  covered: 'Original frozen SDK tests independently2/2 through native loopback WebSocket/Gateway/default stdio sidecar. After native JSONL saved a successful turn_result with original terminal receipt,the application-selected append confirmation is held. SDK consumer remains pending with zero results;one real tool write,two model requests,one final append. Confirmation release returns exactly one completed result. Refusal after successful bytes returns result_unknown without replay. Original tool and final receipts are distinct.',
  fixture_history: 'First attempt never reaches assertions because author manifest omits10 generated protocol files. Second copies those exact existing author files,without generation/build/install;confirmed case fails before barrier due to ENAMETOOLONG caused by longer W5 fixture root,refused case passes. Final uses shorter W5 artifact root with identical source/test/10 generated files and both pass. Both initial logs/receipts retained and excluded from product-red count. Raw generic runner classifications in initial receipts are overridden by this reviewed ledger disposition.',
  limits: '899 frozen inputs,author source/log/receipt/generated bytes and mtimes preserved. Three current dependency deltas listed per receipt:session-store,HttpModuleClient,PluginRuntime;no current entire-closure acceptance. Controlled application persistence/local model/Node filesystem,not installed SDK,external effects,crash/fsync,multiwriter or all lifecycle schedules. Original injected Error identity does not cross transport;status/uncertainty only. No W6 write or production delta. Original author evidence and reds retained.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, data) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + data.map(JSON.stringify).join('\n')); };
for (const [report, evidence, title] of [[timerReport, timer, 'AO Public Manager Timer Four Phases'], [finalReport, finalEvidence, 'SDK Native Final Barrier Independent Review']]) {
  add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
  add(join(base, report), '# ' + title + '\n\n' + [evidence.status, evidence.covered, evidence.reuse ?? evidence.fixture_history, evidence.limits,
    '1055 run rows/513 coordination rows/73 raw defects/531 subrequirements. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0. No cross-chat send or production edit.'].join('\n\n') + '\n');
}
append('runs.jsonl', [{ ...timerRun, receipt: join(timerRoot, 'receipt.json'), focused_types: types, review_report: timerReport }, ...reviews]);
append('coordination-requests.jsonl', [
  { request_id: 'W5-AO-MANAGER-TIMER-FOUR-PHASE-20261025', status: timer.status, report: timerReport, candidate: timerRun.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-W6-SDK-NATIVE-FINAL-BARRIER-INDEPENDENT-20261025', status: finalEvidence.status, report: finalReport, final_receipt: final.receipt, fixture_attempts_retained: 2, whole_clause_pass: false, cross_chat_message_sent: false },
]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CONF/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_manager_timer_four_phase_20261025 = { report: timerReport, candidate: timerRun.candidate, status: timer.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 5);
for (const stem of ['config-field-evidence-successor', 'ao-fresh-workspace-language']) {
  const file = join(base, 'reviews', stem + '-20261025.json'), evidence = json(file);
  evidence.public_timer_followup = { report: timerReport, candidate: timerRun.candidate, status: timer.status,
    supersedes: 'Fresh public scheduled discovery/create-plan/workspace/execute/report and stop-drain residual now has one author-executed native zh-CN real timer scene;model/provider/physical Session and other ownership requirements remain.', whole_clause_pass: false };
  replace(file, read(file).trimEnd(), JSON.stringify(evidence, null, 2));
  const md = file.replace('.json', '.md'), first = read(md).split('\n')[0];
  replace(md, first, first + '\n\n2026-10-25 successor:ao-manager-timer-four-phase-20261025.md executes public Manager.start real timer,fresh four phases and original report/native commit stop drain1/1 strict0/1370. Historical residual below retained with this bounded successor.');
}
append('changes.jsonl', [{ id: 'W5-TIMER-FINAL-BARRIER-20261025', production: [], reports: [timerReport, finalReport], new_run_rows: 4, fixture_failures: 2, runs: 1055, coordination: 513, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO public Manager real timer fresh four phases/stop drain1/1 strict0/1370. W6 SDK native final confirmation independently2/2,899 frozen inputs;missing generated files/path-length fixture attempts retained,three current dependency deltas excluded.1055 run rows/513 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1055, coordination: 513, links: linked, timerInputs: timerFiles.length, independentInputs: final.source_files }));
