import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-report-query-admission-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1038); assert.equal(rows('coordination-requests.jsonl').length, 502);
const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0); assert.equal(files.length, 15);
for (const file of files) assert.ok(readFileSync(join(dir, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-report-query-admission-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_PUBLIC_REPORT_QUERY_SCHEMA_AND_NULLISH_REFUSAL_BOUNDARIES', run: { ...run, receipt }, focused_types: types, captured_inputs: files.length,
  covered: 'Actual DiscoveryPlanService.readReport returns original Markdown for each future-schema999,future-status and missing-status index,while native DiscoveryPlanStore.readIndex refuses each. Index/report bytes/ns mtime remain exact. Separate controlled readFile undefined/null at index and body each reject with exact original nullish value,one read attempt each. Restore native method and explicit public retry returns original content;bytes/ns mtime retained,session/activity/event effects0.',
  source: 'readReport at589 calls readRawPlanRecord at275,which only requires plans array and exact id;it does not invoke native schema/status admission. Explicit/inferred content uses readPlanBody at263. Both catch paths use optional code access and rethrow non-ENOENT unchanged,unlike native EventStore nullish catch characterized separately. This is concrete service query composition,not full HTTP/UI route execution.',
  distinction: 'Existing ao-query-schema2/2 covers readStore/overview future normalization;old plan-service/report and lifecycle cover valid inferred/explicit/missing,malformed JSON and EISDIR. Those are reused separately,not rerun. New two named cases add readReport future admission and four finite nullish read locations/reasons;branch observations are not extra named-test counts.',
  limits: 'Local native files plus controlled read refusal. No OS nullish error,foreign path/authorization claim,Gateway route/wire,concurrent report/index snapshot,crash recovery,all future compatibility or complete durable query acceptance. Owner must reconcile raw report compatibility with native admission;no new canonical defect or production repair. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Report Query Admission And Refusal\n\n' + [result.status, result.covered, result.source, result.distinction, result.limits,
  '2/2 strict0/212;15 captured inputs current-equal.1039 runs/503 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
for (const [name, row] of [
  ['runs.jsonl', { ...run, receipt, focused_types: types, review_report: report }],
  ['coordination-requests.jsonl', { request_id: 'W5-AO-REPORT-QUERY-ADMISSION-20261025', status: result.status, report,
    owner_disposition: 'RAW_REPORT_SCHEMA_COMPATIBILITY_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/PROJECTION/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR', 'always-on/TYPES/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_report_query_admission_20261025 = { report, receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO public report2/2 strict0/212:future schema/status and missing status bypass native admission;index/body nullish refusal preserved,explicit recovery and bytes/ns mtime stable.1039 runs/503 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1039, coordination: 503, captured_inputs: files.length, linked }));
