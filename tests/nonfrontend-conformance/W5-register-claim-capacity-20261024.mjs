import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-claim-capacity-20261024';
const read = f => readFileSync(f, 'utf8');
const r = JSON.parse(read(join(root, 'receipt.json'))), log = read(r.artifact);
assert.equal(r.exit_code, 1);
assert.deepEqual(r.counts, { tests: 1, pass: 0, fail: 1, cancelled: 0, skipped: 0 });
assert.deepEqual(r.drift, []);
assert.ok(log.includes('"observed":{"submitted":2,"active":2,"running":2},"terminalHistory":2'));
const files = JSON.parse(read(r.candidate)).files;
assert.ok(files.every(file => readFileSync(join(root, 'candidate', file)).equals(readFileSync(join(cwd, file)))));
const id = 'W5-CR-19';
assert.equal(read(join(base, 'defects.jsonl')).split('\n').filter(Boolean).some(line => JSON.parse(line).id === id), false);
const report = 'reviews/cron-claim-capacity-20261024.md';
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(file, rows) {
  const last = read(file).trimEnd().split('\n').at(-1);
  patch += '*** Update File: ' + file + '\n@@\n-' + last + '\n+' + last + '\n'
    + rows.map(row => '+' + JSON.stringify(row)).join('\n') + '\n';
}
const finding = { id, canonical_id: id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE', priority: 1,
  owner: 'Cron execution/scheduler owner; coordinator disposition and W4 independent review pending',
  summary: 'Native asynchronous task-execution-lock acquisition leaves scheduler capacity unreserved; maxConcurrentRuns=1 admits two due tasks in one tick.',
  source: ['src/cron/runtime/CronScheduler.ts', 'src/cron/runtime/CronFire.ts', 'src/cron/storage/CronTaskExecutionLock.ts'],
  test: 'tests/nonfrontend-conformance/W5-cron-claim-capacity-20261024.spec.ts', first_red: r.run_id,
  receipt: join(root, 'receipt.json'), artifact: r.artifact, candidate: r.candidate, report,
  proven: 'One real native runtime, two future tasks made due after startup, one manual tick, maxConcurrentRuns=1; two held Gateway submissions, two active runs and two persisted running tasks observed before gate release. Final stop drains both, terminalHistory=2.',
  source_anchors: [
    { path: 'src/cron/runtime/CronScheduler.ts', line: 118, text: 'this.deps.activeRunCount() >= this.deps.config.maxConcurrentRuns' },
    { path: 'src/cron/runtime/CronScheduler.ts', line: 123, text: 'void this.deps.fire.runTask(task, runId)' },
    { path: 'src/cron/runtime/CronFire.ts', line: 80, text: 'await this.deps.store.withTaskExecutionLock' },
    { path: 'src/cron/runtime/CronFire.ts', line: 97, text: 'this.deps.registerActiveRun(activeRun)' },
    { path: 'src/cron/storage/CronTaskExecutionLock.ts', line: 12, text: 'await mkdir(directory, { recursive: true })' },
  ],
  remaining: 'Same-runtime local capacity only; no process-global maxConcurrentRuns contract inferred. No production repair, model/provider dispatch, capacity fairness, physical cancellation, crash/fsync or Windows claim.',
  repair_authorized: false, production_repair: false, whole_clause_pass: false };
add(join(base, report), `# Cron Native Claim Capacity Counterexample

OPEN_AUTHOR_COUNTEREXAMPLE ${id}. One new assertion0/1 exit1, fail1/cancel0/skip0, captured drift0. Private604-file current source closure; Node22.23.3 macOS arm64, cache disabled, isolated storage/home/tmp/output, dependency tree borrowed read-only. Sole-root strict noEmit0 diagnostics/1357 sources. No production repair.

An actual native CronRuntime has maxConcurrentRuns=1 and two future once tasks. After runtime.start, both native records are made due, then exactly one explicit runTickOnce is awaited. The controlled Gateway holds each submitted iterator on one shared gate. Within the observed interval both submits entered; activeRunCount=2 and two native task records are running. There is no other process, no held filesystem injection and no fake active-count function. Both native task locks are real. Finally releases the gate and awaits runtime.stop before the intended assertion fails; terminal history contains two records and every runner is terminal. The observed failure is2 versus required1.

Cause:Scheduler tick reads activeRunCount at118, launches fire.runTask without awaiting at123 and immediately considers the next due task. Fire's native execution awaits withTaskExecutionLock at80;that implementation first awaits mkdir and dynamic SQLite import. Active registration occurs later at97 inside executeAdmittedTask. No admission capacity is reserved during this interval. This is a same-runtime configuration boundary and does not depend on deciding whether maxConcurrentRuns is globally shared between independent processes.

Existing cron-editing deferred-v2 tests set activeRunCount=1 before the tick and substitute a fire stub;the stale-edit delay test also supplies a fixed1. They prove deferral and snapshot guards once capacity is visibly occupied, not capacity reservation before real asynchronous claims. Prior multiwriter/live-owner tests prove record CAS, same-task ownership and startup recovery;they do not contradict this separate two-task limit failure. Preserve those bounded greens and original reds.

Receipt:${join(root, 'receipt.json')}
Log:${r.artifact}
Candidate:${r.candidate}

Coordinator should assign the original Cron execution owner to reconcile pending acquisition with scheduler capacity, preserving task-lock liveness/no-steal, same-task single claim, stale snapshot checks and stop drains. W5 does not implement a repair in this continuation. A future exact repair needs the unchanged red and an original local capacity control;cross-process capacity scope remains a separate contract. No external model/channel effect, physical cancellation, fairness, cross-host storage or power-loss proof. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal remains active.
`);
add(join(base, 'reviews/cron-claim-capacity-20261024.jsonl'), JSON.stringify({ ...finding,
  counts: r.counts, focused_types: { diagnostics: 0, sources: 1357, noEmit: true, scope: 'Current workspace sole explicit test root' },
  observed: { maxConcurrentRuns: 1, submitted: 2, active: 2, running: 2, terminalHistory: 2 } }));
append(join(base, 'runs.jsonl'), [{ ...r, classification: 'AUTHOR_EXECUTED_PRODUCT_COUNTEREXAMPLE',
  finding: id, receipt: join(root, 'receipt.json'), review_report: report }]);
append(join(base, 'defects.jsonl'), [finding]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: r.run_id,
  status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPOSITION_REQUIRED', finding: id, report,
  receipt: join(root, 'receipt.json'), request: 'Assign original Cron execution owner for native pending-claim capacity regression: maxConcurrentRuns=1 yields two held real submissions in one tick. Preserve red, existing ownership/CAS greens and no-production-repair scope; independent W4 disposition required.',
  cross_chat_message_sent: false, whole_clause_pass: false }]);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ finding: id, counterexample: r.counts, source_files_equal: files.length }));
