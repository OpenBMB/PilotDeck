import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1081);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 526);
const receipts = ['fork-input-red', 'fork-input-fixed', 'fork-input-controls'].map((name, index) => {
  const receipt = join(root, name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.counts, { tests: 2, pass: index === 0 ? 0 : 2, fail: index === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []); return { receipt, run };
});
const manifests = receipts.slice(0, 2).map(item => json(item.run.candidate)); assert.deepEqual(manifests[0].files, manifests[1].files);
const differences = manifests[0].files.filter(file => !readFileSync(join(manifests[0].candidate, file)).equals(readFileSync(join(manifests[1].candidate, file))));
assert.deepEqual(differences, ['src/web/server/forkSession.ts']);
const before = read(join(manifests[0].candidate, differences[0])), after = read(join(manifests[1].candidate, differences[0]));
assert.equal(after, before.replace('): Promise<WebForkSessionResult> {\n', '): Promise<WebForkSessionResult> {\n  input = { ...input };\n'));
const report = 'reviews/w6-fork-input-admission-independent-20261025.md';
const evidence = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_FORK_INPUT_ADMISSION', receipts,
  source_comparison: { inputs: manifests[0].files.length, paths_equal: true, differences, sole_delta: 'input = { ...input };' },
  covered: 'Original native fork input-admission independently0/2->2/2 across held source acquisition and source restore. Red acquisition fails complete-original-history check;red restore succeeds under original operation but carries caller replacement source/title/later turn. Fixed both retain original source,cut,title,execution source,original operation twice,parent original prefix and no later turn;caller edits remain untouched and restoreFiles remains disabled. Two selected native controls2/2 preserve carried conversation projection and actual auxiliary file-history/subagent artifacts with retargeted child references.',
  review: 'No blocking finding for exact flat typed-input capture. Snapshot occurs before any await or source acquisition. Declared strings/booleans make shallow spread sufficient in this scope;existing callbacks/provider objects retain their original owner. Sole904-input red/green source delta isolated and original fixture unchanged. This separately supplements prior frozen tool-pair review without rerunning its five assertions.',
  current_limit: 'Fixed/control904-input candidate currently differs only at packages/sdk/src/hook-server.ts,an unrelated owner delta not executed/accepted here. forkSession.ts equals current including pair validation and input capture. Equality of that file does not certify whole current SDK/Gateway closure.',
  limits: 'Native local filesystem and controlled acquisition/restore/execution callbacks,no actual model/remote peer or HTTP business run. No arbitrary nested runtime extensions,getters/proxies,options callback mutation,OS crash or complete STATE/RESOURCE acceptance. Two selected controls from author15;other13 not rerun. Existing generated files were copied only as manifest inputs,no generator/build/install. Author strict0/1336 not independently repeated. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const replace = (file, original, next) => { assert.ok(read(file).includes(original)); patch += '*** Update File: ' + file + '\n@@\n' + original.split('\n').map(line => '-' + line).join('\n') + '\n' + next.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W6 Fork Input Admission Independent Review\n\n' + [evidence.status, evidence.covered, evidence.review, evidence.current_limit, evidence.limits,
  'Three separate receipts;drift[]/author_changed[],author sources/logs/mtime preserved.1084 run rows/527 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', receipts.map(({ receipt, run }) => ({ ...run, receipt, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-W6-FORK-INPUT-ADMISSION-INDEPENDENT-20261025', status: evidence.status, report,
  receipts: receipts.map(item => item.receipt), whole_clause_pass: false, cross_chat_message_sent: false }]);
append('changes.jsonl', [{ id: 'W5-W6-FORK-INPUT-ADMISSION-INDEPENDENT-20261025', report, production: [], independent_runs: 3, runs: 1084, coordination: 527, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 frozen fork input snapshot independently0/2->2/2+native projection/artifact controls2/2;sole904-input red/green delta one spread,author preserved. Current unrelated hook-server delta excluded;prior pair5 not rerun.1084 run rows/527 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
const earlier = join(base, 'reviews/w6-fork-tool-pair-independent-20261025.md'), heading = read(earlier).split('\n')[0];
replace(earlier, heading, heading + '\n\n2026-10-25 separate successor: `w6-fork-input-admission-independent-20261025.md` independently reviews the later one-line input snapshot0/2->2/2 plus projection/artifact2/2. Pair assertions are not rerun or added again;unrelated current hook-server dependency difference remains excluded.');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1084, coordination: 527, receipts: receipts.length, differences }));
