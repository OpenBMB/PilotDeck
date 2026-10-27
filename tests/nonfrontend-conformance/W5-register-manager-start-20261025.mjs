import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const groups = [
  { folder: 'ao-manager-start-20261025', report: 'reviews/ao-manager-start-20261025.md', sources: 811, types: 1370,
    ids: ['always-on/MAN/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-07/BOUNDARY'] },
  { folder: 'cron-manager-registration-20261025', report: 'reviews/cron-manager-registration-20261025.md', sources: 799, types: 1358,
    ids: ['cron/MAN/BEHAVIOR', 'cron/CALL/BOUNDARY', 'cron/LIFE/BEHAVIOR', 'cron/UNI-04/BOUNDARY'] },
].map(group => {
  const receipt = join(artifacts, 'W5', group.folder, 'receipt.json'), run = JSON.parse(read(receipt));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.equal(run.source_files, group.sources); assert.equal(run.focused_types.diagnostics, 0);
  assert.equal(run.focused_types.sources, group.types); assert.ok(run.free_bytes_before >= 10 * 1024 ** 3);
  const manifest = JSON.parse(read(run.candidate));
  for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  return { ...group, run: { ...run, receipt, review_report: group.report, classification: 'AUTHOR_EXECUTED_BOUNDED_MANAGER_LIFECYCLE' } };
});
const priorAo = rows('runs.jsonl').find(row => row.run_id === 'W5-0503-local-ck');
assert.equal(priorAo.exit_code, 0);
assert.match(read(priorAo.artifact), /ok .*W5 0820 public Always-On manager retries original failed startup and stop fences later project activation/);
const reuseRoot = join(artifacts, 'W5/r0503-w6-next-a');
const reuseReceipt = JSON.parse(read(join(reuseRoot, 'receipt.json'))); assert.equal(reuseReceipt.exit_code, 0);
const selected = ['src/cli/commands/chatSearch.ts', 'tests/nonfrontend-conformance/W6-chat-search-args.spec.mjs',
  'ui/server/utils/nativeFolderPicker.js', 'tests/nonfrontend-conformance/W6-native-picker-fallback.spec.mjs',
  'ui/server/utils/catchLog.js', 'ui/server/utils/catchLog.cjs'];
const comparisons = selected.map(file => ({ file, frozen: join(reuseRoot, file),
  current_equal: readFileSync(join(cwd, file)).equals(readFileSync(join(reuseRoot, file))) }));
assert.ok(comparisons.every(row => row.current_equal));
const reuseManifest = JSON.parse(read(join(reuseRoot, 'candidate.json')));
const changed = reuseManifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(reuseRoot, file))));
for (const comparison of reuseManifest.comparisons) {
  assert.ok(readFileSync(comparison.original).equals(readFileSync(comparison.copy)));
  assert.equal(statSync(comparison.original).mtime.toISOString(), comparison.originalMtime);
}
let patch = '*** Begin Patch\n';
function add(name, value) {
  const path = join(base, name); assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, values) {
  const path = join(base, name), last = read(path).trimEnd().split('\n').at(-1);
  replace(path, last, last + '\n' + values.map(JSON.stringify).join('\n'));
}
for (const group of groups) add(group.report.replace('.md', '.json'), JSON.stringify(group, null, 2));
add(groups[0].report, `# W5 AO Manager Later Project Startup

AUTHOR_EXECUTED_BOUNDED_MANAGER_LIFECYCLE. Actual native stores and original manager/runtime/scheduler,three enabled projects.2/2 exit0,811 frozen inputs drift0,strict0 diagnostics/1370 sources. Receipt:${groups[0].run.receipt};pre-free${groups[0].run.free_bytes_before} bytes. No business/model/channel dispatch or production changes.

Second-project startup state read rejects original Error or undefined. First runtime has already completed start and is retained;third is unread. Public start preserves the exact rejection value. Explicit retry on the same manager does not reread the already-running first scheduler,retries second and starts third;logger reports the manager's repeated start call for first without another state acquisition. All original state bytes/mtime survive unchanged. Finally manager.stop stops all three original owners and the test process terminates without pending timers.

Separate held second-project startup:stop is cached and remains pending until that native read gate releases. All runtimes are sealed first;late third-project rerun returns not_ready and never dispatches. The original start call then rejects manager-draining before third-project startup;stop waits every original runtime and later start rejects. This is controlled native-interface startup ordering with non-dormant states and long native timers,no watcher acquisition or physical provider cancellation.

Reuse distinction:existing0820 in W5-0503-local-ck (${priorAo.artifact}) already covers first-project Error failure/retry and stop held on the first startup read,using fake fs.watch. New second-project refusal adds retained first-owner and explicit retry after partial startup;new held second-project stop extends project ordering but overlaps the old drain principle. No duplicate unique-name recount or claim that all startup/drain behavior was previously missing. No mandatory automatic rollback policy is invented;partial startup is characterized,not accepted as whole assembly.

Bindings:${groups[0].ids.join(', ')}. Concurrent start promise identity,arbitrary provider rollback,real dormant watcher/platform failure,full CLI/Gateway lifecycle remain distinct. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
add(groups[1].report, `# W5 Cron Manager Project Registration

AUTHOR_EXECUTED_BOUNDED_MANAGER_LIFECYCLE. Actual manager and native project stores,controlled recordProjectKey before completion.2/2 exit0,799 frozen inputs drift0,strict0 diagnostics/1358 sources. Receipt:${groups[1].run.receipt};pre-free${groups[1].run.free_bytes_before} bytes. Native preseeded history preserved bytes/mtime;Gateway effects0;manager is not started.

Two concurrent scoped listTasks calls share original ensureRuntime construction and one pending registration. Exact Error and undefined rejection values propagate to both without entering task reads. Failure removes the pending starting entry but retains the same original runtime. Explicit retry performs a second registration,not a second provider.create,then reads original retained-run. This tests registration-at-query admission,not scheduler activation or durable native project-key registration success.

Stop during held registration seals later scoped queries and remains pending. Runtime stop independently reads its original task store. Releasing registration with Error or undefined preserves that value for the already waiting public query while manager.stop contains the startup failure,waits the original teardown and resolves. No event/history mutation,cleanup retry or Gateway turn. Cached stop identity preserved. Existing0715 stop-before-enumeration and0845 held fire/teardown tests are distinct earlier boundaries;this covers an already constructed runtime with recordProjectKey pending.

Bindings:${groups[1].ids.join(', ')}. No physical resource,cross-process writer,new canonical defect,full start rollback or whole assembly acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
const reuseReport = 'reviews/w6-search-picker-current-reuse-20261025.md';
add(reuseReport.replace('.md', '.json'), JSON.stringify({ status: 'BOUNDED_SELECTED_ORIGINAL_DEFECT_REUSE',
  ids: ['W6-CLI-04', 'W6-WEB-09'], receipt: join(reuseRoot, 'receipt.json'), comparisons,
  captured_files: reuseManifest.files.length, current_closure_differences: changed,
  original_reds_preserved: true, new_behavior_runs: 0, w6_writes: 0, whole_clause_pass: false }, null, 2));
add(reuseReport, `# W5 Search And Picker Current Original Reuse

BOUNDED_SELECTED_ORIGINAL_DEFECT_REUSE. Reuse ${join(reuseRoot, 'receipt.json')}:3/3 exit0,original search1 and Linux-picker2 assertions. Six selected source/fixture/catch-log files remain byte-equal. Original chat-search-args and native-picker-fallback first-red bytes and recorded mtimes remain intact. No new behavior execution,production or W6 write.

CLI04 search forwards original needle,pilotHome and project separately to injected SessionSearchPort. Current queryParts excludes the value following --pilot-home. WEB09 injected process runner distinguishes zenity ENOENT -> kdialog fallback from numeric cancellation -> no fallback. Real Linux dialog,other OS UI or session-search persistence is not established. Prior detailed review:reviews/W6/search-picker-0503.md.

The old candidate contains${reuseManifest.files.length} captured source files;${changed.length} differ today outside the selected equality set. Therefore search's current entire imported graph is not accepted by this reuse. Equality of source/fixture preserves bounded original argument-routing evidence only. Picker reads its selected JS and injected runner in the original fixture;no native dialog runs. Earlier broad original review states remain unchanged. Whole-clause/parent acceptance false;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 864); assert.equal(rows('coordination-requests.jsonl').length, 365);
append('runs.jsonl', groups.map(group => group.run));
append('coordination-requests.jsonl', [
  ...groups.map(group => ({ request_id: group.run.run_id, report: group.report, receipt: group.run.receipt,
    status: 'AUTHOR_EXECUTED_BOUNDED_MANAGER_LIFECYCLE', whole_clause_pass: false })),
  { request_id: 'W5-W6-SEARCH-PICKER-CURRENT-REUSE-20261025', report: reuseReport,
    status: 'BOUNDED_SELECTED_ORIGINAL_DEFECT_REUSE', reused_assertions: 3, new_behavior_runs: 0, whole_clause_pass: false },
]);
const clausePath = join(base, 'clauses.jsonl'), oldLines = read(clausePath).trimEnd().split('\n');
for (const line of oldLines) {
  const row = JSON.parse(line), matches = groups.filter(group => group.ids.includes(row.subrequirement_id));
  if (!matches.length) continue;
  assert.equal(Object.hasOwn(row, 'manager_start_registration_20261025'), false);
  row.manager_start_registration_20261025 = { evidence: matches.map(group => ({ report: group.report, receipt: group.run.receipt })),
    original_requirements_remaining_preserved: true, whole_clause_pass: false };
  replace(clausePath, line, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 manager checkpoint:AO later-project startup/refusal/retry and stop2/2 strict0/1370 drift0;Cron concurrent registration failure/retry and stop2/2 strict0/1358 drift0. Existing0820 overlap stated. W6 search/picker3 original assertions reused with6 selected files equal,whole closure drift excluded.866 runs/368 queue/71 raw defects/531 clauses;original67/1096;CR13current0/2 and AO event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
