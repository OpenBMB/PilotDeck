import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-cron-gateway-real-provider-a';
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
const safe = JSON.parse(read(join(root, 'provider-safe-result.json'))), types = JSON.parse(read(join(root, 'typecheck-2540.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.passing.length, 1);
assert.deepEqual([safe.sends, safe.http_status, safe.terminal_events, safe.cold_history_count], [1, 200, 1, 1]);
assert.equal(safe.completed, true); assert.equal(types.diagnostics, 0);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cli/createLocalGateway.ts', 'src/cli/pilotdeck-agent-loop-sidecar.ts',
  'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts', 'src/model/ModelRuntime.ts'];
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const entry = { id: 'W5-2540-cron-gateway-real-provider', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['cron/EXT/BEHAVIOR', 'cron/EXT/BOUNDARY', 'cron/RUNTIME/BOUNDARY', 'cron/PERSIST/BOUNDARY'],
  source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), report: 'reviews/cron-gateway-real-provider-2540.md',
  safe_provider_receipt: join(root, 'provider-safe-result.json'), typecheck: join(root, 'typecheck-2540.json'),
  captured_files: candidate.files.length, current_drift: drift,
  covered: 'Original ProjectAutomationBundle attaches/starts original local Gateway and native Cron manager/scheduler. Public create then run-now keeps future parent scheduled and creates a distinct child. Real stdio AgentLoop uses original ModelRuntime through modelFactory with one authorized Anthropic HTTP200 request, one text stream and one message_end. Exact native child task/session/run completes once. Disposed/restarted original composition cold-queries same run once, preserves exact history bytes, leaves original parent scheduled and does not resend.',
  remaining: 'One headless text-only turn; modelFactory supplies borrowed real runtime and constant config revision helper avoids digest calculation. No tool, cancellation, fallback, complete runtime/provider graph, public-model accounting, real channel delivery or all-platform acceptance. Cold assertions concern native Cron history; no cold agent transcript assertion. Initial isolated missing bundled skills and approval ERR_SQLITE_ERROR warnings remain separate from Cron assertions. Always-On full AgentLoop real-provider/report profile remains separate from narrow2500 adapter.',
  credential_check: { files_inspected: 1769, matching_files: 0, values_printed: false },
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const previous = new Set(read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse)
  .filter(row => row.run_id !== run.run_id).flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(entry.assertions.every(name => !previous.has(name)));
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Cron Gateway Real Provider 2540\n\nAUTHOR_EXECUTED_BOUNDED1/1, focused current test/dependency diagnostics0 across1488 compiler source files.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nCaptured source files' + candidate.files.length + '; current drift: ' + (drift.join(', ') || 'none') + '. Credential values checked only in memory across1769 artifact files,0 matches; no values emitted. One new distinct W5 name298 to299. Historical41 first reds/31 W5 findings remain; separate cross-owner cancel-emitter finding remains open.43 bounded W6 groups. No whole-clause/current complete closure or goal completion.\n');
const clausesPath = join(base, 'clauses.jsonl'); let attachments = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.cron_gateway_real_provider_2540);
  row.cron_gateway_real_provider_2540 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); attachments++;
}
assert.equal(attachments, 4);
const update = 'Checkpoint2550: complete Cron automation/Gateway/stdio AgentLoop real-provider2540 a1/1/types0; one HTTP200 send/retries0, exact child task/session/run completes once, cold original composition keeps parent scheduled and history bytes unchanged/no resend. One new distinct W5 name298 to299; four clause attachments;1769 artifacts scanned in memory/0 environment-secret value matches.43 bounded W6 groups, historical41 first reds/31 W5 findings and separate OPEN cross-owner cancelled-emitter drain finding retained. Constant config revision helper and borrowed real modelFactory explicit; no tool/cancel/all-provider acceptance. Always-On full AgentLoop/report profile and constrained Linux sandbox binding remain pending. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-2550-CRON-GATEWAY-REAL-PROVIDER', status: entry.status,
  run_id: run.run_id, report: entry.report, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, unique_selected_green_names: 299, whole_clause_pass: false });
add(join(root, 'validation-2550.json'), JSON.stringify({ exit_code: 0, tests: 1, sends: 1, status: 200, focused_type_diagnostics: 0,
  captured_files: candidate.files.length, current_drift: drift, clause_attachments: attachments,
  unique_selected_green_names: 299, bounded_w6_groups: 43, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, sends: 1, captured_files: candidate.files.length, clause_attachments: attachments, unique_selected_green_names: 299 }));
