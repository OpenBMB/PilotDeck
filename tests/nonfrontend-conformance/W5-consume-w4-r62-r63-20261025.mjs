import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const reviewBase = join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const runCount = rows('runs.jsonl').length, queueCount = rows('coordination-requests.jsonl').length;
assert.equal(runCount, 996); assert.equal(queueCount, 474);
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const configs = [
  { name: 'cron-gateway-trace-review-0425', requests: ['W5-CRON-GATEWAY-PROCESS-CAS-20261025', 'W5-CRON-TRACE-ENABLED-QUERY-20261025'] },
  { name: 'cron-gateway-claim-fence-review-0455', requests: ['W5-CRON-GATEWAY-PROCESS-CLAIM-20261025', 'W5-CRON-GATEWAY-STALE-SNAPSHOT-20261025'] },
];
const production = ['src/cron/storage/CronStoreLock.ts', 'src/cron/storage/CronTaskStore.ts',
  'src/cron/storage/CronTaskExecutionLock.ts', 'src/cron/runtime/CronRuntime.ts',
  'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronScheduler.ts', 'src/cron/runtime/CronFire.ts'];
const evidence = [];
let matchedInputs = 0;
for (const config of configs) {
  const review = join(reviewBase, config.name + '.json'), source = json(review);
  assert.equal(source.status, 'INDEPENDENTLY_VERIFIED_TWO_BOUNDED_GROUPS');
  assert.deepEqual(source.blocking_findings, []);
  const runs = source.separate_runs.map(run => {
    const receipt = join(dirname(run.cwd), 'receipt.json');
    assert.deepEqual(json(receipt), run);
    assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
    assert.equal(run.exit_code, 0); assert.deepEqual(run.captured_drift, []);
    const manifest = json(join(dirname(run.cwd), 'candidate.json'));
    const author = json(join(run.author, 'candidate.json'));
    assert.deepEqual(manifest.files, author.files); assert.equal(manifest.files.length, 783);
    for (const file of manifest.files) {
      assert.ok(readFileSync(join(run.cwd, file)).equals(readFileSync(join(run.author, file))), file);
      matchedInputs++;
    }
    const currentOwnerDifferences = production.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(run.cwd, file))));
    assert.deepEqual(currentOwnerDifferences, []);
    const authorReceipt = json(join(run.author, 'receipt.json'));
    assert.deepEqual(run.counts, authorReceipt.counts);
    assert.ok(read(run.log).includes(run.passing[0]));
    return { id: run.id, author_run: run.author_run, receipt, counts: run.counts, command: run.command,
      cwd: run.cwd, log: run.log, started: run.started, ended: run.ended,
      candidate_files: manifest.files.length, current_selected_cron_owner_differences: currentOwnerDifferences };
  });
  const preservationChanges = [];
  for (const item of source.preservation) {
    const stat = statSync(item.source);
    if (!readFileSync(item.source).equals(readFileSync(item.copy)) || stat.size !== item.size || stat.mtimeMs !== item.mtime_ms) {
      preservationChanges.push(item.source);
    }
  }
  assert.deepEqual(preservationChanges, []);
  evidence.push({ review, report: join(reviewBase, config.name + '.md'), status: source.status, runs,
    preserved_entries: source.preservation.length, preservation_changes: preservationChanges,
    provenance_limit: source.provenance_limit ?? source.reused_prefix_scope,
    fence_discrimination_limit: source.fence_discrimination_limit });
}

const report = 'reviews/w4-r62-r63-consumed-20261025.md';
const reconciliationReport = 'reviews/automation-native-persistence-reconciliation-20261025.md';
const result = { status: 'INDEPENDENT_EXACT_BOUNDED_RECEIPTS_CONSUMED', evidence,
  selected_author_inputs_matched: matchedInputs, current_selected_cron_owner_files: production,
  requirement: 'Multiple independent Gateway/process writers sharing pilotHome/project; expectedRevision must prevent cross-process overwrite.',
  cas: 'R62 Gateway CAS: both processes read revision0; loser waits while winner owns native root lock; winner updated=true, loser conflict; public and cold revision1 retain winner, history0/submits0, both children exit0.',
  claim: 'R63 claim: original native Scheduler/Fire and separate task execution lock admit one controlled submit; losing Gateway shuts down while winner remains active; one completed history record and both children exit0.',
  fence: 'R63 fence: public revision0 edit commits revision1 before stale Scheduler enters execution lock; stale snapshot refuses, submits/history0. Edit changes both revision and nextRunAt, so revision-only necessity is not isolated.',
  trace: 'R62 trace: durable label with records0/unavailable and explicit history/producer-coverage reasons; native task remains persisted. This accepts gap characterization, not durable domain observation completeness.',
  limits: 'Same-host local filesystem and upgraded native writers. Local public facade per OS child, controlled terminal events; no HTTP/WebSocket, original model/channel effect, physical timer, cross-host/network filesystem, mixed old writers, power-loss or whole current dependency closure acceptance. AO multiwriter contract remains separate. R63 AgentSessionRuntimeBundle metadata delta is explicitly excluded from Cron acceptance. Original3550 and fixture reds retained;author types provenance only. Windows USER_EXCLUDED_NOT_TESTED;Linux not independently tested.',
  behavior_runs_added: 0, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };

const sourcePaths = ['src/cli/createLocalGateway.ts', 'src/session/events/SessionEntitySource.ts',
  'src/composition/entityQuery.ts', 'src/agent/runtime/observation/TraceStore.ts'];
const sources = sourcePaths.map(path => {
  const file = join(root, path), stat = statSync(file);
  return { path, size: stat.size, mtime_ms: stat.mtimeMs };
});
assert.ok(read(join(root, sourcePaths[0])).includes('return [source, entityStore.source(scope)'));
assert.ok(read(join(root, sourcePaths[1])).includes('"session_cursor_anchor_missing"'));
assert.ok(read(join(root, sourcePaths[3])).includes('type Watermark ='));
const ids = ['cron', 'always-on'].flatMap(module => ['ENTITY', 'PERSIST'].flatMap(facet =>
  ['INVENTORY', 'BEHAVIOR', 'BOUNDARY'].map(kind => module + '/' + facet + '/' + kind)));
const clauses = rows('clauses.jsonl').filter(row => ids.includes(row.subrequirement_id));
assert.equal(clauses.length, 12);
const suffixReports = ['session-selected-format-resume', 'gateway-native-source-watermark', 'native-projection-fork']
  .map(key => 'reviews/w6-' + key + '-independent-20261025.json');
for (const file of suffixReports) {
  const value = json(join(base, file)); assert.equal(value.whole_clause_pass, false);
  assert.deepEqual(value.lineage.production_delta, []); assert.equal(value.lineage.repeated_prefix_new_coverage, 0);
}
const reconciliation = { status: 'EXACT_DOMAIN_REQUIREMENTS_RECONCILED_WITH_SESSION_ONLY_SUFFIXES', sources,
  requirement_rows: clauses.map(row => ({ subrequirement_id: row.subrequirement_id, requirement: row.requirement })),
  session_reports: suffixReports, independent_cron_report: report,
  conclusion: 'Session version-envelope upgrade, anchored pages and projection/fork evidence do not close native Cron/AO entity or persistence obligations. Default Gateway resolver still supplies Session, live store, optional trace and model stats;Session entity types omit cron.task/cron.run/always-on.phase. createEntityQuery selects one source and preserves its completeness.',
  watermark_boundary: 'Session source has anchored sequence/entryId bounds;trace has retained per-producer through/count/first/last bounds and history-loss detection. Do not claim all watermarks absent. Neither demonstrates an authoritative Cron/AO domain commit watermark or durable native domain replay.',
  remaining: [
    'Native Cron/AO producer-to-durable-source-to-query completeness, retention and domain source-watermark contract/implementation;owners W5 domain/W6 query and persistence assembly.',
    'Domain schema migration and effect-replay refusal are evaluated by existing Cron/AO evidence,not current Session envelope fixtures. Preserve earlier migration/recovery limitations.',
    'Native event-loss acknowledgement and query-gap policy,AO dead-owner recovery/stale-finalization/archive ordering remain unresolved owner contracts.',
    'CR13 current cleanup0/2 and PL04 unfenced acquisition remain open owner work;do not promote whole lifecycle or resource acceptance from CAS.',
    'Cross-host,mixed old writer,physical provider/OS crash and Windows profiles are outside the independently executed local scope.',
  ], behavior_runs_added: 0, repeated_prefix_new_coverage: 0, whole_clause_pass: false,
  local_exhaustion_proven: false, goal_status: 'active' };

let patch = '*** Begin Patch\n';
const add = (file, value) => {
  assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
};
const replace = (file, before, after) => {
  assert.ok(read(file).includes(before));
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
};
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 W4 R62/R63 Review Consumption\n\n' + [result.status, result.requirement,
  result.cas, result.claim, result.fence, result.trace,
  'Four separate independent1/1 receipts matched to exact author783-file candidates;3132 input comparisons. Seven selected Cron owner files equal current. No behavior rerun or new run credit. Prior R60/R61 consumption reused.',
  result.limits, '996 runs/476 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
add(join(base, reconciliationReport.replace('.md', '.json')), JSON.stringify(reconciliation, null, 2));
add(join(base, reconciliationReport), '# W5 Automation Native Persistence Reconciliation\n\n' + [
  reconciliation.conclusion, reconciliation.watermark_boundary,
  'R62 independently preserves native Cron revision1 while live/trace queries cannot recover mutation history. R63 adds claim and stale-snapshot schedules only. Session suffixes have no production delta and zero repeated-prefix coverage credit.',
  ...reconciliation.remaining,
  'Exact12 ENTITY/PERSIST requirement texts and four current source size/mtime anchors are in the JSON companion. Existing historical remaining/status fields are preserved;this addendum is the current bounded correspondence. No production edit,behavior rerun,other-owner write or cross-chat send;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.'
].join('\n\n') + '\n');
let updatedRequests = 0;
for (const before of read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before), index = configs.findIndex(config => config.requests.includes(row.request_id));
  if (index < 0) continue;
  updatedRequests++;
  row.w4_r62_r63_review_consumed_20261025 = { prior_status: row.status, report,
    independent_review: evidence[index].review, status: result.status, whole_clause_pass: false };
  row.status = result.status;
  replace(join(base, 'coordination-requests.jsonl'), before, JSON.stringify(row));
}
assert.equal(updatedRequests, 4);
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!ids.includes(row.subrequirement_id)) continue;
  row.automation_native_persistence_reconciliation_20261025 = { report: reconciliationReport,
    independent_cron_report: report, session_reports: suffixReports, original_remaining_preserved: row.remaining,
    whole_clause_pass: false, local_exhaustion_proven: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
const queue = join(base, 'coordination-requests.jsonl'), last = read(queue).trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + [
  { request_id: 'W5-W4-R62-R63-CONSUMED-20261025', status: result.status, report },
  { request_id: 'W5-AUTOMATION-NATIVE-PERSISTENCE-RECONCILED-20261025', status: reconciliation.status, report: reconciliationReport },
].map(value => JSON.stringify({ ...value, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false })).join('\n'));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W4 R62/R63 consumed:separate Gateway CAS/trace/claim/fence1/1 each;no rerun,3132 exact author-input comparisons,current seven Cron owner files equal.12 domain ENTITY/PERSIST rows reconcile Session-only suffixes without closing durable Cron/AO source gaps.996 runs/476 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
assert.equal(rows('runs.jsonl').length, runCount); assert.equal(rows('coordination-requests.jsonl').length, queueCount + 2);
assert.equal(rows('clauses.jsonl').length, 531); assert.equal(rows('defects.jsonl').length, 73);
console.log(JSON.stringify({ behavior_runs_added: 0, consumed_receipts: 4, matched_inputs: matchedInputs,
  updated_requests: updatedRequests, clauses: clauses.length, counts: [996, 476, 73, 531], goal_status: 'active' }));
