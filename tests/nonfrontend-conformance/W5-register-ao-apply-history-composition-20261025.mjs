import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-apply-history-composition-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1031); assert.equal(rows('coordination-requests.jsonl').length, 495);
const run = json(join(dir, 'receipt.json')), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of files) assert.ok(readFileSync(join(dir, file)).equals(readFileSync(join(root, file))));
const report = 'reviews/ao-apply-history-composition-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_APPLY_QUEUE_HISTORY_SINK_COMPOSITION_CHARACTERIZATION', run: { ...run, receipt: join(dir, 'receipt.json') }, focused_types: types,
  captured_inputs: files.length,
  covered: 'Actual DiscoveryPlanService queueCycleApply delegates its exact cycle-apply/queued event to actual AlwaysOnRunHistoryService.appendRunEvent. Native sink returns null because kind is outside plan/cron,with no append. Caller still receives executionToken and applying cycle;fresh native cycle applying,linked plan unchanged,original compatible history bytes/ns mtime unchanged. Cold public list shows only preexisting compatible event;detail(token) NOT_FOUND without log reader. Explicit queue retry INVALID_STATE and no new event/index write. result_unknown finalization returns result_unknown while linked plan completed/history unchanged;no Gateway apply/business effect.',
  source: 'DiscoveryPlanService.queueCycleApplyInternal awaits sink but does not inspect returned unknown/null. History normalizeRunEvent rejects unsupported kind before mkdir/append. Native backend wrappers inspected read-only bind appendAlwaysOnRunEvent to that HistoryService method. Earlier lifecycle queue cases record event in array;native-history-consumer tested Runtime schema/outcome and partial JSONL,not this actual event-kind producer/sink composition. No duplication of those claims.',
  source_anchors: ['src/always-on/web/DiscoveryPlanService.ts:495', 'src/always-on/web/AlwaysOnRunHistoryService.ts:23', 'src/always-on/web/AlwaysOnRunHistoryService.ts:582', 'ui/server/discovery-plans.js:47', 'ui/server/services/always-on-run-history.js:16'],
  interpretation: 'Exact local producer/sink mismatch now observed. Owner must define supported apply event representation and whether queue needs an acknowledged history record. No new receipt/transaction policy invented,no canonical defect/production repair assigned. A returned execution token is not proof this sink durably accepted its event.',
  limits: 'Service-to-service backend injection,not full UI route execution or Gateway.alwaysOnApply. No provider/channel/model,workspace apply/disposal,process/crash/power-loss,retention/watermarks or complete history acceptance. One native project/local filesystem;Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Apply Queue And Native History Sink\n\n' + [result.status,result.covered,result.source,result.interpretation,result.limits,
  '1/1 strict0/213;16 captured inputs current-equal.1032 runs/496 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner/UI edit or execution,cross-chat send or external effect.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + JSON.stringify({ ...result.run, focused_types: types, review_report: report }));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-APPLY-HISTORY-COMPOSITION-20261025', status: result.status, report,
  owner_disposition: 'APPLY_EVENT_KIND_AND_SINK_ACK_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-02/BEHAVIOR', 'always-on/UNI-05/BOUNDARY', 'always-on/UNI-06/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_apply_history_composition_20261025 = { report, receipt: result.run.receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 5);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native queue/history composition1/1 strict0/213:cycle-apply event gets null from actual history sink,queue returns token/applying,no history append;detail NOT_FOUND.1032 runs/496 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1032, coordination: 496, captured_inputs: files.length, linked }));
