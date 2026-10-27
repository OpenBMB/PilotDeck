import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1069); assert.equal(rows('coordination-requests.jsonl').length, 521);
const captures = ['a', 'b'].map(suffix => {
  const root = join(artifactBase, 'r3300-ao-manager-native-chat-projects-20261025-' + suffix), receipt = join(root, 'receipt.json');
  const run = json(receipt), types = json(join(root, 'focused-types-3810.json')), files = json(run.candidate).files;
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(run.drift, []);
  assert.equal(types.diagnostics, suffix === 'a' ? 4 : 0);
  return { root, receipt, run, types, files, currentDrift: files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file)))) };
});
const final = captures[1], measured = JSON.parse(read(final.run.artifact).split('\n').find(line => line.startsWith('# {"actualTimers":')).slice(2));
assert.equal(measured.scopedNativeResults, 2); assert.equal(measured.distinctDiscoverySessions, 2); assert.equal(measured.sameAlias, 'chat_1');
const report = 'reviews/ao-manager-native-chat-projects-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_PUBLIC_NATIVE_CHAT_PROJECT_ISOLATION',
  captures: captures.map(({ files, ...capture }) => ({ ...capture, captured_inputs: files.length })), measured,
  covered: 'One public Manager with shared ToolRegistry/ToolRuntime/run-context registry starts two original real timers. Two native projects share the same original sessionId,turnId,parent runId and chat_1 alias but contain distinct title/user text. Default native read-side composition produces each own discovery prompt without foreign title/text. Actual alias ToolRuntime resolves each original native title/text under its discovery context;parent metadata identical by design while discovery sessions remain distinct. Stop drains both original Gateway terminal streams and closes twice,removes both overrides/locks,commits one no_plan/history/count1 per project. Both original transcripts preserve bytes/ns mtime.',
  reuse: 'Earlier public multiproject drain uses native plans/controlled terminal refusals,not default chat catalog/reader. Earlier native-chat success uses one project. This case adds shared-tool/read-side same-ID isolation only;old stop/refusal/projection matrices not rerun.',
  fixture: 'First a behavior1/1 but strict4 implicit-any diagnostics in test projects array. Final b adds explicit project-record type only;1/1 strict0/1370. Original a source/log/type receipt retained as preliminary fixture-typing failure,not product red or two distinct assertions.',
  limits: 'Same process/local native filesystem,controlled permission and Gateway terminal facade. Project context selects read scope;this is not foreign-project authorization or arbitrary caller cwd enforcement. No AgentLoop/model/hooks/wire,independent process/catalog concurrency,physical disposal or whole assembly acceptance. Exact candidate pending W4;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# AO Native Chat Project Isolation\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.fixture, evidence.limits,
  'Final543 frozen inputs,current drift:' + JSON.stringify(final.currentDrift) + '.1071 run rows/522 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, focused_types: capture.types, review_report: report,
  classification: capture === final ? evidence.status : 'PRELIMINARY_FIXTURE_TYPING_FAILURE_BEHAVIOR_PASSED' })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-MANAGER-NATIVE-CHAT-PROJECTS-20261025', status: evidence.status, report, candidate: final.run.candidate,
  independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false }]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_native_chat_projects_20261025 = { report, candidate: final.run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
append('changes.jsonl', [{ id: 'W5-AO-MANAGER-NATIVE-CHAT-PROJECTS-20261025', production: [], report, runs: 1071, coordination: 522, linked, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Public AO two native project timers/shared actual ToolRuntime1/1 strict0/1370:same sessionId/runId/chat_1 retain own prompt/history,distinct discovery sessions,two native no_plan histories;source bytes/ns mtime preserved. Initial implicit-array-type fixture retained.1071 run rows/522 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1071, coordination: 522, linked, captured: final.files.length, currentDrift: final.currentDrift }));
