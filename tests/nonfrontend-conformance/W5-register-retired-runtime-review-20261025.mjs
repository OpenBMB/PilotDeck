import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 971); assert.equal(rows('coordination-requests.jsonl').length, 458);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-retired-runtime-failure-independent-20261025/receipt.json';
const result = json(receipt); assert.deepEqual(result.author_changed, []);
assert.deepEqual(result.delta, ['src/cli/ProjectRuntimeRegistry.ts']); assert.equal(result.executions.length, 2);
for (const [index, run] of result.executions.entries()) {
  assert.equal(run.exit_code, index === 0 ? 1 : 0); assert.equal(run.counts.pass, index === 0 ? 1 : 3);
  assert.equal(run.counts.fail, index === 0 ? 2 : 0); assert.deepEqual(run.drift, []);
  assert.equal(run.source_files, 900); assert.equal(run.current_drift.length, 6);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
}
for (const item of result.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); }
const report = 'reviews/w6-retired-runtime-failure-independent-20261025.md';
const review = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_HISTORICAL_REPAIR', receipt, ...result,
  covered: 'Unchanged actual local Gateway original fixture independently reproduces red1/3 then fixed3/3. Retired provider cleanup rejects before shutdown or while earlier shutdown stages run. Fixed shutdown rejects with exact original retirement cleanup Error;repeated close retains same rejection,late Registry resolve refuses,new generation disposes once,and failed old generation remains retired. Success control releases both generations. Red failures are product assertions expecting shutdown refusal but observing success;no fixture correction. Only Registry source differs red/fixed.',
  current_scope: 'Both900-file candidates differ from current workspace at6 named inputs including Registry/createLocalGateway/runtime refresh/session bundle and two unrelated control fixtures. Historical repair only;no current whole closure acceptance. Mjs exact frozen runtime fixture needs no new TS check. Existing13/13 focused controls and mixed30/36 versus baseline30/36 are preserved provenance,not rerun or full-suite PASS.',
  whole_clause_pass: false, local_exhaustion_proven: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(review, null, 2));
add(join(base, report), '# W5 Retired Runtime Failure Independent Review\n\n' + [review.covered, review.current_scope,
  result.boundary, 'Original ' + result.preserved.length + ' files/provenance entries size/mtime unchanged. No production/W6 edits,provider business call,external effect,build/install,subagent or cross-chat send.',
  '973 run rows/459 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven. Windows USER_EXCLUDED_NOT_TESTED.'].join('\n\n') + '\n');
append('runs.jsonl', result.executions.map(run => ({ ...run, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-W6-RETIRED-RUNTIME-FAILURE-INDEPENDENT-20261025', report,
  receipt, status: review.status, cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 retired runtime failure independently red1/3->fixed3/3,unchanged fixture/only Registry delta,900 inputs each,6 current differences;historical repair scope,13 controls and mixed30/36 not rerun.973 runs/459 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 973, coordination: 459, historical_red: '1/3', historical_fixed: '3/3', preserved_entries: result.preserved.length }));
