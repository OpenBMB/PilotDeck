import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = path => readFileSync(path, 'utf8');
const roots = ['cron-manager-update-input-20261024', 'cron-manager-update-input-20261024-b', 'cron-stop-input-20261024'];
const runs = roots.map((name, index) => {
  const root = join(artifacts, name), receipt = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(receipt.exit_code, 1);
  assert.deepEqual(receipt.counts, { tests: index === 2 ? 3 : 2, pass: index === 2 ? 1 : 0, fail: 2, cancelled: 0, skipped: 0 });
  assert.deepEqual(receipt.drift, []);
  const log = read(receipt.artifact);
  for (const [key, value] of Object.entries(receipt.counts)) assert.ok(log.split('\n').includes(`# ${key} ${value}`));
  const manifest = JSON.parse(read(receipt.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(receipt.cwd, file)).equals(readFileSync(join(cwd, file))));
  assert.deepEqual(drift, index === 0 ? ['tests/nonfrontend-conformance/W5-cron-manager-update-input-20261024.spec.ts'] : []);
  return { ...receipt, receipt: join(root, 'receipt.json'),
    finding: index === 2 ? 'W5-CR-23' : 'W5-CR-22',
    classification: index === 0 ? 'AUTHOR_COUNTEREXAMPLE_WITH_ORDER_SENSITIVE_FIXTURE' : 'AUTHOR_EXECUTED_PRODUCT_COUNTEREXAMPLES',
    review_report: 'reviews/cron-command-input-20261024.md' };
});
const focusedTypes = { roots: [
  'tests/nonfrontend-conformance/W5-cron-manager-update-input-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-stop-input-20261024.spec.ts',
], diagnostics: 0, sources: 1359, noEmit: true, scope: 'Exactly two explicit current workspace test roots' };
const common = { priority: 1, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  owner: 'W5 original Cron command owner; coordinator disposition and W4 independent review pending',
  authority: 'docs/architecture/module-entity-contract.zh.md:193,547 readonly input and per-Port immutable-input evidence',
  report: 'reviews/cron-command-input-20261024.md', focused_types: focusedTypes,
  production_repair: false, repair_authorized: false, whole_clause_pass: false };
const findings = [{ ...common, id: 'W5-CR-22', canonical_id: 'W5-CR-22',
  summary: 'Cron Manager update resolves the original task before forwarding mutable caller input; task/revision/message can switch and actual update tool shares nested schedule until runtime snapshot.',
  source: ['src/cron/runtime/CronManager.ts:178', 'src/cron/tool/CronUpdateTool.ts:29', 'src/cron/runtime/CronRuntime.ts:366'],
  test: focusedTypes.roots[0], first_red: runs[0].run_id, confirmation: runs[1].run_id, receipt: runs[1].receipt,
  proven: 'Native Manager read barrier holds original task-1 resolution. Caller changes taskId to task-2,expectedRevision0 to1,message and nested runAt. Manager updates task-2 revision1->2 and leaves task-1 revision0. Actual cron_update tool retains original task/revision/message but shares schedule and persists later runAt into task-1 revision1. Exactly two same-project tasks,zero submit/abort;both original session closes and overrides cleared before final reds. Final sorted fixture0/2 exit1.',
  remaining: 'Runtime CR16 structuredClone repair remains bounded verified; Manager snapshot occurs later. Each actual target revision matches its selected storage revision,so this is not a demonstrated cross-process CAS failure or stale revision acceptance. No wire mutation,foreign project write,authorization bypass or model effect.' },
{ ...common, id: 'W5-CR-23', canonical_id: 'W5-CR-23',
  summary: 'Cron stop retains caller task selection into deferred runtime control and Manager lookup,redirecting cancellation to another active task.',
  source: ['src/cron/runtime/CronRuntime.ts:459', 'src/cron/runtime/CronManager.ts:193', 'src/cron/runtime/CronManager.ts:294'],
  test: focusedTypes.roots[1], first_red: runs[2].run_id, receipt: runs[2].receipt,
  proven: 'Two native recurring tasks enter held controlled Gateway turns. Direct Runtime immediate caller mutation and Manager mutation during delegated native list barrier each send one public abort to task-2/run task-4 and persist its stopped history despite admitted task-1. Actual cron_stop synchronous scalar copy retains task-1/run task-3 and passes. All three voluntarily drain both turns,record two histories,close each original session once and clear overrides before target identity assertions.1/3 exit1.',
  remaining: 'Supported local Gateway facade only,not physical provider cancellation or serialized wire mutation. No foreign project cancellation,deadline/retry or successful restart claim. Existing1200 held abort drain and CR18 stopRunning delete snapshot remain independent.' }];
const priorDefects = read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse);
for (const finding of findings) assert.equal(priorDefects.some(row => row.id === finding.id), false);
let patch = '*** Begin Patch\n';
function add(path, content) {
  assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(path, rows) {
  const last = read(path).trimEnd().split('\n').at(-1);
  replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n'));
}
add(join(base, 'reviews/cron-command-input-20261024.md'), `# Cron Command Input Ownership

Two new bounded native findings W5-CR-22/W5-CR-23. Final update0/2 exit1;stop1/3 exit1. Captured source604 files per candidate,current content equal for final two candidates. Focused strict exactly two test roots0 diagnostics/1359 sources. No production repair;goal ACTIVE;whole_clause_pass=false.

Reuse first:CR16 original4010 and4061 controls cover direct Runtime update snapshot around native update ownership;independent4450 remains accepted only within that scope. CR17/18 Manager run-now/delete captures and actual tool contrasts are separate. Original1200 stop/control held-abort tests cover drain after selection,not mutation before active-run lookup. No original assertion rerun.

W5-CR-22:Manager resolves task-1/project against a delegated native list held after reading,then forwards the same mutable caller input. Changing taskId,expectedRevision,message and nested schedule while held redirects update to task-2 from revision1 to2,leaving original task-1 revision0. Actual cron_update shallow spread retains task-1,revision0 and original message but keeps schedule by reference;later runAt is captured by Runtime's existing structuredClone only after Manager resolution. Tool result changes original task-1 to revision1 with later schedule;task-2 stays revision1. Both task stores remain native and same-project. Zero turn or abort effect. Both original sessions close once and overrides clear before intended final reds.

This preserves CAS meaning:the Manager passes a later command with task-2 expectedRevision1,which matches task-2. Storage does not accept a stale revision in these cases. The user-required independent-process CAS remains governed by the existing frozen multiwriter repair and macOS/Linux19/19 plus live-owner23/23 receipts;those are not rerun or accepted beyond their prior scope.

Initial update artifact ${runs[0].receipt} retained0/2. Native list order follows updatedAt,and the first tool assertion also compared order. Successor sorts by taskId solely for assertion stability;final ${runs[1].receipt} is independently0/2 with only content differences:Manager selected task/revision/message/schedule and tool nested runAt. The first run already contains actual wrong persisted fields;it is not dismissed as a pure setup failure. Only test-file bytes differ from that initial candidate.

W5-CR-23:two native recurring tasks run concurrently behind voluntary local Gateway gates. Direct stopTask forwards input to trackControl's later microtask;immediate caller mutation redirects to task-2. Manager unscoped resolveStopRuntime reads original native list then rereads input while finding matching runtime;held mutation redirects to task-2 before Runtime admission. Each sends one public control abort to original active task-2 session/run and records task-2 outcome stopped. Actual cron_stop copies scalar taskId synchronously and overrides context project;same caller mutation still stops task-1 and passes. Final ${runs[2].receipt}1/3. All three have two original submits,no model/tools,two completed histories after drain,one close per original session,no overrides left. Shutdown aborts remain distinct from captured public abort.

Limits:no physical provider cancellation,forced timeout,wire/SDK same-reference mutation,foreign project write/cancellation or authorization bypass. Wrappers delegate native list and only hold its result. Stop fixture uses explicit maxConcurrentRuns2;it does not depend on CR19 oversubscription. No W6 writes,cross-chat sends,new production fix,checksum or full-suite run. Windows USER_EXCLUDED_NOT_TESTED. Borrowed read-only dependencies are not independently frozen. Coordinator assign original Cron command owner and W4 exact review without broadening CR16/17/18 acceptance.

Ledger validation before registration:813 run rows with15 historical rows using another id shape;321 coordination rows include historical multi-row request IDs. Generic run_id uniqueness across all rows is not a valid schema assertion. All63 defect IDs and531 clause IDs are unique. This registration adds3 retained execution rows,2 defects and2 owner requests;expected816/323/65/531. Existing rows and original reds preserved.
`);
add(join(base, 'reviews/cron-command-input-20261024.json'), JSON.stringify({ findings, runs, focused_types: focusedTypes,
  ledger_before: { runs: 813, coordination: 321, defects: 63, clauses: 531 },
  ledger_after: { runs: 816, coordination: 323, defects: 65, clauses: 531 }, whole_clause_pass: false }, null, 2));
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'defects.jsonl'), findings);
append(join(base, 'coordination-requests.jsonl'), findings.map(finding => ({ request_id: finding.first_red,
  finding: finding.id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE_OWNER_DISPOSITION_REQUIRED', report: finding.report,
  receipt: finding.receipt, request: finding.summary + ' Preserve original reds and bounded prior repairs;no production repair authorized.',
  cross_chat_message_sent: false, whole_clause_pass: false })));
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/CONF/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.command_input_20261024 = { findings: findings.map(row => row.id), report: common.report,
      receipts: [runs[1].receipt, runs[2].receipt], update_counts: '0/2 exit1', stop_counts: '1/3 exit1',
      original_remaining_preserved: true, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 command-input checkpoint:new CR22 Manager/update-tool0/2 and CR23 Runtime/Manager stop1/3;actual stop tool target control passes. Update target/revision and nested schedule can change before Runtime snapshot;stop can cancel later selected active task. Two-root strict0/1359;all cleanup completed before target reds. CR16 bounded repair and cross-process CAS evidence unchanged.816 runs/323 queue/65 defects/531 clauses;no production/W6/cross-chat writes;whole_clause_pass=false;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, checkpoint + '\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ findings: findings.map(row => row.id), runs: runs.length, focused_types: focusedTypes }));
