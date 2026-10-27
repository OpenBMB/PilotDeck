import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-manager-native-history-stop-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1068); assert.equal(rows('coordination-requests.jsonl').length, 520);
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json')), files = json(run.candidate).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const currentDrift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
const measured = JSON.parse(read(run.artifact).split('\n').find(line => line.startsWith('# {"actualTimer":')).slice(2));
assert.equal(measured.stopCompletedBeforeRead, true); assert.equal(measured.admittedReadCompletedAfterStop, true);
assert.equal(measured.reads, 1); assert.equal(measured.catalogs, 2);
const report = 'reviews/ao-manager-native-history-stop-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_DETACHED_NATIVE_HISTORY_AFTER_PUBLIC_STOP', run, receipt, focused_types: types,
  captured_inputs: files.length, current_drift_at_registration: currentDrift, measured,
  covered: 'Public Manager.start original real timer discovers original native user chat and installs chat_1 alias. Actual ToolRegistry/ToolRuntime controlled permission admits an independently called history read;delegating native reader is held before original read. Public stop shares its pending Promise and drains original controlled Gateway turn,close,native no_plan history,override and lock,while admitted read remains pending. New retained-tool read refuses without another reader/catalog call. Release performs actual native transcript read and catalog after stop,returning original real session,parent run and wrapped call identity. Original transcript bytes/ns mtime preserved.',
  reuse: '2330 already proves admission-only captured context using direct registry retirement/injected readers. Public native-chat success and corrupt-catalog refusal are separately captured. This case adds actual public stop ordering against an independently owned ToolRuntime call delegated to the native backend;no old projection or corruption matrix rerun.',
  interpretation: 'Detached public read is not awaited by the controlled Gateway turn. Stop drains its owned runtime operations but does not track this separate tool invocation. This characterizes that scope,not a missing AgentLoop tool-drain defect or a requirement to cancel read-only IO. A tool awaited inside a real AgentLoop has a different ownership chain and is not tested here. No new unconditional defect or production change.',
  limits: 'Explicit application-selected reader/catalog wrappers delegate actual native IO but introduce the gate. No default-only composition claim for this run;prior native-chat provides that separate evidence. Controlled permission/Gateway,no AgentLoop/model/hooks/wire,cross-process read consistency,physical resource disposal or provider action. Exact candidate pending W4;Windows USER_EXCLUDED_NOT_TESTED.',
  successor_reports: ['reviews/ao-catalog-consumers-2320.md', 'reviews/ao-history-projection-2330.md', 'reviews/ao-history-tool-runtime-20261025.md', 'reviews/ao-manager-native-chat-20261025.md', 'reviews/ao-manager-native-chat-refusal-20261025.md'],
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, row) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# AO Native History Public Stop Scope\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.interpretation, evidence.limits,
  '1/1 strict0/1370;' + files.length + ' frozen inputs,current drift at registration:' + JSON.stringify(currentDrift) + '.1069 run rows/521 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-MANAGER-NATIVE-HISTORY-STOP-20261025', status: evidence.status, report, candidate: run.candidate,
  independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_native_history_stop_20261025 = { report, candidate: run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', { id: 'W5-AO-MANAGER-NATIVE-HISTORY-STOP-20261025', production: [], report, runs: 1069, coordination: 521, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Public AO stop/detached admitted native history ToolRuntime read1/1 strict0/1370:stop commits no_plan/closes/releases lock before independent read completes;new admission refuses,held alias still returns original native result. Ownership scope characterized,no new defect.1069 run rows/521 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
for (const earlier of evidence.successor_reports) {
  const file = join(base, earlier), heading = read(file).split('\n')[0];
  replace(file, heading, heading + '\n\n2026-10-25 bounded successors: `ao-manager-native-chat-20261025.md` supplies public timer/default native catalog-reader/actual alias success; `ao-manager-native-chat-refusal-20261025.md` adds corrupt native catalog refusal/explicit recovery; `ao-manager-native-history-stop-20261025.md` supplies public stop versus independently owned admitted native read. Historical missing-read-side or retirement wording below remains candidate-specific;no additional behavior credit or whole-clause acceptance from this link.');
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1069, coordination: 521, linked, captured: files.length, currentDrift }));
