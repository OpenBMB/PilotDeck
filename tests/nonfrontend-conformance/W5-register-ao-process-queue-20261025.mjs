import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 975); assert.equal(rows('coordination-requests.jsonl').length, 460);
const executions = ['a', 'b'].map(suffix => {
  const dir = join(artifacts, 'r3300-ao-process-queue-20261025-' + suffix);
  const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json'));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, suffix === 'a' ? 1 : 0); assert.equal(types.sources, 213);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  return { ...run, receipt, focused_types: types, evidence_classification: suffix === 'a'
    ? 'PRESERVED_BEHAVIOR_PASS_FIXTURE_TYPE_FAILURE' : 'AUTHOR_EXECUTED_AO_CROSS_PROCESS_QUEUE_CHARACTERIZATION' };
});
const final = executions[1], candidate = json(final.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(final.cwd, file))), file);
const diagnostic = JSON.parse(read(final.artifact).split('\n').find(line => line.startsWith('# {"pids"')).slice(2));
assert.equal(new Set(diagnostic.pids).size, 2);
assert.deepEqual({ ...diagnostic, pids: [] }, { pids: [], initialStatuses: ['active', 'active'], acknowledgements: 2,
  distinctTokens: true, queuedEvents: 2, nativeCycles: 1, coldStatus: 'applying', physicalApplyCalls: 0, preservedPlanAndState: true });
const report = 'reviews/ao-process-queue-20261025.md';
const result = { status: final.evidence_classification, executions, diagnostic, frozen_inputs: candidate.files.length,
  covered: 'Two OS processes independently instantiate actual DiscoveryPlanService over the same private native cycle/plan/state. Test wrapper holds each first original cycle read after active is read. Release first:public queue returns token T1 and native applying. Release second:its earlier active snapshot passes service guard;native updateStatus rereads applying but does not compare prior status,returns applying and public queue acknowledges distinct token T2. Each process emits one queued event for cycle-1 and exits0. Cold native storage contains one applying cycle;plan/state bytes+mtime are unchanged. No concurrent physical writes are needed for this schedule.',
  interpretation: 'cycleApplyQueues is shared across service instances only inside one JS process. Native WorkCycleStore mutation queue is also process-local and updateStatus has no expected-status condition. Two reads per process prove initial service snapshot plus original mutation reread. This demonstrates duplicate public queue admission,not duplicate business execution:actual gateway.alwaysOnApply is never called and native runtime discovery lock is outside this service operation.',
  owner_decision: 'AO31 repaired same-process queue admission only. Declare whether multiple independent service processes sharing Always-On storage must reject a second admission,and define durable attempt ownership and token/event failure reconciliation if required. Human multiwriter decision applies explicitly to Cron expectedRevision;do not extend it automatically to Always-On or count a new unconditional defect here. Existing stale-finalization-token and archive/queue contracts remain separate.',
  fixture_history: 'a behavior1/1,strict1/213 from inferred env object lacking NODE_TEST_CONTEXT property. b adds only NodeJS.ProcessEnv annotation;behavior1/1,strict0/213. Original a frozen source/receipt/log/type diagnostic preserved. No production change or product red-green.',
  remaining: 'Same-host macOS private filesystem,first-read barrier and borrowed event sink. No full Gateway/HTTP/UI/provider/channel/workspace effect,no durable event receipt,cross-host/crash proof or parent acceptance. No production/W6 edit,external effect,build/install,subagent or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, local_exhaustion_proven: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Public Queue Across Processes\n\n' + [result.covered,
  'Final b1/1 strict0/213;' + candidate.files.length + ' frozen inputs current-equal;PIDs ' + diagnostic.pids.join(',') + '.',
  result.interpretation, result.owner_decision, result.fixture_history, result.remaining,
  '977 runs/461 coordination/73 raw defects/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.'].join('\n\n') + '\n');
append('runs.jsonl', executions.map(run => ({ ...run, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-PROCESS-QUEUE-20261025', status: result.status,
  report, receipt: final.receipt, request: result.owner_decision, cross_chat_message_sent: false, whole_clause_pass: false }]);
const selectors = ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BOUNDARY'];
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!selectors.includes(row.subrequirement_id)) continue;
  row.ao_process_queue_20261025 = { report, receipt: final.receipt, assertions: final.passing,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, selectors.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO actual two-process public queue admits same active cycle twice:two tokens/two queued events,one native applying cycle;no business dispatch.Final b1/1 strict0/213;fixture type failure retained,contract characterization only.977 runs/461 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 977, coordination: 461, frozen_inputs: candidate.files.length, diagnostic }));
