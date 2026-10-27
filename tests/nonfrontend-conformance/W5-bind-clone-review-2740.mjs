import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r1710-frozen648-a'), read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, 7], [0, 10], [0, 2], [0, 2]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const row of run.preserved) {
  assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
  assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime);
}
const relations = [];
for (const [snapshot, file] of [['640', 'tests/nonfrontend-conformance/W6-remediation-onboarding-clone-lock.spec.mjs'],
  ['640', 'ui/server/routes/onboarding.js'], ['645', 'tests/nonfrontend-conformance/W6-remediation-clone-native-close.spec.mjs'],
  ['640', 'tests/nonfrontend-conformance/W6-remediation-workspace.spec.mjs']]) {
  assert.ok(readFileSync(join(artifacts, 'W6/remediation/repair' + snapshot, file)).equals(readFileSync(join(root, file))), file);
  relations.push({ snapshot, file, exact_bytes_equal: true });
}
const entry = { id: 'W5-2740-W6-CLONE-REVIEW', disposition: 'ACCEPTED_BOUNDED_EVIDENCE',
  requests: ['W6-ONBOARDING-CLONE-LOCK-640', 'W6-CLONE-CLOSE-DRAIN-648'],
  report: 'reviews/w6-clone-lock-drain-2740.md', run_id: run.run_id, artifact: run.artifact,
  frozen: run.source, copied_files: run.comparisons.length, counts: [7, 10, 2, 2], retained_relations: relations,
  lock: 'Seven native-file route schedules: transient/persistent handle-close failure, close+unlink failure, successful clone+unlink failure, foreign collision, successful stage publication and clone failure. Original owned lock unlink/handle retry and exact diagnostics preserved; foreign lock never removed, unique stage and HTTP listener cleanup asserted. AST route imports mapped to controlled clone/project modules, real owned filesystem handles closed in finally.',
  drain: 'Ten original helper event-order controls: abort/timeout remain pending after KILL and child error until close; synchronous TERM/KILL close preserves initiating reason, timers/listeners retired; normal success/output/argv/authentication/ENOENT/exact spawn error retained. Two actual owned Node children ignore TERM and close under KILL before Promise rejection;25ms substituted escalation, actual OS close, no git/network.',
  remaining: 'No actual git/SSH process descendants, kill refusal/synchronous kill throws, permanently absent close, native HTTP route-plus-child chain, cross-process namespace replacement/crash, repository side effects or whole onboarding acceptance.',
  preserved: run.preserved,
  failed_history: 'Original6383/4,6426/8,6468/10 and intermediate64316/17,64719/21 preserved bytes/mtime.643 once-listener fixture expectation corrected;647 misplaced SSE guard excluded.648 changes only clone helper from pre-repair projects source; SSE restored by author.',
  current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))).map(({ file }) => file),
  counting: 'Three bounded W6 repair groups48 to51: clone lock cleanup, escalation early-finish and child-error bypass. Native-close and original workspace regression commands corroborate existing groups; no extra groups. W5 selected308/historical41 first reds/31 W5 findings unchanged.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Frozen Clone Review 2740\n\nACCEPTED_BOUNDED_EVIDENCE: separate commands7/7,10/10,2/2,2/2, all normal exit0.\n\n' + entry.lock + '\n\n' + entry.drain + '\n\n' + entry.remaining + '\n\n' + entry.failed_history + '\n\nFour retained byte relations verified, frozen copied files ' + entry.copied_files + ', current drift ' + JSON.stringify(entry.current_drift) + '.\n\n' + entry.counting + '\n\nNo production edit/provider send/git clone/shared dependency change/cross-chat message. Goal active.\n');
const runsFile = join(base, 'runs.jsonl'), before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(runsFile, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.disposition, source_requests: entry.requests,
  report: entry.report, counts: entry.counts, bounded_w6_groups: 51, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, bounded_w6_groups: 51,
  selected_w5_green_names: 308, whole_clause_pass: false });
const update = 'Checkpoint2740: W6 stable648 clone lock and two close-drain defects independently bounded; four separate commands7/10/2/2 exit0, actual owned Node TERM-ignore/KILL/close two scenes, native owned-lock seven modes. Four exact retained relations/five historical red-intermediate logs byte/mtime preserved. Three groups48 to51;W5 greens308/historical41 reds/31 findings unchanged. AST route/probe boundaries, no actual git/SSH/native HTTP or kill-refusal claim. Task2720 remains FIXED_PENDING_REVIEW;goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2740.json'), JSON.stringify({ exit_code: 0, counts: entry.counts, copied_files: entry.copied_files,
  retained_relations: 4, preserved_logs: 5, bounded_w6_groups: 51, selected_w5_green_names: 308, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ counts: entry.counts, groups: 51, files: entry.copied_files }));
