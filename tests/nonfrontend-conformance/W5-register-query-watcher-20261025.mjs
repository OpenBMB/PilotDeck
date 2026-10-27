import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8');
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const groups = [
  { folder: 'ao-query-session-projection-20261025', count: 2, report: 'reviews/ao-query-session-projection-20261025.md',
    classification: 'BOUNDED_PUBLIC_OVERVIEW_PROJECTION_CHARACTERIZATION' },
  { folder: 'watcher-original-current-20261025', count: 1, report: 'reviews/w6-watcher-original-current-20261025.md',
    classification: 'INDEPENDENT_BOUNDED_ORIGINAL_WATCHER_ASSERTION' },
].map(group => {
  const receipt = join(artifacts, group.folder, 'receipt.json'), run = JSON.parse(read(receipt));
  assert.equal(run.exit_code, 0); assert.equal(run.signal, null); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.counts, { tests: group.count, pass: group.count, fail: 0, cancelled: 0, skipped: 0 });
  const candidate = JSON.parse(read(run.candidate));
  for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  assert.ok(run.free_bytes_before >= 10 * 1024 ** 3);
  return { ...group, run: { ...run, receipt, review_report: group.report, classification: group.classification } };
});
assert.equal(groups[0].run.focused_types.diagnostics, 0); assert.equal(groups[0].run.focused_types.sources, 212);
assert.ok(groups[1].run.original_unchanged);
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
add(groups[0].report, `# W5 Public AO Overview Session Projection

BOUNDED_PUBLIC_OVERVIEW_PROJECTION_CHARACTERIZATION. Actual DiscoveryPlanService.getPlansOverview reads native plan/cycle/markdown files;session listing and activity are controlled dependencies. Frozen19 inputs,2/2 exit0,drift0,sole-root strict0 diagnostics/212 sources. Receipt:${groups[0].run.receipt}. Pre-free${groups[0].run.free_bytes_before} bytes. No production edit,new canonical finding or owner compatibility policy inferred.

First assertion distinguishes Error and thrown undefined session-list failures. Each public query calls the exact original project with limit MAX_SAFE_INTEGER/offset0 once,records a warning,and returns only plans with the stored running execution status,stored latest summary,trimmed native body and cycle workspace fallback. No retry occurs inside the query. An explicit next successful query finds the inactive execution session and projects completed/New session summary without writing plan/cycle/body. The public result has no separate session-list incompleteness field;this is observed behavior,not an invented gap contract.

Second assertion supplies a session for the original running plan and active=true for the stored failed and archived sessions. Active failed projects running;inactive running with known session projects completed and newer session summary/start/activity timestamps. Sort order is failed-now-running,live-now-completed,archived. Archived stays archived with no executionStatus and admits no activity check even though the injected active set includes its session. Both tests preserve exact native file bytes/mtime with event/apply/dispose/state-clear0. No provider or physical execution state is established by controlled activity data.

Existing ao-plan-service-20261024 normal path already had rejected session listing but no execution identity status comparison. This adds only the named refusal/retry and activity/archived distinctions,not a repeat of queue/finalize/body-read tests. Bindings:always-on/CALL,ENTITY,PROJECTION,UNI-06. Earlier schema divergence,AO native event gap,partial finalization and contract-pending missing-linked-plan remain separate. No atomic multi-source snapshot,cancellation/drain,wire/HTTP,shared durable source or whole-clause acceptance. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(groups[1].report, `# W5 Current Watcher Original Assertion

INDEPENDENT_BOUNDED_ORIGINAL_WATCHER_ASSERTION. Current source differs from1209/repair03,so the original held-realpath test is copied unchanged into a fresh private W5 candidate. Frozen3 inputs,1/1 exit0,drift0. Receipt:${groups[1].run.receipt};pre-free${groups[1].run.free_bytes_before} bytes. Original W6 red log remains byte/mtime unchanged and is copied into the private artifact. No W6 or production edits.

Original assertion:while startPilotDeckConfigWatcher awaits realpath,stop retires its generation;after release,no watcher remains live and no debounce/change callback/reload is admitted. Current installWatchers checks generation and refresh ordinal after await,before any fs.watch publication;stop increments generation and closes existing ownership. VM fixture provides held native-interface adapter values and fake fs.watch;it does not create a real OS watcher or invoke a real reload.

The current extra suppression-timer and overlapping-refresh changes are source deltas listed separately in w6-web-stable-reuse-20261025.md;this one original assertion is not behavior proof for all those additions. No suppression expiry matrix,overlapping refresh ordering,reload completion drain,real fs.watch delivery,HTTP/QQ or whole watcher/parent acceptance. Author state remains FIXED_PENDING_REVIEW. Earlier1209 historical pass remains valid separately. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 857); assert.equal(rows('coordination-requests.jsonl').length, 360);
append('runs.jsonl', groups.map(group => group.run));
append('coordination-requests.jsonl', groups.map(group => ({ request_id: group.run.run_id,
  report: group.report, receipt: group.run.receipt, status: group.classification, whole_clause_pass: false })));
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 query/watcher checkpoint:AO overview refusal/retry and activity/archive projection2/2,19 inputs drift0,strict0/212;current watcher original held-realpath1/1,3 inputs drift0,original red unchanged. WEB03/06 prior7 assertions reused without rerun.859 runs/362 queue/71 raw defects/531 clauses;original67/1096;CR13current0/2 and prior reds retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
