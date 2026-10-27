import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1064); assert.equal(rows('coordination-requests.jsonl').length, 518);
const report = 'reviews/ao-manager-native-chat-20261025.md';
const runs = ['a', 'b', 'c'].map((name, index) => {
  const root = join(artifacts, 'r3300-ao-manager-native-chat-20261025-' + name), receipt = join(root, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, index === 2 ? 0 : 1); assert.equal(run.counts.pass, index === 2 ? 1 : 0); assert.deepEqual(run.drift, []);
  const types = index === 1 ? undefined : json(join(root, 'focused-types-3810.json'));
  if (types) assert.equal(types.diagnostics, index === 0 ? 1 : 0);
  return { ...run, receipt, focused_types: types, review_report: report,
    evidence_classification: index === 2 ? 'AUTHOR_EXECUTED_BOUNDED_PUBLIC_NATIVE_CHAT_CONSUMER' : 'FIXTURE_INCOMPLETE_ORIGINAL_TURN_NO_ASSISTANT_REPLAY' };
});
const final = runs[2], files = json(final.candidate).files;
const currentDrift = files.filter(file => !readFileSync(join(final.cwd, file)).equals(readFileSync(join(workspace, file))));
const measured = JSON.parse(read(final.artifact).split('\n').find(line => line.startsWith('# {"actualTimer":')).slice(2));
assert.equal(measured.defaultNativeCatalogAndReader, true); assert.equal(measured.actualToolRuntimeAlias, true);
assert.equal(measured.originalBytesAndNsMtimePreserved, true); assert.equal(measured.userLength, 622); assert.equal(measured.assistantLength, 303);
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_PUBLIC_MANAGER_NATIVE_CHAT_CONSUMER', executions: runs,
  captured_inputs: files.length, current_drift_at_registration: currentDrift, measured,
  covered: 'Public AlwaysOnManager.start original minimum1000ms real timer composes default native Session catalog and transcript reader without read-side injection. Native SessionRuntime writes original completed user/assistant history first. Original Fire discovery prompt includes native title,chat_1 alias and500-character prompt preview. Actual ToolRegistry alias/ToolRuntime controlled permission invokes Manager-owned chat tool using current discovery context;native JSONL replay resolves original session/title,full622-character user text and300-character assistant plus ellipsis. Public stop drains original turn,removes override/lock and commits one no_plan/dormant native history. Same retained tool after discovery retirement refuses before native read. Original source chat JSONL bytes/ns mtime unchanged.',
  reuse: '2290 injected catalog/digest boundary,2330 injected transcript projection,and prior ToolRuntime selected alias are retained separately. This single new scene supplies missing public timer/default native reader/actual tool composition,not their repeated branch coverage.',
  fixture_history: 'a seeds assistant without terminal fact,so native replay correctly excludes unfinished assistant;assertion is caught by Fire and outer readiness times out. It also has one test-only dormantSince type diagnostic. b exposes original fixture assertion directly and uses correct dormant.since,still lacks completed-turn fact. c adds original native turn_result success before read,passes1/1 strict0/1370. Both initial sources/logs and a diagnostic retained;no product defect inferred.',
  limits: 'Controlled Gateway terminal facade/PermissionDecisionPort;no AgentLoop/model/default permission/hooks,wire,cold process,foreign multi-project policy or physical resource effects. Source bytes/ns mtime statement is original transcript only,not all derived projection files. Default native Session listing validates full history;old ChatDigestBuilder lightweight-reader comment does not bound current full-reader IO to128KiB. Native full reads can load complete transcript. No whole current closure or all platform acceptance;exact candidate pending W4.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, data) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + data.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# AO Public Manager Native Chat Consumer\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.fixture_history, evidence.limits,
  'Final1/1 strict0/1370;' + files.length + ' frozen inputs,current drift at registration:' + JSON.stringify(currentDrift) + '.1067 run rows/519 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', runs);
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-MANAGER-NATIVE-CHAT-20261025', status: evidence.status, report, candidate: final.candidate,
  independent_review: 'PENDING_W4', fixture_attempts_retained: 2, whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/EXT/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_manager_native_chat_20261025 = { report, candidate: final.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 5);
append('changes.jsonl', [{ id: 'W5-AO-MANAGER-NATIVE-CHAT-20261025', production: [], report, new_run_rows: 3, runs: 1067, coordination: 519, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Public AO real timer/default native Session catalog+reader/actual ToolRuntime history alias final1/1 strict0/1370:chat_1 resolves original completed transcript,source bytes/ns mtime preserved,retired context refuses. Two incomplete-turn fixture predecessors retained.1067 run rows/519 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1067, coordination: 519, linked, captured: files.length, currentDrift }));
