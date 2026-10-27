import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-manager-native-chat-refusal-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1067); assert.equal(rows('coordination-requests.jsonl').length, 519);
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json')), files = json(run.candidate).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const currentDrift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
const measured = JSON.parse(read(run.artifact).split('\n').find(line => line.startsWith('# {"actualTimers":')).slice(2));
assert.equal(measured.firstGatewaySubmits, 0); assert.equal(measured.totalGatewaySubmits, 1);
assert.equal(measured.stopWaitedOriginalNativeFailureClose, true); assert.equal(measured.startedBudgetCount, 2); assert.equal(measured.failedPreludeTerminalHistory, 0);
const report = 'reviews/ao-manager-native-chat-refusal-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_PUBLIC_NATIVE_CATALOG_REFUSAL_RECOVERY', run, receipt, focused_types: types,
  captured_inputs: files.length, current_drift_at_registration: currentDrift, measured,
  covered: 'Public Manager.start original real timer/default native Session catalog reads valid prefix plus malformed JSONL line and refuses before any Gateway submit. Original Fire finally removes discovery context/override before held close. Stop remains pending during that exact close;native discovery lock held and started count1/parent identity persist while terminal outcome/history absent. Release lets original tick refusal settle and removes lock;damaged original transcript bytes/ns mtime preserved. Explicit fixture-only restoration then fresh Manager/start original timer reads same valid chat and submits once. Stop drains original successful no-plan discovery;count2,one recovered-parent terminal history,dormancy,one close and lock removal;restored transcript bytes/ns mtime unchanged by reader.',
  reuse: 'Earlier0503 direct Fire injected catalog Error proves prelude cleanup only. Prior public native-chat consumer proves successful default reader/alias/ToolRuntime. This new case adds actual native malformed catalog/public timer/held original close and explicit same-home recovery without rerunning older branch matrices.',
  interpretation: 'Prelude refusal is asynchronous Scheduler failure after public start has fulfilled,not synchronous start rejection. markFireStarted precedes native catalog read;failed prelude consumes started budget and leaves no terminal history/outcome. This is observed behavior,not durable acknowledgement or automatic retry acceptance. Owner must reconcile visibility/terminal-history policy within existing durable event/query-gap requirements;no new canonical defect or production change asserted.',
  limits: 'Controlled Gateway close/terminal facade and local native filesystem only. Restoration is explicit isolated fixture action,not product auto-repair. No silent removal of corrupt line,model/AgentLoop,wire,physical release,multiwriter,crash or full catalog completeness proof. Error identity wrapping changes at Scheduler boundary;no exact Error claim. Exact candidate pending W4;Windows excluded.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, row) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# AO Native Catalog Refusal And Recovery\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.interpretation, evidence.limits,
  '1/1 strict0/1370;' + files.length + ' frozen inputs,current drift at registration:' + JSON.stringify(currentDrift) + '.1068 run rows/520 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-MANAGER-NATIVE-CHAT-REFUSAL-20261025', status: evidence.status, report, candidate: run.candidate,
  independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_native_catalog_refusal_20261025 = { report, candidate: run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
append('changes.jsonl', { id: 'W5-AO-MANAGER-NATIVE-CHAT-REFUSAL-20261025', production: [], report, runs: 1068, coordination: 520, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Public AO timer/default native corrupt chat catalog refusal+explicit recovery1/1 strict0/1370:Gateway submits0 before repair,stop drains held original close,damaged/restored bytes/ns mtime preserved. Started count2 but only recovered terminal history1;prelude visibility policy explicit.1068 run rows/520 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1068, coordination: 520, linked, captured: files.length, currentDrift }));
