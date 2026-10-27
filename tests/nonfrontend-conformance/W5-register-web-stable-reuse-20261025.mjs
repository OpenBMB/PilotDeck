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
  { id: 'W6-WEB-06', artifact: 'r0503-w6-plugin-stop-b', count: 4 },
  { id: 'W6-WEB-03', artifact: 'r0503-w6-project-write-a', count: 3 },
].map(group => {
  const root = join(artifacts, 'W5', group.artifact), receipt = join(root, 'receipt.json');
  const run = JSON.parse(read(receipt)), candidate = JSON.parse(read(run.candidate));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.ok(run.summary.includes('# tests ' + group.count));
  assert.ok(run.summary.includes('# pass ' + group.count));
  const comparisons = [...candidate.files, ...candidate.tests].map(file => ({ file,
    frozen: join(root, file), current_equal: readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))) }));
  assert.ok(comparisons.every(row => row.current_equal));
  for (const comparison of candidate.comparisons) {
    assert.ok(readFileSync(comparison.original).equals(readFileSync(comparison.copy)));
    assert.equal(statSync(comparison.original).mtime.toISOString(), comparison.originalMtime);
  }
  return { ...group, receipt, comparisons, original_red_preserved: true, new_behavior_runs: 0 };
});
const watcherFile = 'ui/server/services/pilotdeckConfigWatcher.js';
const watcherPrior = join(artifacts, 'W5/private-review-5000/defect-review-1209-candidate', watcherFile);
assert.equal(readFileSync(join(cwd, watcherFile)).equals(readFileSync(watcherPrior)), false);
const watcherFixture = 'tests/nonfrontend-conformance/W6-config-watcher-stop.spec.mjs';
assert.ok(readFileSync(join(cwd, watcherFixture)).equals(readFileSync(join(artifacts,
  'W5/private-review-5000/defect-review-1209-candidate', watcherFixture))));
const data = { status: 'INDEPENDENT_BOUNDED_ORIGINAL_DEFECT_REUSE', groups,
  watcher: { id: 'W6-WEB-05', source: watcherFile, prior: watcherPrior, current_equal: false, fixture_equal: true,
    changes: ['suppression timers tracked and generation checked', 'refresh ordinal guards stale path acquisition',
      'handleChange follows successful installation only', 'stop clears suppression timers and count'],
    current_behavior_accepted: false, new_behavior_runs: 0 },
  production_writes: 0, w6_writes: 0, whole_clause_pass: false };
const report = 'reviews/w6-web-stable-reuse-20261025.md';
let patch = '*** Begin Patch\n';
function add(name, value) {
  const path = join(base, name); assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
add('reviews/w6-web-stable-reuse-20261025.json', JSON.stringify(data, null, 2));
add(report, `# W5 W6 Stable Web Original Defect Reuse

INDEPENDENT_BOUNDED_ORIGINAL_DEFECT_REUSE. Current captured production closure and original fixtures equal retained W5 candidates for W6-WEB-06 and W6-WEB-03. No new behavior runner. Both original red files remain byte-equal to private preserved copies with their recorded original mtimes. Author state stays FIXED_PENDING_REVIEW;no W6 writes or whole-clause acceptance.

W6-WEB-06:reuse ${groups[0].receipt},exit0,4/4,drift0. All5 captured source files and the original fixture equal current. This corresponds to repair118,not the older differing1209 plugin source. Source retains the stopping entry,cancels pending readiness,caches the exact stop promise and removes inventory only on child exit. SIGKILL request alone leaves stop pending;confirmation timeout rejects result_unknown and retains inventory/failed promise until late exit;new start refuses during stopping. Synchronous exit during force kill clears its confirmation timer. Four original assertions use injected EventEmitter children and controlled timers;they prove manager behavior when exit is emitted,not native plugin physical termination or readiness parsing. Existing report:reviews/W6/plugin-stop-0533.md. Its excluded setup-a equality failure is retained.

W6-WEB-03:reuse ${groups[1].receipt},exit0,3/3,drift0. All6 captured source files and both fixtures equal current. The original file/directory symlink writes to sibling workspace refuse with WorkspaceBoundaryError and leave sibling contents. Positive case permits nested creation and in-workspace canonical links;dangling links refuse. resolveSafeWriting walks to an existing ancestor,checks canonical containment,and writes through that canonical target/ancestor. Native macOS stable filesystem topology only;TOCTOU or other public file operations/platforms are not certified. Existing report:reviews/W6/project-write-0533.md.

W6-WEB-05:current watcher source differs from both1209 and repair03;original fixture remains equal. Direct delta adds suppression timer ownership/generation checks,refresh ordinal rejection,successful-install gating before handleChange,and stop timer/count cleanup. Earlier held-realpath assertion remains historical evidence only. No current-source replay,whole current watcher acceptance,real fs.watch delivery or reload drain claim. Current QQ/HTTP paths are not reviewed.

857 runs unchanged/360 coordination rows/71 raw defects/531 clauses;original67/1096 unchanged. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false. No production edits,subagents,external effects or cross-chat messages.
`);
assert.equal(rows('runs.jsonl').length, 857); assert.equal(rows('coordination-requests.jsonl').length, 359);
const queuePath = join(base, 'coordination-requests.jsonl'), last = read(queuePath).trimEnd().split('\n').at(-1);
replace(queuePath, last, last + '\n' + JSON.stringify({ request_id: 'W5-W6-WEB-STABLE-REUSE-20261025',
  report, status: data.status, reused_assertions: 7, new_behavior_runs: 0, watcher_current_accepted: false, whole_clause_pass: false }));
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 W6 web reuse checkpoint:WEB06 exact6-file closure reuses4/4;WEB03 exact8-file closure reuses3/3;original reds/mtime retained. Watcher source differs,fixture equal,current watcher acceptance excluded. No new behavior run.857 runs/360 queue/71 raw defects/531 clauses;original67/1096;AO query2/2 registered;CR13current0/2 retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
