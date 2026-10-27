import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-stale-finalize-token-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 970); assert.equal(rows('coordination-requests.jsonl').length, 457);
const receipt = join(dir, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
const types = json(join(dir, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0); assert.equal(types.sources, 213);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(dir, file))), file);
const diagnostics = read(run.artifact).split('\n').filter(line => line.startsWith('# {"lateStatus"')).map(line => JSON.parse(line.slice(2)));
assert.equal(diagnostics.length, 2);
assert.equal(diagnostics[0].lateAcknowledgement, 'applied'); assert.equal(diagnostics[0].coldPlan, 'archived');
assert.equal(diagnostics[0].queuedTokens, 2); assert.equal(diagnostics[0].disposals, 1); assert.equal(diagnostics[0].clears, 1);
assert.equal(diagnostics[1].lateAcknowledgement, 'active'); assert.equal(diagnostics[1].coldCycle, 'applying');
assert.equal(diagnostics[1].queuedTokens, 3); assert.equal(diagnostics[1].disposals, 0); assert.equal(diagnostics[1].clears, 0);
for (const value of diagnostics) { assert.notEqual(value.originalToken, value.newerToken); assert.equal(value.physicalApplyCalls, 0); }
const report = 'reviews/ao-stale-finalize-token-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_STALE_TOKEN_FINALIZATION_CHARACTERIZATION', receipt, run, types,
  frozen_inputs: candidate.files.length, diagnostics,
  covered: 'Actual DiscoveryPlanService public queueCycleApply/updateCycleExecution, fresh service instances and cold native WorkCycleStore/DiscoveryPlanStore/DiscoveryStateStore. First queue token T1 fails and returns active;second queue publishes distinct T2 and persists applying. Late completed(T1) acknowledges applied,archives linked plan,records one borrowed workspace disposal and clears original native active pointer;later result_unknown(T2) returns applied with exact cycle/plan/state bytes and mtimes unchanged. Separate late failed(T1) returns active without plan/state/cleanup changes,permits third distinct token T3 and persists applying/completed-plan/original-pointer. All public promises settle;no business apply executes.',
  interpretation: 'updateCycleExecution accepts optional executionToken but reads only admitted status and cycle identity. No token is persisted on cycle or compared before finalization. Two distinct acknowledged queue tokens establish a concrete older-attempt/newer-attempt boundary;this is not concurrent filesystem write loss or AO26 mutable-status defect. Existing code also permits token omission,so no unconditional rejection requirement is inferred.',
  owner_decision: 'Declare whether executionToken is correlation-only or an attempt fence. If fencing is required, define how original applying identity is stored, how stale/omitted token finalization responds,and how retries/queued-event refusal/recovery retire earlier attempts. No production repair authorized;no new raw defect counted. AO30 missing linked-plan ack,pointer scope and archive/queue ordering remain separately open.',
  reuse: 'Existing plan-lifecycle failed-finalize/retry and duplicate-completed cases use current or omitted token and do not deliver T1 after T2. Archive/queue overlap proves a different cross-operation boundary. Prior service-state-scope proves project-wide clear behavior;this profile only clears original selected cycle pointer and does not duplicate unrelated-pointer cases.',
  remaining: 'One-process sequential public backend service schedule with original native stores. Borrowed event/workspace ports record calls;no physical workspace cleanup,Gateway execution,provider/model/channel/HTTP/UI/router dispatch,multi-process queue admission or durable event receipt. Characterization passing does not accept lifecycle safety or token protocol. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, local_exhaustion_proven: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Stale Finalization Token\n\n' + [result.covered,
  '2/2 strict0/213; ' + candidate.files.length + ' frozen inputs current-equal. No fixture failure or production delta.',
  result.interpretation, result.owner_decision, result.reuse, result.remaining,
  '971 run rows/458 coordination/73 raw defects/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.'].join('\n\n') + '\n');
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', [{ ...run, receipt, focused_types: types, review_report: report, evidence_classification: result.status }]);
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-STALE-FINALIZE-TOKEN-20261025', status: result.status,
  report, receipt, owner: 'DiscoveryPlanService lifecycle/protocol owner', request: result.owner_decision,
  cross_chat_message_sent: false, whole_clause_pass: false }]);
const selectors = ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BOUNDARY'];
let count = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!selectors.includes(row.subrequirement_id)) continue;
  row.ao_stale_finalize_token_20261025 = { report, receipt, assertions: run.passing, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); count++;
}
assert.equal(count, selectors.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO older-token/newer-queue checkpoint:stale completed(T1) settles T2 as applied/cleans original native pointer;stale failed(T1) resets T2 and permits T3.2/2 strict0/213;characterization only,token fence contract pending,no raw defect/production repair.971 runs/458 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 971, coordination: 458, tests: run.counts, types: '0/213', frozen_inputs: candidate.files.length }));
