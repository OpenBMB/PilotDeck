import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const privateRoot = join(artifacts, 'W5/private-ownership-20261025-b');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const serial = json(join(privateRoot, 'serial-receipt.json'));
assert.equal(serial.receipts.length, 2);
for (const run of serial.receipts) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.equal(run.counts.fail, 0); assert.equal(run.counts.cancelled, 0); assert.equal(run.counts.skipped, 0);
  assert.ok(run.free_bytes_before >= 10 * 1024 ** 3);
  const manifest = json(run.candidate);
  for (const file of manifest.files) assert.ok(readFileSync(join(manifest.source, file)).equals(readFileSync(join(manifest.candidate, file))), file);
}
const reuse = json(join(privateRoot, 'reuse-comparison.json'));
for (const group of [reuse.channel, reuse.telemetry]) assert.equal(group.receipt.exit, 0);
assert.equal(reuse.sdk.files_equal, 27); assert.equal(reuse.sdk.receipt.exit_code, 0);
const oldTelemetryLog = read(reuse.telemetry.receipt.log);
const observerNames = ['W6 telemetry invalid observer replacement preserves original generation and routed drain',
  'telemetry observer replacement publishes before an in-flight observation drains',
  'observing telemetry preserves the client call and isolates observer failures',
  'registry stop-new waits for async observer completion before disposal'];
for (const name of observerNames) assert.ok(oldTelemetryLog.includes(' - ' + name));
assert.match(oldTelemetryLog, /# pass 5\n/);
assert.match(read(reuse.channel.receipt.log), /# pass 1\n/);
const r60Path = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/repair-review-20251025.json');
const r60 = json(r60Path);
assert.equal(r60.runs.length, 5);
const r60Receipts = r60.runs.map(run => {
  const receipt = json(run.receipt), author = json(receipt.author_candidate);
  assert.equal(receipt.exit_code, 0); assert.equal(receipt.counts.pass, run.pass);
  assert.deepEqual(receipt.captured_drift, []);
  assert.equal(receipt.counts.fail + receipt.counts.cancelled + receipt.counts.skipped, 0);
  assert.ok(receipt.before_run_space.available_bytes >= 10 * 1024 ** 3);
  for (const file of author.files) assert.ok(readFileSync(join(author.candidate, file)).equals(readFileSync(join(receipt.snapshot, file))), file);
  const log = read(receipt.log);
  assert.ok(log.includes('# pass ' + run.pass + '\n'));
  assert.equal(author.files.length, receipt.candidate_files);
  return { receipt_path: run.receipt, ...receipt, verified_author_files: author.files.length };
});
const selectedReport = 'reviews/w6-selected-ownership-independent-20261025.md';
const channelReport = 'reviews/w6-channel-telemetry-ownership-independent-20261025.md';
const r60Report = 'reviews/w4-r60-consumed-20261025.md';
let patch = '*** Begin Patch\n';
const add = (file, value) => {
  assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
};
const replace = (file, before, after) => {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
};
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(artifacts, 'W5/private-ownership-20261025/preparation-failure.json'), JSON.stringify({
  phase: 'INPUT_COMPARISON_BEFORE_BEHAVIOR_EXECUTION', exit_code: 1, behavior_runs: 0,
  reason: 'ENOENT for tests/cli/pilotdeck-server-channel-lifecycle.spec.ts, present only in older extra-test manifest; current frozen candidate intentionally omits it.',
  correction: 'Record missing input as changed and use a separate b candidate; no old artifacts removed.', whole_clause_pass: false,
}, null, 2));
add(join(base, selectedReport.replace('.md', '.json')), JSON.stringify({ status: 'INDEPENDENT_FROZEN_SELECTED_BEHAVIOR',
  request_id: 'W6-SELECTED-OWNERSHIP-BEHAVIOR-20261025', receipt: serial.receipts[0], whole_clause_pass: false }, null, 2));
add(join(base, selectedReport), `# W5 Selected Ownership Independent Review

INDEPENDENT_FROZEN_SELECTED_BEHAVIOR. Exact W6 selected-ownership-behavior-20261025 candidate,14/14 original assertions passed,exit0,fail/cancel/skip0. Receipt:${join(privateRoot, 'selected/receipt.json')}. ${serial.receipts[0].source_files} frozen inputs;byte drift0,author bytes/mtime unchanged. One serial runner,private home/tmp/output,tsx cache disabled,space above10GiB. No production or W6 writes.

Five W1 assertions execute actual runtime factories and exact original final ports:distinct same/different-session instance IDs;non-transferable selected-object identity;immutable scope/method snapshots while original callbacks remain intact;single-policy conflict within the original assembly set;frozen Skill/Management/Knowledge objects with explicit/legacy scope;native module HTTP original Context/Skill/Knowledge/Tool payloads/results,discovery caching and calls. Selection metadata is local and does not replace the original business port or become a wire binding.

Nine public-host assertions execute disconnect before response and during stream,invalid status/content type,two serialization failures and unused/normal/early return. The serialization cases hold generator cleanup across finally yields,retain cleanup rejection beside the original response error,and require native HTTP completion plus retired-provider release to wait for the original iterator. The registry remains the lifecycle owner;selected provider disposal occurs once.

Evidence is local loopback HTTP and controlled original providers. No real model,deployed peer,domain commit,permission authority,complete mechanism graph,TYPES authority or generated-schema consistency follows. Earlier source-anchor-only links remain source evidence. This exact9-case public-host selection was explicitly requested;no E01-E03/8/91 suite executed. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
add(join(base, channelReport.replace('.md', '.json')), JSON.stringify({ status: 'INDEPENDENT_SELECTED_BEHAVIOR_WITH_EXACT_REUSE',
  request_id: 'W6-CHANNEL-TELEMETRY-OWNERSHIP-20261025', new_timeout_receipt: serial.receipts[1], reuse,
  observer_names: observerNames, reused_assertions: { channel: 1, observers: 4, sdk: 1 }, whole_clause_pass: false }, null, 2));
add(join(base, channelReport), `# W5 Channel Telemetry Ownership Independent Review

INDEPENDENT_SELECTED_BEHAVIOR_WITH_EXACT_REUSE. W6 frozen channel-telemetry-ownership-20261025 reviewed against prior exact independent assertions first. New execution is only original native timeout1/1 exit0,fail/cancel/skip0;receipt:${join(privateRoot, 'telemetry-timeout/receipt.json')}. ${serial.receipts[1].source_files} frozen inputs,drift0,author bytes/mtime unchanged,serial private runner,space above10GiB. Four observer assertions,channel1 and SDK1 are reused,not counted as new executions.

Channel original1/1:${join(artifacts, 'W5/private-review-4940/w5-channel-registration-1146.json')}. Its616-input manifest has7 differences:composition index/runtimePorts/portAssembly/types/domainPorts,AgentSessionRuntimeBundle,and one extra lifecycle fixture absent from the new candidate. Original selected fixture,pilotdeckServer,registration,moduleAssembly and GatewayServer are byte-equal. The executed path passes explicit fake Gateway/sessionSearch and only controlled telegram channel;health/channel registration/start/delivery/duplicate reconciliation/close do not construct AgentSession or invoke domain/runtime factories. Registration calls unchanged validateModuleAssembly directly. No changed optional selection metadata function is exercised on this controlled path. Thus the original1 host assertion is reused at its bounded selected path;whole imported graph equality is not claimed. Four invalid selections fail before start/delivery,original structured platformMessageId is preserved,and close seals admission/delivery and stops exact handle once.

Observer originals4/4 are selected from previous5/5:${join(artifacts, 'W5/private-review-4900/w5-telemetry-boundary-1132.json')}. Registry,telemetry index,moduleAssembly and both original fixtures are equal. The521-input closure has7 differences:composition index/runtimePorts/portAssembly/types/domainPorts,AgentSessionRuntimeBundle,and sender. Registry's validatePortAssembly input supplies none of the new optional moduleId/instanceId/instancePolicy fields. After replacing only those new nullish defaults with their previous defaults,the entire original validation body is byte-equal;the added selected metadata helpers are not invoked by these cases. Sender and runtime factories are not used by the four observer bodies,which use original registry and a fake base client. Reuse proves invalid replacement/generation,publish-new/drain-old,stop-new/cached disposal,caller preservation and observer failure isolation,within that original process-local path.

Sender changed queue publication/shutdown retry/response release,so the original HTTP timeout assertion was rerun. Actual collector retains original event plus attempts1 in native queue after held receiver timeout,detached counters/config cannot alter owned state,and a fresh collector retries exact event before204 removes queue. Receiver Set is an observation of repeated IDs,not durable dedup or platform ACK. Node22 name filtering emits1 selected test with0 skips;no synthetic total2.

SDK previous independent1/1:${join(artifacts, 'W5/private-sdk-borrowed-20261024/receipt.json')};all27 captured source/generator/fixture inputs equal the reused SDK author candidate. Old generation/build/test stages exit0,so no rebuild or rerun. Caller-started loopback MCP HTTP endpoint returns406 before and after initialization timeout;query cleanup closes transport,Gateway submissions0,borrowed endpoint close0. Separate owned/late-acquisition claims keep their separate evidence. No installed package,cross-process,external platform,deployed durable analytics,crash recovery,TYPES authority or generated-schema acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
add(join(base, r60Report.replace('.md', '.json')), JSON.stringify({ status: 'INDEPENDENT_EXACT_BOUNDED_RECEIPTS_CONSUMED',
  original_review: r60Path, receipts: r60Receipts, new_behavior_runs: 0, whole_clause_pass: false }, null, 2));
add(join(base, r60Report), `# W5 W4 R60 Exact Receipts Consumed

INDEPENDENT_EXACT_BOUNDED_RECEIPTS_CONSUMED. Read W4 repair-review-20251025 and five separate receipts:AO26/AO27 6/6,stable AO13/13,stable Cron6/6,CR19 capacity4/4,CR20-23/AO25 commands12/12. Each original command/log/count is matched;all exact author manifest inputs equal corresponding independent snapshot (577,578,604,810,951 files). All exit0,fail/cancel/skip0,captured drift0,one serial runner,tsx cache disabled,minimum free34959056896bytes. No rerun and no synthetic combined pass count. Original W4 report:${r60Path.replace('.json', '.md')}.

Update only original11 supplemental defect dispositions and six pending repair requests to bounded independent verification,retaining prior status/history,first reds and author receipts. AO26/AO27 consumed status and non-ENOENT errors,AO28 project-local admission queue,AO29 finalize retry,CR24 scalar queries,CR19 process-local pending capacity,and CR20-23/AO25 owned command capture/telemetry containment remain limited to exact repaired inputs. W4 current_drift is retained;no entire current-tree acceptance. AO30 missing-ack policy and current CR13 stop cleanup remain open. Cross-process AO admission/global capacity,all physical provider effects,types and whole clauses are not implied.

R57/R58/R59 cross-process writer reviews remain separately bounded and were not rerun. Fifth two-CronFire assertion remains author-only. Original67 findings/1096 accounting and all reds retained. No production/W6/W4 writes or cross-chat sends. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 866); assert.equal(rows('coordination-requests.jsonl').length, 368);
append('runs.jsonl', serial.receipts.map((run, i) => ({ ...run, receipt: join(privateRoot, i === 0 ? 'selected/receipt.json' : 'telemetry-timeout/receipt.json'),
  review_report: i === 0 ? selectedReport : channelReport })));
append('coordination-requests.jsonl', [
  { request_id: 'W5-W6-SELECTED-OWNERSHIP-REVIEW-20261025', reviewed_request: 'W6-SELECTED-OWNERSHIP-BEHAVIOR-20261025',
    status: 'INDEPENDENT_FROZEN_SELECTED_BEHAVIOR', report: selectedReport, counts: serial.receipts[0].counts, whole_clause_pass: false },
  { request_id: 'W5-W6-CHANNEL-TELEMETRY-OWNERSHIP-REVIEW-20261025', reviewed_request: 'W6-CHANNEL-TELEMETRY-OWNERSHIP-20261025',
    status: 'INDEPENDENT_SELECTED_BEHAVIOR_WITH_EXACT_REUSE', report: channelReport, new_counts: serial.receipts[1].counts,
    reused_assertions: { channel: 1, observers: 4, sdk: 1 }, whole_clause_pass: false },
  { request_id: 'W5-W4-R60-CONSUMPTION-20261025', status: 'INDEPENDENT_EXACT_BOUNDED_RECEIPTS_CONSUMED', report: r60Report,
    separate_counts: ['6/6', '13/13', '6/6', '4/4', '12/12'], new_behavior_runs: 0, whole_clause_pass: false },
]);
const defectGroups = new Map([
  ['W5-AO-26', [0, 1]], ['W5-AO-27', [0, 1]], ['W5-AO-28', [1]], ['W5-AO-29', [1]], ['W5-CR-24', [2]], ['W5-CR-19', [3]],
  ...['W5-CR-20', 'W5-CR-21', 'W5-CR-22', 'W5-CR-23', 'W5-AO-25'].map(id => [id, [4]]),
]);
const defectPath = join(base, 'defects.jsonl');
for (const line of read(defectPath).trimEnd().split('\n')) {
  const row = JSON.parse(line), indices = defectGroups.get(row.id); if (!indices) continue;
  assert.equal(row.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
  row.historical_status_before_r60_20261025 = row.status;
  row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR';
  row.independent_r60_20261025 = { status: row.status, report: r60Report, receipts: indices.map(index => r60.runs[index].receipt),
    exact_frozen_scope_only: true, whole_clause_pass: false };
  replace(defectPath, line, JSON.stringify(row));
}
const pending = new Set(['W5-AO26-AO27-REPAIR-20261024', 'W5-CR-24-STABLE-REPAIR-20261024', 'W5-AO-28-STABLE-REPAIR-20261024',
  'W5-AO-29-STABLE-REPAIR-20261024', 'W5-CRON-CAPACITY-REPAIR-20261025', 'W5-COMMAND-OWNER-REPAIR-20261025']);
const coordinationPath = join(base, 'coordination-requests.jsonl');
for (const line of read(coordinationPath).trimEnd().split('\n')) {
  const row = JSON.parse(line); if (!pending.has(row.request_id)) continue;
  assert.equal(row.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
  row.historical_status_before_r60_20261025 = row.status; row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR';
  row.independent_report = r60Report; row.whole_clause_pass = false;
  replace(coordinationPath, line, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 ownership checkpoint:W6 exact selected14/14 and changed-sender timeout1/1 independently green,drift0;channel1/observer4/SDK1 exact path reuse. R60 five separate6/6,13/13,6/6,4/4,12/12 consumed,11 supplemental defect/six repair-request dispositions bounded verified;all reds retained.868 runs/371 queue/71 raw defects/531 clauses;original67/1096;multiwriter requirement confirmed,CR13current0/2/AO event gap/AO30 retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
