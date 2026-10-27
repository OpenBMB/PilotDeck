import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'r0503-automation-gateway-observation-h'), read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
assert.deepEqual(drift, []);
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const program = ts.createProgram(candidate.tests.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: file => file, getCurrentDirectory: () => cwd, getNewLine: () => '\n' }));
const attempts = ['a', 'b', 'c', 'd'].map(suffix => { const receipt = JSON.parse(read(join(artifacts, 'r0503-automation-gateway-observation-' + suffix, 'receipt.json'))); assert.notEqual(receipt.exit_code, 0); return { run_id: receipt.run_id, artifact: receipt.artifact, exit_code: receipt.exit_code }; });
const entry = { id: 'W5-2890-AUTOMATION-GATEWAY-OBSERVATION', status: 'AUTHOR_EXECUTED_BOUNDED', report: 'reviews/automation-gateway-observation-2890.md',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, captured_files: candidate.files.length, current_drift: drift,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), focused_type_diagnostics: 0, focused_type_sources: program.getSourceFiles().length,
  clauses: ['cron/ENTITY/BEHAVIOR', 'cron/PROJECTION/BEHAVIOR', 'cron/PROJECTION/BOUNDARY', 'always-on/ENTITY/BEHAVIOR', 'always-on/PROJECTION/BEHAVIOR', 'always-on/PROJECTION/BOUNDARY'],
  covered: 'Actual createLocalGateway public cronCreate/alwaysOnRerunPlan and entitiesQueryV2 share original RuntimeEntityStore with default ProjectAutomationBundle/native managers/stores. Native Cron timer and original AO rerun produce exact original run/session identities. Public pages retain event identity/order/name/time and approved entity fields, remove project/run correlation and related fields, replace project-root session text and entity scope. Cron started/confirmed and AO settled confirmed are checked against original internal records. Foreign session returns empty; foreign project refuses ENTITY_SCOPE_DENIED. Queries do not mutate original sink or Cron/AO native history/plan bytes and cause no additional submissions. Fresh Gateway/store returns unavailable/entity_history_unavailable with zero old live records and unchanged durable files/no resend.',
  remaining: 'Controlled narrow turn facade supplies terminal events; no full AgentLoop/model/provider execution or actual cold OS process. Public projection intentionally differs from raw sink. Runtime-live remains memory/process-local, no durable shared history/completeness or all observers claim. Original1510 direct sink evidence reused, not rerun. No concurrent lifecycle proof;2830 separate OPEN remains. Independent W4 review pending.',
  failed_history: 'a preload import not captured; b missing original project marker; c incorrectly equated public projection with raw records; d incorrectly required started for AO settled-only producer. e/f/g behavior1/1 each but initial2900 type checks found nine optional method, seven inference and one final foreign-page TS7022 diagnostic respectively. h asserts method presence and explicitly annotates every EntitySourcePage. e/f/g frozen tests/receipts retained. All artifacts retained and excluded as fixture assumptions, no production defect.',
  attempts, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Native Automation Public Gateway Observation 2890\n\nAUTHOR_EXECUTED_BOUNDED1/1, workspace selected-root strict types0/' + entry.focused_type_sources + '.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.failed_history + '\n\nCaptured ' + candidate.files.length + ' files, drift[]. One new selected name314 to315; historical41 first reds31 findings/52 bounded W6 groups unchanged. No production edit/provider send/cross-chat message; goal active.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_gateway_observation_2890); row.automation_gateway_observation_2890 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 6);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, report: entry.report, run_id: run.run_id, independent_review: 'W4 pending', cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, selected_w5_green_names: 315, historical_first_red_assertions: 41, w5_findings: 31, bounded_w6_groups: 52, whole_clause_pass: false });
const update = 'Checkpoint2900: native automation public Gateway observation2890 h1/1/workspace types0/' + entry.focused_type_sources + ', six entity/projection attachments. Exact native producers/internal identity, approved public projection/foreign scopes, read-only original sink/history, fresh Gateway unavailable/no resend. Controlled terminal turn facade/no full AgentLoop or durable shared history. Prior fixture/type attempts retained/excluded. Selected names314 to315;52 bounded W6 groups/historical41 reds31 findings unchanged;2830 separate OPEN. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2900.json'), JSON.stringify({ exit_code: 0, tests: 1, focused_type_diagnostics: 0, focused_type_sources: entry.focused_type_sources, captured_files: candidate.files.length, current_drift: drift,
  fixture_attempts_preserved: attempts.length, clause_attachments: count, selected_w5_green_names: 315, bounded_w6_groups: 52, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, types: 0, sources: entry.focused_type_sources, files: candidate.files.length, attachments: count, names: 315 }));
