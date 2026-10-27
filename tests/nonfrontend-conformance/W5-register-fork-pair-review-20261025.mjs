import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1076);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 524);
const receipts = ['fork-tool-pair-red', 'fork-tool-pair-fixed', 'fork-tool-pair-controls'].map((name, index) => {
  const receipt = join(root, name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.counts, { tests: index === 2 ? 2 : 3, pass: index === 0 ? 0 : index === 1 ? 3 : 2, fail: index === 0 ? 3 : 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  return { receipt, run };
});
const manifests = receipts.slice(0, 2).map(item => json(item.run.candidate));
assert.deepEqual(manifests[0].files, manifests[1].files);
const differences = manifests[0].files.filter(file => !readFileSync(join(manifests[0].candidate, file)).equals(readFileSync(join(manifests[1].candidate, file))));
assert.deepEqual(differences, ['src/web/server/forkSession.ts']);
const originalFixture = 'tests/nonfrontend-conformance/W6-fork-tool-pair.spec.mjs';
assert.ok(readFileSync(join(manifests[0].candidate, originalFixture)).equals(readFileSync(join(manifests[1].candidate, originalFixture))));
const report = 'reviews/w6-fork-tool-pair-independent-20261025.md';
const evidence = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_FORK_TOOL_PAIR_REPAIR', receipts,
  source_comparison: { manifest_paths_equal: true, inputs: manifests[0].files.length, differences, original_fixture_equal: true },
  covered: 'Independent exact predecessor0/3->fixed3/3. Original two-call assistant cut,first-only result cut and partial compact snapshot now raise fork_incomplete_tool_batch without child/source change. Reused-ID ordered controls2/2 reject a later incomplete call even after old same-ID completion and reject orphan result;complete repeated-ID history still forks. Original native writer/reader/replay/fork code executes,local filesystem only.',
  review: 'No blocking finding within the exact three pair-refusal assertions and two ordering controls. Existing replay/collectors retain original conversation authority. Pending IDs tracked in message order;new batch with unfinished prior calls,orphan results and remaining calls refuse before new target allocation/operation preparation/resource clone. Existing outer finally owns source/target disposal. Counterfactual predecessor retains identical879-file path set and identical original fixture;sole source difference forkSession.ts isolates pair admission.',
  current_limit: 'All three captured closures currently differ only at src/web/server/forkSession.ts. Exact frozen fixed-to-current difference is input = { ...input }; before original acquisition. Pair block remains byte-equal but this later owner input-capture delta is not independently executed here;no current full-closure acceptance. W6/production files not edited.',
  limits: 'Selected only two new order controls from author12;ten older controls not repeated. No active HTTP model/tool fixture,generated protocol copy/generation,SDK build/install,remote effect,full malformed/duplicate block validation,physical resource/state restoration or all fork semantics. Author strict0/1336 not independently rerun. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  author_preserved: true, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W6 Fork Tool Pair Independent Review\n\n' + [evidence.status, evidence.covered, evidence.review, evidence.current_limit, evidence.limits,
  'Three separate independent receipts retain author bytes/ns metadata provenance without change;drift[]/author_changed[].1079 run rows/525 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', receipts.map(({ receipt, run }) => ({ ...run, receipt, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-W6-FORK-TOOL-PAIR-INDEPENDENT-20261025', status: evidence.status, report,
  receipts: receipts.map(item => item.receipt), whole_clause_pass: false, cross_chat_message_sent: false }]);
append('changes.jsonl', [{ id: 'W5-W6-FORK-TOOL-PAIR-INDEPENDENT-20261025', report, production: [], independent_runs: 3, runs: 1079, coordination: 525, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 frozen fork tool-pair independently0/3->3/3+ordered reused-ID controls2/2;sole879-input predecessor delta forkSession.ts,author preserved. Current input-snapshot one-line delta excluded;no HTTP/old10 controls/build rerun.1079 run rows/525 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1079, coordination: 525, receipts: receipts.length, differences }));
