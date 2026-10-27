import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(artifacts); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = file => readFileSync(file, 'utf8');
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.ok(!existsSync(file));
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
    + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
const review = { id: 'W5-3210-W6-LIFECYCLE-689-691', disposition: 'ACCEPTED_BOUNDED_REPAIR',
  source_requests: ['W6-AUTOMATION-LIFECYCLE-690', 'W6-AUTOMATION-NATIVE-RETRY-691'],
  authorization: 'Coordinator19:16 explicit frozen689+691 independent review; one runner/minimum10GiB',
  report: 'reviews/w6-lifecycle-3210.md', runs: [], new_groups: 1, bounded_w6_groups: 59,
  selected_w5_green_names: 322, current_whole_dependency_closure_accepted: false, whole_clause_pass: false };
const ledger = join(base, 'runs.jsonl'), existing = read(ledger).trimEnd().split('\n').map(JSON.parse);
const additions = [];
for (const [group, count] of [['689', 10], ['691', 2]]) {
  const root = join(artifacts, 'r3210-lifecycle' + group + '-a'), file = join(root, 'receipt.json');
  const before = read(file).trimEnd(), receipt = JSON.parse(before), candidate = JSON.parse(read(receipt.candidate));
  assert.equal(receipt.exit_code, 0); assert.deepEqual(receipt.counts, { tests: count, pass: count, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(receipt.drift, []); assert.equal(receipt.passing.length, count);
  assert.ok(!existing.some(row => row.run_id === receipt.run_id));
  for (const item of receipt.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtimeMs, item.mtime_ms);
  }
  for (const selected of candidate.files) assert.ok(readFileSync(join(root, selected)).equals(readFileSync(join(receipt.source, selected))));
  receipt.independent_disposition = review.disposition; receipt.review_report = review.report;
  receipt.receipt = file;
  replace(file, before, JSON.stringify(receipt, null, 2));
  additions.push(receipt);
  review.runs.push({ run_id: receipt.run_id, receipt: file, counts: receipt.counts, source: receipt.source,
    files: candidate.files.length, source_bytes: candidate.source_bytes,
    current_drift: candidate.files.filter(selected => !existsSync(join(cwd, selected))
      || !readFileSync(join(cwd, selected)).equals(readFileSync(join(root, selected)))) });
}
const lastRun = read(ledger).trimEnd().split('\n').at(-1);
replace(ledger, lastRun, lastRun + '\n' + additions.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/w6-lifecycle-3210.jsonl'), JSON.stringify(review));
add(join(base, review.report), `# W5 Independent Lifecycle689 And Retry691 Review3210

ACCEPTED_BOUNDED_REPAIR for the three original685 lifecycle followups, with691 native retry supplement. One new bounded W6 repair group58 to59;322 selected W5 names/historical41 first-red assertions31 findings/provider10 unchanged. Coordinator19:16 explicitly dispatched frozen689+691. Goal remains ACTIVE; standalone3150 and broader local/environment obligations remain open.

## Original Relation And Source Review

Read W6 automation-lifecycle-690.md,automation-retry-691.md,both overlay manifests and frozen bundle/test files. Both inherit repair686;691 production bundle equals689. Original686 log0/6 and expanded688 log6/10 remain red. Original six test bodies from function deferred through original EOF are retained in689;only imports and four scenarios were added. Expanded688 test equals689 byte-for-byte.691 retains all ten689 test bodies and appends two retry scenarios. Four Cron/Always-On native manager/runtime files equal frozen686. No W5 native manager edit or production repair.

Frozen bundle lines307-315 assign the exact shared stop Promise before invoking stopOwnedGeneration. Lines318-338 assign lifecyclePending/tail/result before invoking provider callbacks;queued calls check retained startupCleanupErrors before another provider callback. Startup catch stores cleanup errors as an array, preserving Error/undefined/false, and stopOwnedGeneration rethrows the exact single value or ordered aggregate. needsFreshGeneration stages/binds a new pair inside admitted lifecycle work after successful stop or rollback. This source relation supports the selected executed assertions,not a general lifecycle proof.

## Independent Execution

| W5 Run | Exact Selection | Result | Files/Source Bytes |
| --- | --- | --- | --- |
| W5-3210-lifecycle689-a | unchanged689 reentry file |10/10 exit0|569/4203852|
| W5-3210-lifecycle691-a | only two native partial-start retry names |2/2 exit0|569/4207890|

Serial runner2026-10-23T11:23:51.181Z through11:23:53.867Z,darwin arm64 Node22.23.3. Both fail/cancel/skip0 and captured drift=[];tsx cache disabled. Emitted-runtime import closures copied from exact author overlays;external node_modules borrowed read-only. No whole-worktree copy,historical dist rebuild or shared output. Each artifact task and execution checked available space>=10GiB (smallest before-run15973834752 bytes). Original686/688 logs copied byte-equal and original mtimes retained before/after. Selected candidates were rechecked against their source overlays at binding.

689 verifies synchronous start->stop waits the exact startup and synchronous stop->stop shares the same Promise with one callback;cleanup Error/undefined/false survives cached stop/restart;original Bootstrap receives separate cleanup warning;queued start/reload reject failed startup ownership without provider retry. Native Cron/Always-On successful stop/start creates fresh bound managers,old managers reject start as draining,exact fresh public controls publish,and Cron future taskId plus parsed durable tasks JSON survive.691 holds/fails first selected native Cron migration after native AO starts;direct and already queued retries create/publish only a fresh native pair. Original primary cause/error array,selected config/pilotHome/storage/sessionOverrides/catalog/transcript-reader identities survive;fresh Cron creates/lists an owned future task. submit/abort fail if invoked;all managers stop before temporary-home removal.

Author68959/59 and69112/12 are two separate historical runs,not one61-case run. W5 ran10 and2 separately;it did not repeat the ten in691. Already accepted68516/16 and3080 derivative1/1 were neither repeated nor inherited across candidates. No new independent compiler or whole build;author690 focused noEmit remains author evidence only.

## Bounds And Remaining Work

During review current worktree bundle/test drifted beyond frozen689/691;structured report lists exact current differences. This acceptance excludes those later edits. It covers controlled lifecycle providers,native idle AO and future Cron tasks,not active business/model/channel dispatch,physical shutdown,crash recovery,standalone fallback ownership or event drain. Literal original W5-2830 remains unchanged0/1 poststop-list draining refusal;publication683 and686/688 original failures remain preserved. Windows USER_EXCLUDED_NOT_TESTED,never PASS/N/A;constrained Linux and2650 W3-provider/W2 rereview remain pending.3180 remains separately pending W4. No cross-chat message,provider send,commit or deletion.
`);
const queue = join(base, 'coordination-requests.jsonl'), lastQueue = read(queue).trimEnd().split('\n').at(-1);
replace(queue, lastQueue, lastQueue + '\n' + JSON.stringify({ request_id: review.id, status: review.disposition,
  source_requests: review.source_requests, report: review.report, runs: review.runs.map(row => row.run_id),
  authorization: 'Coordinator19:16 frozen689+691', new_groups: 1, bounded_w6_groups: 59,
  current_whole_dependency_closure_accepted: false, cross_chat_message_sent: false, whole_clause_pass: false }));
const changes = join(base, 'changes.jsonl'), lastChange = read(changes).trimEnd().split('\n').at(-1);
replace(changes, lastChange, lastChange + '\n' + JSON.stringify({ id: review.id, production: [], report: review.report,
  independent_counts: [10, 2], new_groups: 1, bounded_w6_groups: 59, selected_w5_green_names: 322, whole_clause_pass: false }));
const update = 'Checkpoint3210: coordinator19:16 dispatched stable689+691;independent frozen68910/10 plus691 new retry2/2 separately exit0/fail-cancel-skip0/drift0. Original6860/6 and6886/10 retained byte+mtime;original six bodies/688-to689 equality/691 first ten/native686 inheritance checked. Tail/shared stop registration,falsy failed ownership/queued refusal,fresh native manager restart and direct/queued partial-start retry accepted bounded. Later current bundle/test drift excluded;685 not rerun/inherited. One W6 group58 to59;322 W5/historical41 reds31 findings/provider10 unchanged.3180 W4 pending;3150 outside named execution;goal ACTIVE. Report reviews/w6-lifecycle-3210.md.';
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(review));
