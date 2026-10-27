import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-event-query-order-refusal-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1034); assert.equal(rows('coordination-requests.jsonl').length, 498);
const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0); assert.equal(files.length, 12);
for (const file of files) assert.ok(readFileSync(join(dir, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-event-query-order-refusal-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_EVENT_QUERY_OFFSET_ORDER_DUPLICATE_AND_NULLISH_REFUSAL', run: { ...run, receipt }, focused_types: types, captured_inputs: files.length,
  covered: 'Native append accepts event at12:00+09:00(03:00Z) and two identical eventIds at04:00Z. Cold read sorts timestamp strings so older-offset precedes both newer events;limit1 returns older instant. since03:30Z filters by actual instant and returns newer;since04:00Z inclusively retains both duplicates. Native directory obstruction propagates EISDIR;controlled read Error retains identity,but undefined and null each become TypeError reading code. Restoring original read method explicitly recovers original event. Both cases preserve exact bytes/ns mtime;no query rewrite.',
  source: 'AlwaysOnEventStore.ts:42-50 parses since with Date.parse then sorts descending timestamp.localeCompare before limit. isPhaseEvent accepts any finite Date.parse timestamp,not only canonical UTC. appendEvent/readEvents have no eventId dedup. catch at20-22 logs with optional access but then dereferences err.code without null guard,explaining replacement. Scoped src/always-on,src/cli,src/gateway search found readEvents definition only. Normal Runtime producer UTC timestamps do not imply actual producer offset-order failure.',
  distinction: 'Existing0503 cases cover UTC order,since boundary,limit and malformed/schema records;4490 and public-partial-event cover partial-line loss. They are reused separately,not rerun. This adds offset-instant versus string order,duplicate eventId and read refusal identity,not new event framing/receipt policy.',
  limits: 'Concrete native public storage methods only;no production Runtime/Gateway readEvents caller established,no actual transport reordering,OS nullish rejection,concurrent append,crash recovery or durable source/retention/watermark acceptance. Owner must decide canonical timestamp admission/ordering,duplicate semantics and nullish refusal disposition. No new canonical defect or production repair. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Native Event Query Order And Refusal\n\n' + [result.status, result.covered, result.source, result.distinction, result.limits,
  '2/2 strict0/209;12 captured inputs current-equal.1035 runs/499 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
for (const [name, row] of [
  ['runs.jsonl', { ...run, receipt, focused_types: types, review_report: report }],
  ['coordination-requests.jsonl', { request_id: 'W5-AO-EVENT-QUERY-ORDER-REFUSAL-20261025', status: result.status, report,
    owner_disposition: 'EVENT_TIMESTAMP_DUPLICATE_AND_NULLISH_REFUSAL_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/PROJECTION/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR', 'always-on/UNI-06/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_event_query_order_refusal_20261025 = { report, receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native event query2/2 strict0/209:offset string order selects older instant with limit1,since uses actual time,duplicate ids retained;EISDIR/Error preserved,nullish refusal becomes TypeError;explicit cold recovery bytes/ns mtime stable.1035 runs/499 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1035, coordination: 499, captured_inputs: files.length, linked }));
