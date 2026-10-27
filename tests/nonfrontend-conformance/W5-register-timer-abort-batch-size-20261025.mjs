import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1060); assert.equal(rows('coordination-requests.jsonl').length, 516);
const timerRoot = join(artifacts, 'r3300-ao-manager-timer-abort-20261025-a');
const timerRun = json(join(timerRoot, 'receipt.json')), types = json(join(timerRoot, 'focused-types-3810.json'));
assert.equal(timerRun.exit_code, 0); assert.deepEqual(timerRun.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(timerRun.drift, []); assert.equal(types.diagnostics, 0);
const timerFiles = json(timerRun.candidate).files;
const timerCurrentDrift = timerFiles.filter(file => !readFileSync(join(timerRoot, file)).equals(readFileSync(join(workspace, file))));
const measured = JSON.parse(read(timerRun.artifact).split('\n').find(line => line.startsWith('# {"actualTimer":')).slice(2));
assert.equal(measured.actualTimer, true); assert.equal(measured.stopJoinedOriginalAbort, true); assert.equal(measured.modelCalls, 0);
const timerReport = 'reviews/ao-manager-timer-abort-20261025.md';
const timer = { status: 'AUTHOR_EXECUTED_PUBLIC_REAL_TIMER_DISCOVERY_ABORT_DRAIN', run: timerRun, focused_types: types, captured_inputs: timerFiles.length, current_drift_at_registration: timerCurrentDrift, measured,
  covered: 'Public AlwaysOnManager.start original real minimum1000ms timer enters discovery with native storage. Foreign-session abort refuses without Gateway call. Admitted public Manager.abortRun snapshots original project/session/reason before caller mutation,forwards original parent.discovery run. Public stop shares Promise,seals later abort/start and remains pending after original discovery stream/close settle while original abort is held. Releasing abort yields original parent identity and lets stop drain original tick/native commit/events. Cold native state/history has failed/aborted outcome for same parent,count1,one original session close,override absent,lock removed,no plan/cycle or later phase.',
  reuse: 'Earlier4670 public Gateway/Manager abort used manual rerun execution;2950 uses apply;1150 standalone Runtime tests abort drain. This case fills public start/real timer/discovery ownership and pending-abort composition only. No rerun of older cases.',
  limits: 'Controlled Gateway terminal/abort facade yields explicit aborted error and terminal event;no model/AgentLoop/default Gateway cancel behavior,physical Session release,external provider,cross-process AO owner or all schedule/platform proof. Abort acknowledgement itself does not prove physical cancellation. Exact candidate pending W4;whole clause false.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
const batchReport = 'reviews/w6-sdk-store-batch-size-independent-20261025.md';
const batchRuns = ['red', 'fixed', 'controls'].map((name, index) => {
  const receipt = join(artifacts, 'private-selected-closure-independent-20261025/sdk-store-batch-size-' + name, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, index ? 0 : 1); assert.equal(run.counts.pass, [0, 6, 7][index]); assert.equal(run.counts.fail, index ? 0 : 6);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, index ? [] : ['packages/sdk/src/session-store.ts']);
  for (const item of run.preserved) { assert.equal(statSync(item.file).size, item.size); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); }
  return { ...run, receipt, review_report: batchReport };
});
const [red, fixed, controls] = batchRuns, files = json(red.candidate).files;
assert.deepEqual(files, json(fixed.candidate).files);
const delta = files.filter(file => !readFileSync(join(red.cwd, file)).equals(readFileSync(join(fixed.cwd, file))));
assert.deepEqual(delta, ['packages/sdk/src/session-store.ts']);
const guard = '  if (options.batchSize !== undefined && !Number.isFinite(options.batchSize)) {\n    throw new SessionStoreError("SESSION_STORE_INVALID", "SessionStore batchSize must be a finite number.");\n  }\n';
const prior = read(join(red.cwd, delta[0])), repaired = read(join(fixed.cwd, delta[0]));
assert.equal(repaired.replace(guard, ''), prior);
assert.equal(read(join(controls.cwd, delta[0])), repaired);
const diagnostics = batchRuns.map(run => read(run.artifact).split('\n').filter(line => line.startsWith('# W6_SDK_BATCH_SIZE ')).map(line => JSON.parse(line.slice('# W6_SDK_BATCH_SIZE '.length))));
assert.equal(diagnostics[0].length, 6); assert.equal(diagnostics[1].length, 6);
for (const item of diagnostics[1]) { assert.equal(item.code, 'SESSION_STORE_INVALID'); assert.equal(item.appends, 0); assert.deepEqual(item.uuids, ['original']); }
const batch = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_THREE_LINE_NONFINITE_BATCH_SIZE_REPAIR', executions: batchRuns, delta, added_guard: guard, diagnostics,
  finding: 'No blocking issue found in exact three-line typed-numeric repair scope. Guard executes synchronously before size normalization,key snapshot,structuredClone or store append and uses existing SESSION_STORE_INVALID. Finite default/floor/minimum behavior unchanged.',
  covered: 'Identical original memory/native-file fixtures independently0/6->6/6 for NaN,+Infinity,-Infinity. Predecessor fulfilled rather than rejected;NaN appended empty batch and skipped incoming data. Fixed rejects before append0 and preserves exact original loaded entries. Seven bounded controls pass:prior complete admission memory/file2,batch size/subpath/UUID/order1,exact append refusal/no later batch1,empty normal import1,new finite default500/fraction flooring/zero-negative clamp1 and invalid empty import1. Fixed/control frozen closures current-equal.',
  limits: 'Typed numeric option/local mirror only. Runtime non-number/hostile getter/proxy behavior untested. Multiple batches remain non-atomic;complete structuredClone allocation remains. No native Gateway history authority,physical durability,multiwriter/crash/fsync,installed package or whole persistence acceptance. Author strict0/311 not independently rerun. Old27 controls not repeated. Earlier installed SDK and batch-admission candidates contain predecessor session-store.ts and remain historical,not current package evidence. Author originals/reds/source/log/receipt bytes and mtimes preserved;no production/W6/cross-chat writes.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, data) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + data.map(JSON.stringify).join('\n')); };
for (const [report, evidence, title, parts] of [
  [timerReport, timer, 'AO Public Timer Discovery Abort', [timer.status, timer.covered, timer.reuse, timer.limits, '1/1 strict0/1370;' + timerFiles.length + ' frozen inputs;current drift at registration:' + JSON.stringify(timerCurrentDrift) + '. No current whole-closure acceptance.']],
  [batchReport, batch, 'SDK Nonfinite Batch Size Independent Review', [batch.status, batch.finding, batch.covered, batch.limits]],
]) {
  add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
  add(join(base, report), '# ' + title + '\n\n' + [...parts, '1064 run rows/518 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent_acceptance0.'].join('\n\n') + '\n');
}
append('runs.jsonl', [{ ...timerRun, receipt: join(timerRoot, 'receipt.json'), focused_types: types, review_report: timerReport }, ...batchRuns]);
append('coordination-requests.jsonl', [
  { request_id: 'W5-AO-MANAGER-TIMER-ABORT-20261025', status: timer.status, report: timerReport, candidate: timerRun.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-W6-SDK-STORE-BATCH-SIZE-INDEPENDENT-20261025', status: batch.status, report: batchReport, old_27_controls_rerun: 0, whole_clause_pass: false, cross_chat_message_sent: false },
]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_manager_timer_abort_20261025 = { report: timerReport, candidate: timerRun.candidate, status: timer.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
const previous = join(base, 'reviews/w6-sdk-store-batch-admission-independent-20261025.md'), first = read(previous).split('\n')[0];
replace(previous, first, first + '\n\n2026-10-25 successor:w6-sdk-store-batch-size-independent-20261025.md independently reviews new three-line nonfinite guard0/6->6/6,finite controls7/7. Prior full-clone admission below remains historical frozen scope;predecessor installed SDK is not current.');
append('changes.jsonl', [{ id: 'W5-TIMER-ABORT-BATCH-SIZE-20261025', production: [], reports: [timerReport, batchReport], new_run_rows: 4, runs: 1064, coordination: 518, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), firstLine = read(file).split('\n')[0];
  replace(file, firstLine, '2026-10-25 SDK batch-size exact three-line guard independently0/6->6/6,related controls7/7,old27 not rerun;finite negative/zero clamp1 retained,old installed SDK historical. AO public real timer discovery abort/stop drain1/1 strict0/1370.1064 run rows/518 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + firstLine);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1064, coordination: 518, linked, batchInputs: files.length }));
