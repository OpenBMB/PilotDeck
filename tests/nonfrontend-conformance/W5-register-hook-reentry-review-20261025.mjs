import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1084);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 527);
const receipts = ['sdk-hook-reentry-red', 'sdk-hook-reentry-fixed', 'sdk-hook-reentry-controls'].map((name, index) => {
  const receipt = join(root, name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.counts, { tests: index === 2 ? 6 : 2, pass: index === 0 ? 0 : index === 1 ? 2 : 6, fail: index === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  if (index > 0) assert.deepEqual(run.current_drift, []); return { receipt, run };
});
const manifests = receipts.slice(0, 2).map(item => json(item.run.candidate)); assert.deepEqual(manifests[0].files, manifests[1].files);
const differences = manifests[0].files.filter(file => !readFileSync(join(manifests[0].candidate, file)).equals(readFileSync(join(manifests[1].candidate, file))));
assert.deepEqual(differences, ['packages/sdk/src/hook-server.ts']);
const report = 'reviews/w6-sdk-hook-close-reentry-independent-20261025.md';
const evidence = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SDK_HOOK_CLOSE_REENTRY_REPAIR', receipts,
  source_comparison: { inputs: manifests[0].files.length, manifest_paths_equal: true, differences },
  covered: 'Exact unchanged native HTTP abort-listener fixtures independently0/2->2/2. Predecessor reentrant close returns different Promise;reentrant start settles before callback release and returns same retired token. Fixed close publishes original shared completion before abort listeners,so reentrant close shares exact Promise and start stays pending until original callback completion,then returns distinct token/live native listener. Original callback executes/settles once. Six unchanged controls independently6/6 preserve disconnect/timeout original callback drain across success/rejection,timeout response with callback retained,and synchronous callback throw releasing parent abort listener.',
  review: 'No blocking finding in exact ordering delta. closing admission remains synchronous. Promise.resolve().then defers abort dispatch until closePromise publication,preventing listener reentry from seeing absent close ownership. Existing start waits closePromise;original requestTasks/callbackTasks remain drain owners. No new public type or callback policy. Same red/green manifest and fixture;sole production delta hook-server.ts. Fixed/control inputs current-equal at execution.',
  limits: 'Controlled callback release and native localhost HTTP only,no default Gateway HookRuntime integration,AgentLoop/model/remote effects. Tests use20ms pending observation beside explicit callback gates. Never-settling callback can retain close/start indefinitely;self-await,all startup/close failure schedules,arbitrary reentrant mutation and full lifecycle not proved. Author strict0/311 not independently repeated. Earlier installed SDK remains historical,no rebuild/install. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W6 SDK Hook Close Reentry Independent Review\n\n' + [evidence.status, evidence.covered, evidence.review, evidence.limits,
  'Three separate frozen receipts;drift[]/author_changed[],author sources/logs/mtime preserved.1087 run rows/528 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', receipts.map(({ receipt, run }) => ({ ...run, receipt, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-W6-SDK-HOOK-CLOSE-REENTRY-INDEPENDENT-20261025', status: evidence.status, report,
  receipts: receipts.map(item => item.receipt), whole_clause_pass: false, cross_chat_message_sent: false }]);
append('changes.jsonl', [{ id: 'W5-W6-SDK-HOOK-CLOSE-REENTRY-INDEPENDENT-20261025', report, production: [], independent_runs: 3, runs: 1087, coordination: 528, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 SDK hook abort-listener close/start reentry independently0/2->2/2+drain/timeout/sync-throw controls6/6;sole hook-server close-publication delta,fixed inputs current-equal,author preserved.1087 run rows/528 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1087, coordination: 528, receipts: receipts.length, differences }));
