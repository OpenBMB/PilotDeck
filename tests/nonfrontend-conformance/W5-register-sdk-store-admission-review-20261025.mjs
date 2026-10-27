import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1023); assert.equal(rows('coordination-requests.jsonl').length, 492);
const executions = ['red', 'fixed', 'controls', 'versions'].map(name => {
  const receipt = join(artifacts, 'sdk-store-' + name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.equal(run.exit_code, name === 'red' ? 1 : 0);
  assert.deepEqual(run.current_drift, name === 'red' ? ['packages/sdk/src/session-store.ts'] : []);
  for (const item of run.preserved) {
    assert.equal(statSync(item.file).size, item.size); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms);
  }
  return { ...run, receipt };
});
const [red, fixed, controls, versions] = executions;
const files = json(red.candidate).files, fixedFiles = json(fixed.candidate).files;
assert.deepEqual(files, fixedFiles);
const delta = files.filter(file => !readFileSync(join(red.cwd, file)).equals(readFileSync(join(fixed.cwd, file))));
assert.deepEqual(delta, ['packages/sdk/src/session-store.ts']);
assert.deepEqual([red.counts.pass, red.counts.fail, fixed.counts.pass, controls.counts.pass, versions.counts.pass], [0, 2, 2, 1, 3]);
const report = 'reviews/w6-sdk-store-admission-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_SDK_MIRROR_ADMISSION_AND_VERSION_REFUSAL', executions, delta,
  covered: 'Identical held-first-write adapter/file fixtures independently0/2->2/2. Original adapter retains first entry but consumes later-mutated second payload/late-added UUID;original File mirror keeps original path but rereads later caller key and rejects SESSION_STORE_INVALID. Fixed append snapshots entries before queue;File also copies normalized key for path/read/write. Original UUID/payload/order remain after two writes,late key empty,caller edits retained. Adapter append-delete linkage selected1/1;26 resource/Query controls not rerun. Separate schema1 version refusal3/3 includes12 import-version/mode,12 persisted load/append/export and8 host adapter refusals,original saved bytes/host objects retained,no invalid write,and explicit schema1 restore recovery.',
  source_review: 'Sole production delta session-store.ts adds admitted structuredClone and normalized File key before serialized await. Existing queue and validator continue owning writes. readSnapshot validates schemaVersion===1 before merge/write;export/load clone results. This does not add migration,change native Gateway facts or promote mirror into transcript authority. Finite unsupported versions absent/0/2/string1 are synthetic probes,not released historical versions.',
  boundaries: 'Private File write entry is gated while real native read/write persists;adapter uses original host write barrier. No cross-instance/process writer guarantee,fsync/power loss,arbitrary getters/proxies/clone failures,all malformed entries,remote durability or whole SDK lifecycle/type acceptance. Strict0/311 is author provenance,not independently rerun. Current fixed/control/version captured inputs equal workspace at execution. Earlier SDK historical closures after this store delta are not automatically current. Native mirror fact-isolation report newly located remains separate pending independent execution;its setup failure retained. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 SDK Mirror Admission Independent Review\n\n' + [result.status, result.covered, result.source_review, result.boundaries,
  'Four separate receipts,45/45/46/45 captured files;193 author preservation entries retained.1027 runs/493 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false. No production/W6 edit,cross-chat send,provider/channel effect,build/install or broad suite.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + executions.map(run => JSON.stringify({ ...run, review_report: report })).join('\n'));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-W6-SDK-STORE-ADMISSION-INDEPENDENT-20261025', status: result.status,
  report, admission: '0/2->2/2', selected_order_control: '1/1', version_refusal: '3/3', other_controls_rerun: 0, whole_clause_pass: false, cross_chat_message_sent: false }));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 SDK mirror admission independently0/2->2/2,selected append-delete1/1,version refusal3/3. Sole session-store delta,current fixed inputs equal;26 controls not rerun.1027 runs/493 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1027, coordination: 493, captured: executions.map(run => run.source_files), preserved: executions.reduce((sum, run) => sum + run.preserved.length, 0), delta }));
