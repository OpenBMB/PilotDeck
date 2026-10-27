import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-real-provider-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
const safe = JSON.parse(read(join(root, 'provider-safe-result.json')));
assert.deepEqual([safe.sends, safe.report_calls, safe.closes], [2, 1, 2]); assert.deepEqual(safe.http_statuses, [200, 200]);
assert.equal(safe.plan_status, 'completed'); assert.equal(safe.history[0].outcome, 'executed');
const typecheck = join(root, 'typecheck-2500.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts', 'src/model/ModelRuntime.ts'];
for (const file of [...source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const previous = new Set(jsonl(join(base, 'runs.jsonl')).filter(row => row.run_id !== run.run_id)
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(assertions.every(name => !previous.has(name)));
const entry = { id: 'W5-2500-ao-real-provider', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/EXT/BEHAVIOR', 'always-on/EXT/BOUNDARY', 'always-on/RUNTIME/BOUNDARY', 'always-on/PERSIST/BOUNDARY'],
  source, test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions,
  safe_provider_receipt: join(root, 'provider-safe-result.json'),
  covered: 'Original native Always-On rerun of seeded ready plan/cycle through controlled narrow Gateway model/tool adapter. Real provider2/claude-sonnet-5 Anthropic ModelRuntime sends exactly two HTTP requests, each200, retries0: execution text then required actual always_on_report tool call. Original report tool consumes report session context and writes native report. Exact parent/execute/report identity, completed plan, original cycle linkage, one executed history, cold native report content and two session closes/context removals verified.',
  remaining: 'Controlled Gateway adapter selects minimal message and translates canonical model/tool events; it is not full Gateway/AgentLoop prompt assembly, unrestricted tool execution, complete discovery/workspace/apply flow, provider cancellation or every model. Seeded native snapshot/cycle is not a fresh workspace phase. Only one selected real route and two bounded requests; no real channel sends. Credentials loaded in process from designated environment file, existing route checked, no endpoint/key report or config copy. Windows user-excluded/not tested.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_files: candidate.files.length, current_drift: drift,
  report: 'reviews/ao-real-provider-2500.md', independent_review: 'W4 pending', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Always-On Real Provider 2500\n\nAUTHOR_EXECUTED_BOUNDED actual1/1/types0.\n\n' + entry.covered + '\n\n' + entry.remaining
  + '\n\nCurrent dependency drift at binding: ' + (drift.join(', ') || 'none') + '. One new distinct selected name297 to298, historical41 first reds/31 findings/38 bounded W6 groups retained. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_real_provider_2500); row.ao_real_provider_2500 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row)); count++;
}
assert.equal(count, 4);
const update = 'Checkpoint2510: Always-On real-provider2500 a1/1/types0 now bound: two HTTP200 requests, actual report-tool native persistence, exact parent/phase/plan/cycle/history, two closes and context retirement. Controlled narrow Gateway adapter profile, no full AgentLoop inference. Selected greens297 to298, original Linux2480 repeats existing2220 name without recount. Native Linux2450 watcher/AO19 2/2 and2480 recovery1/1, real Cron2460 b1/1/sends1 retained. W4 nine2240/PT01 independent bounded receipts received;38 bounded W6 groups,41 first reds/31 findings unchanged. Windows explicitly excluded/not tested. Linux task constrained sandbox has concrete source/platform prerequisite: NodeSandboxPort supports Seatbelt only, Linux constrained policies refuse; nsjail executable not in jinan40 noninteractive PATH, separate session provider configuration/rootfs/cgroup profile requires owner coordination, no shared install/change. Goal active, no production/shared build/dependency/channel/commit/deploy action.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
for (const [name, rows] of [
  ['coordination-requests.jsonl', [
    { request_id: 'W5-2510-AO-REAL-PROVIDER', status: 'AUTHOR_EXECUTED_BOUNDED', report: entry.report, run_id: run.run_id, cross_chat_message_sent: false },
    { request_id: 'W5-2510-LINUX-TASK-SANDBOX-PROFILE', status: 'CONCRETE_PROFILE_PREREQUISITE',
      requested_action: 'Coordinator assign existing Linux session-execution sandbox owner to identify approved nsjail executable/rootfs/config profile for W5 background-task consumer; no install or shared service change requested. NodeSandboxPort constrained host policies are darwin-only; native jinan40 PATH has no nsjail/bwrap. Linux remote authority exists, prerequisite is concrete provider configuration.',
      source: ['src/tool/execution-world/NodeSandboxPort.ts', 'src/sandbox/nsjail/NsjailProvider.ts'], cross_chat_message_sent: false,
      windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false },
  ]],
  ['changes.jsonl', [{ id: entry.id, production: [], report: entry.report, unique_selected_green_names: 298,
    historical_first_red_assertions: 41, findings: 31, whole_clause_pass: false }]],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(root, 'validation-2510.json'), JSON.stringify({ run_id: 'W5-2510-ao-real-provider-validation', exit_code: 0,
  tests: 1, sends: 2, statuses: [200, 200], clause_attachments: count, captured_files: candidate.files.length,
  current_drift: drift, type_diagnostics: 0, unique_selected_green_names: 298, historical_first_red_assertions: 41,
  findings: 31, accepted_bounded_w6_groups: 38, whole_clause_pass: false, goal_complete: false }, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ selected_names: 298, clause_attachments: count, captured_files: candidate.files.length }));
