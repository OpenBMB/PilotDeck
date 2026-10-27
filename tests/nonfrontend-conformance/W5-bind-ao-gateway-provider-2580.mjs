import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-gateway-real-provider-b';
const first = root.replace(/-b$/, '-a'), read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
const safe = JSON.parse(read(join(root, 'provider-safe-result.json'))), types = JSON.parse(read(join(root, 'typecheck-2570.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.passing.length, 1);
assert.deepEqual([safe.sends, safe.terminals, safe.report_calls], [3, 3, 1]); assert.deepEqual(safe.http_statuses, [200, 200, 200]);
assert.deepEqual(safe.advertised_tools, [[], ['always_on_report'], ['always_on_report']]);
assert.equal(safe.plan_status, 'completed'); assert.equal(safe.cold_report_marker, true); assert.equal(safe.history.length, 1);
assert.equal(safe.history[0].outcome, 'executed'); assert.equal(types.diagnostics, 0);
assert.equal(JSON.parse(read(join(first, 'receipt.json'))).exit_code, 1);
assert.equal(JSON.parse(read(join(first, 'typecheck-2570.json'))).diagnostics, 2);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/cli/ProjectAutomationBundle.ts', 'src/cli/createLocalGateway.ts', 'src/cli/pilotdeck-agent-loop-sidecar.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts', 'src/model/ModelRuntime.ts'];
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const entry = { id: 'W5-2570-ao-gateway-real-provider', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/EXT/BEHAVIOR', 'always-on/EXT/BOUNDARY', 'always-on/RUNTIME/BOUNDARY', 'always-on/PERSIST/BOUNDARY'],
  source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')), report: 'reviews/ao-gateway-real-provider-2570.md',
  safe_provider_receipt: join(root, 'provider-safe-result.json'), typecheck: join(root, 'typecheck-2570.json'),
  captured_files: candidate.files.length, current_drift: drift,
  covered: 'Original automation bundle/local Gateway/stdio AgentLoop reruns seeded native ready plan and cycle. Unmodified execution/report prompts reach borrowed original real ModelRuntime, three capped HTTP200 requests/retries0: execution text, report tool call, post-tool terminal. Native always_on_report executes through original AgentLoop/host tooling once in report context. Cold original stores show completed plan/cycle link, one executed history and report marker. Execution/report overrides retired, lock absent and original project bytes preserved.',
  remaining: 'Seeded snapshot/cycle, no new discovery/workspace/apply phase. Organization tool allow-list plus SessionConfigOverrides extension excludes report tool during execution, leaves only report tool during report phase. Thus bounded phase configuration, not unrestricted tool discovery or default tool surface. Constant config revision and borrowed modelFactory explicit. No cancellation/fallback/all-model/all-platform claim. No independent review; W4 pending. Approval ERR_SQLITE_ERROR and missing isolated bundled skills warnings remain separate.',
  failed_fixture: { run_id: 'W5-0503-ao-gateway-real-provider-a', artifact: join(first, 'test.log'),
    actual_http_sends: 3, final_tool_resume_blocked_before_send: true, pass: 0, fail: 1, type_diagnostics: 2,
    reason: 'Report tool exposed during execution was called early despite plan text, consumes extra original AgentLoop model turn; fourth attempted request blocked by cap. Report phase tool succeeded, but final resume became result_unknown. Original bytes/log retained; not product defect or accepted pass.',
    correction: 'Per-session execution override excludes report tool; plan no longer includes premature report instruction; optional Gateway method narrowed before call. No production change.' },
  credential_check: { files_inspected: 3554, matching_files: 0, values_printed: false },
  independent_review: 'W4 pending', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const previous = new Set(read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse)
  .filter(row => row.run_id !== run.run_id).flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(entry.assertions.every(name => !previous.has(name)));
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Always-On Gateway Real Provider 2570\n\nAUTHOR_EXECUTED_BOUNDED final b1/1, focused current test/dependency diagnostics0 across1488 compiler source files.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nFirst a0/1 and2 typing diagnostics retained. Model called exposed report tool in execution, which correctly rejected absent reportStore; extra execution response consumed one send, report phase wrote original report, fourth attempted request was blocked by cap, giving result_unknown. Fixture correction uses original phase override API to exclude report tool in execution, and narrows optional Gateway method for typing. No production defect or pass inferred from a. Actual sends a3+b3, no hidden retry.\n\nCaptured files' + candidate.files.length + '; current drift: ' + (drift.join(', ') || 'none') + '.3554 artifact files inspected in memory/0 secret matches. Selected W5 names299 to300; historical41 first reds/31 W5 findings and separate cross-owner red retained;43 bounded W6 groups. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_gateway_real_provider_2570); row.ao_gateway_real_provider_2570 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 4);
const update = 'Checkpoint2580: full Always-On automation/Gateway/stdio AgentLoop real-provider2570 final b1/1/types0; three HTTP200 sends/retries0, original report host tool once, cold native report/plan/cycle/history and lock/override retirement verified. Phase configuration restricts execution tools and report allow-list; seeded workspace explicit. a0/1/three sends/two typing diagnostics preserved, extra premature report call exhausted cap before final resume; corrected fixture b, no production defect.3554 artifacts scanned/0 environment-secret matches. W5 selected names299 to300/historical41 reds/31 findings;43 W6 bounded groups plus separate OPEN cancel-emitter cross-owner finding. W6 environment615 received/read-only reviewed, no new behavioral rerun or recount. Constrained Linux sandbox binding remains specific pending work; goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-2580-AO-GATEWAY-REAL-PROVIDER', status: entry.status,
  run_id: run.run_id, report: entry.report, independent_review: entry.independent_review, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, unique_selected_green_names: 300, whole_clause_pass: false });
add(join(root, 'validation-2580.json'), JSON.stringify({ exit_code: 0, tests: 1, sends: 3, statuses: [200, 200, 200],
  focused_type_diagnostics: 0, captured_files: candidate.files.length, current_drift: drift, clause_attachments: count,
  unique_selected_green_names: 300, bounded_w6_groups: 43, retained_fixture_actual_sends: 3, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 1, sends: 3, captured_files: candidate.files.length, clause_attachments: count, unique_selected_green_names: 300 }));
