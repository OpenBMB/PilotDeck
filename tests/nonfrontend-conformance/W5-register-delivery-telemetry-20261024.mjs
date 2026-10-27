import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8');
const roots = ['cron-delivery-drain-20261024', 'cron-delivery-drain-20261024-b',
  'cron-create-telemetry-20261024', 'cron-create-telemetry-20261024-b'];
const runs = roots.map((name, index) => {
  const root = join(artifacts, name), receipt = JSON.parse(read(join(root, 'receipt.json'))), log = read(receipt.artifact);
  assert.equal(receipt.exit_code, index === 0 || index === 3 ? 1 : 0);
  assert.equal(receipt.counts.tests, index < 2 ? 2 : 1);
  assert.equal(receipt.counts.pass, index === 1 ? 2 : index === 2 ? 1 : 0);
  assert.deepEqual(receipt.drift, []);
  for (const [key, value] of Object.entries(receipt.counts)) assert.ok(log.split('\n').includes(`# ${key} ${value}`));
  return { ...receipt, run_id: receipt.run_id + '-' + 'abab'[index], receipt: join(root, 'receipt.json'),
    classification: index === 0 ? 'MISSCOPED_INJECTION_EXPOSED_SEPARATE_CREATE_TELEMETRY_FAILURE'
      : index === 3 ? 'AUTHOR_EXECUTED_PRODUCT_COUNTEREXAMPLE' : 'AUTHOR_EXECUTED_BOUNDED_CHARACTERIZATION',
    review_report: 'reviews/cron-delivery-telemetry-20261024.md' };
});
const findingId = 'W5-CR-20';
assert.equal(read(join(base, 'defects.jsonl')).split('\n').filter(Boolean).some(line => JSON.parse(line).id === findingId), false);
const red = runs[3], manifest = JSON.parse(read(red.candidate));
assert.ok(manifest.files.every(file => readFileSync(join(cwd, file)).equals(readFileSync(join(red.cwd, file)))));
const finding = { id: findingId, canonical_id: findingId, priority: 1, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  owner: 'W5 Cron runtime owner; coordinator disposition and W4 independent review required',
  summary: 'Synchronous telemetry refusal after native task persistence replaces createTask success with the original rejection; explicit caller retry creates a second scheduled task.',
  source: ['src/cron/runtime/CronRuntime.ts:338'], test: 'tests/nonfrontend-conformance/W5-cron-create-telemetry-20261024.spec.ts',
  first_red: red.run_id, receipt: red.receipt, report: 'reviews/cron-delivery-telemetry-20261024.md',
  authority: 'module-entity-contract.zh.md:186 observation sink failure must not replace business result; observation/telemetry degradation preserves business result at 203.',
  proven: 'Injected actual telemetry option throws Error/undefined at task_created after original native putTask. Original rejection identity reaches caller while cold native task exists at revision0/status scheduled with original override. Explicit caller retry with nonthrowing telemetry creates distinct second task. No scheduler/model effects; stop clears both overrides and closes each original session once, while two scheduled records remain.',
  limits: 'Direct native runtime with borrowed controlled telemetry client. No built-in collector failure or production observer registry failure reproduced. No automatic retry, real duplicate execution, Gateway/SDK wire or always-on defect inferred.',
  production_repair: false, repair_authorized: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, value) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-delivery-telemetry-20261024.md'), `# Cron Delivery Ownership And Create Telemetry

New bounded delivery group2/2 exit0;new create telemetry contract counterexample0/1 exit1 W5-CR-20. Private604-file native closure each,cache disabled,isolated home/storage/tmp/output,borrowed read-only node_modules. Focused strict noEmit for exactly the two new test roots0 diagnostics/1358 sources. No production repair;all handles terminal;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false.

Reuse first:existing cron-editing live-forward refusal and0503/0655 interaction/delivery-failure assertions cover synchronous observer failure and saved failure history. They do not gate a post-history result delivery or probe task ownership during that gap. Existing native multiwriter CAS/claim evidence is not rerun.

Delivery test:${runs[1].receipt}. Native runtime starts,fires one once task,and Gateway yields text plus confirmed terminal. Live callback and phase telemetry throw synchronously;original terminal remains completed. onResultDelivery is gated after native history append. Cold native query sees one completed history but task remains running,active count1 and original override retained. A second CronFire with its own native store cannot acquire the original task lock,does not register active or submit,and drains without effect. This contender uses another instance in the same process;not a new cross-process test.

stop sends the exact original session/run shutdown abort;local facade reports aborted:false. stop remains pending and no close occurs while original result delivery is held. Late delete refuses. Voluntary delivery completion or original delivery Error refusal both settle stop successfully,retain one completed history,delete once task,clear original override,close once and release native execution lock. Telemetry/live observer and advisory delivery failures do not rewrite that completed execution result. This proves local promise and task-lock ownership through delivery,not delivery success,physical cancellation,real channel effect or a durable delivery receipt.

The first delivery attempt injected telemetry refusal at every phase and reached task_created before its intended delivery gate. Its0/2 log is retained at ${runs[0].receipt}. It exposed an actual separate post-commit create failure,so it is not used as delivery evidence. Successor gates injection until after native runtime.start and then runs the intended delivery assertions unchanged in purpose.

Create characterization:${runs[2].receipt}1/1 confirms both Error and undefined rejection modes. Explicit contract assertion:${red.receipt}0/1 retains both diagnostics and fails only after complete teardown. For each mode,createTask registers original override and native putTask persists task revision0/status scheduled,then CronRuntime338 invokes unguarded telemetry.trackFeatureLoopStage(task_created). Its original Error/undefined escapes;public create rejects although cold store contains one original task. No scheduler start or submit/abort occurs. Disabling refusal and explicitly retrying identical caller command produces a distinct second task. stop closes both original sessions once and clears both overrides;both scheduled records remain,history empty. No automatic retry or actual duplicate task execution is claimed.

Contract186 and203 require observation/telemetry failure to preserve business results. Unlike CronFire.emitPhase's guarded callback,createTaskAt lacks a guard before scheduler poke,task observation and public return. Register W5-CR-20 with original Cron owner;repair is unauthorized. The injected TelemetryClient is the supported native runtime option,not proof that the built-in collector or TelemetryObserverRegistry currently throws. Those production source paths were read:wrapper delegates client.trackFeatureLoopStage before observer fanout. No W6 or telemetry-owner repair,external request or cross-chat send.
`);
add(join(base, 'reviews/cron-delivery-telemetry-20261024.json'), JSON.stringify({ finding, runs,
  focused_types: { roots: ['tests/nonfrontend-conformance/W5-cron-delivery-drain-20261024.spec.ts', 'tests/nonfrontend-conformance/W5-cron-create-telemetry-20261024.spec.ts'],
    diagnostics: 0, sources: 1358, noEmit: true }, delivery_pending_claim: 'Completed history is not delivery-drained; original task lock and stop promise remain owned',
  production_writes: 0, w6_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false }, null, 2));
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'defects.jsonl'), [finding]);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-CRON-DELIVERY-DRAIN-20261024', status: 'AUTHOR_EXECUTED_BOUNDED_W4_REVIEW_PENDING',
    report: 'reviews/cron-delivery-telemetry-20261024.md', receipt: runs[1].receipt,
    request: 'Review two native post-history delivery ownership/drain assertions; preserve advisory-failure and no physical delivery/cancellation receipt limits.', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: 'W5-CRON-CREATE-TELEMETRY-20261024', finding: findingId, status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPOSITION_REQUIRED',
    report: 'reviews/cron-delivery-telemetry-20261024.md', receipt: red.receipt,
    request: 'Assign original Cron owner for post-commit task_created telemetry rejection replacing create result. Preserve Error/undefined red and explicit caller retry boundary;no production repair in this continuation.', cross_chat_message_sent: false, whole_clause_pass: false },
]);
const clauseFile = join(base, 'clauses.jsonl');
for (const line of read(clauseFile).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/PROJECTION/BEHAVIOR', 'cron/ENTITY/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.delivery_telemetry_20261024 = { report: 'reviews/cron-delivery-telemetry-20261024.md', delivery_receipt: runs[1].receipt,
      finding: findingId, red_receipt: red.receipt, original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauseFile, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 delivery/telemetry checkpoint:native Cron post-history result-delivery success/refusal2/2 retains task lock,active owner and pending stop;second native instance no claim;one history/close after drain. New W5-CR-20 create telemetry red0/1 proves Error/undefined post-commit rejection and explicit retry second task;characterization1/1 and initial delivery0/2 retained separately. Focused two-root strict0/1358. No production/W6/cross-chat writes;812 runs/320 queue/62 defects/531 clauses;whole_clause_pass=false;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ finding: findingId, runs: runs.length, sourceFiles: manifest.files.length }));
