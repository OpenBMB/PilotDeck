import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-history-merge-refusal-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1032); assert.equal(rows('coordination-requests.jsonl').length, 496);
const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of files) assert.ok(readFileSync(join(dir, file)).equals(readFileSync(join(root, file))));
const report = 'reviews/ao-history-merge-refusal-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_HISTORY_MERGE_UNKNOWN_AND_QUERY_REFUSAL_CHARACTERIZATION', run: { ...run, receipt }, focused_types: types, captured_inputs: files.length,
  covered: 'Actual HistoryService append/read:two identical completed events produce one run record but duplicate terminal output. Appending older-timestamp queued changes status back to queued while prior finishedAt/output remain. Appending unknown hides run from list only;detail remains available with unknown and previous finishedAt/output. Four durable lines retained,queries do not rewrite bytes/ns mtime. Separate native directory obstruction makes list/detail reject EISDIR before log fallback;controlled read rejection undefined remains exact for both. Restoring original file/method explicitly recovers list/detail;original bytes/ns mtime preserved,refusal log reads0.',
  source: 'readRecords merges same runId by physical line order,not timestamp/terminal transition guard. mergeRunEvent concatenates output and retains prior finishedAt when later field absent;no eventId/dedup receipt exists. getRunHistory filters unknown while detail does not. readRecords returns empty only on ENOENT and propagates all other reasons. These source boundaries explain the observed outcomes without defining owner freshness/idempotency policy.',
  distinction: 'Earlier native-history consumer covers incompatible Runtime schema and partial-line loss;input query covers options mutation. This group adds exact same-run duplicate/out-of-order/unknown merge and native EISDIR/non-Error query refusal. No earlier tests rerun,no count of reason branches as unique named cases.',
  limits: 'One native local project and actual service methods. No Gateway retry,provider effect,real transport reordering,concurrent append/power loss,crash recovery,all malformed JSON or durable complete-source/retention acceptance. Query refusal safety is bounded to list/detail and two causes;merge observations are characterization,not domain safety acceptance. No new canonical defect or production repair. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Native History Merge And Read Refusal\n\n' + [result.status,result.covered,result.source,result.distinction,result.limits,
  `2/2 strict0/208;${files.length} captured inputs current-equal.1033 runs/497 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.`
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + JSON.stringify({ ...run, receipt, focused_types: types, review_report: report }));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-HISTORY-MERGE-REFUSAL-20261025', status: result.status, report,
  owner_disposition: 'EVENT_ORDER_DUPLICATE_OUTPUT_AND_UNKNOWN_QUERY_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/PROJECTION/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR', 'always-on/UNI-06/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_history_merge_refusal_20261025 = { report, receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO history2/2 strict0/208:duplicate terminal repeats output,older queued regresses status,unknown list/detail differ;native EISDIR and exact undefined propagate,explicit retry preserves bytes/ns mtime.1033 runs/497 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1033, coordination: 497, captured_inputs: files.length, linked }));
