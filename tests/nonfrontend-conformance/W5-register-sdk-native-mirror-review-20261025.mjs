import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025/sdk-native-mirror';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1027); assert.equal(rows('coordination-requests.jsonl').length, 493);
const receipt = join(dir, 'receipt.json'), run = json(receipt), evidence = json(join(dir, 'runtime/evidence.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.current_drift, []); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(run.source_files, 887); assert.equal(run.external_input.bytes_equal_after, true);
for (const item of run.preserved) { assert.equal(statSync(item.file).size, item.size); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); }
const prior = json(join(root, 'docs/plan/nonfrontend-conformance/W6/remediation/session-selected-migration-failure-20261025.json'));
assert.equal(evidence.originalToolReceipt, prior.migration.toolReceipt);
assert.deepEqual(evidence.originalTurnReceipts, [prior.migration.turnReceipt, prior.recovery.followupReceipt]);
assert.equal(evidence.entries, 47); assert.equal(evidence.toolResults, 1); assert.equal(evidence.turnResults, 2);
const report = 'reviews/w6-sdk-native-mirror-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_SAVED_NATIVE_FACT_MIRROR_ISOLATION', receipt, run, evidence,
  original_receipt_correspondence: { tool: prior.migration.toolReceipt, turns: [prior.migration.turnReceipt, prior.recovery.followupReceipt] },
  covered: 'Exact frozen fixture independently1/1,887 captured files current-equal. Original saved native source,author frozen source and independent frozen input remain byte-equal47 entries. Tool receipt and both successful turn receipts equal original migration/graceful-followup evidence. Actual current local Gateway/embedded SDK messages6/exportTranscript and durable complete entity records remain unchanged after File mirror replace,append/export-object mutation and delete. Native bytes/facts remain identical and no read writer lock appears;client close preserves original history.893 author/input/log/receipt metadata entries unchanged.',
  limits: 'Suffix reuses saved facts;does not submit a new SDK business turn or prove crash/no-replay,permission/context continuation,installed package,remote provider/channel outcomes or all schema/retention/watermark profiles. Earlier original turn and separate-process graceful followup keep their own evidence boundaries. Source current-equality is selected frozen closure,not all repository/build acceptance. Author setup-error before child execution retained/excluded;no production delta. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Saved Native Fact Mirror Isolation Independent Review\n\n' + [result.status, result.covered, result.limits,
  '1028 runs/494 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/W6 edit,cross-chat send,provider/channel action,build/install or broader suite.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + JSON.stringify({ ...run, receipt, review_report: report }));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-W6-SDK-NATIVE-MIRROR-INDEPENDENT-20261025', status: result.status,
  report, receipt, original_entries: 47, new_sdk_business_turns: 0, crash_proof: false, whole_clause_pass: false, cross_chat_message_sent: false }));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 saved-native mirror isolation independently1/1:47 exact original facts,1 tool/2 turn receipts retained across mirror replace/append/delete;887 current-equal inputs,893 preservation entries. No new business turn/crash proof.1028 runs/494 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1028, coordination: 494, captured_inputs: 887, preserved: run.preserved.length, original_entries: 47 }));
