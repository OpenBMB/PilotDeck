import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r1710-frozen637-a');
const read = file => readFileSync(file, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, 5]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const row of run.preserved) {
  assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
  assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime);
}
const sourceFile = 'ui/server/routes/onboarding.js';
const selectedNames = ['createInFlightLimiter', 'prepareConnectionTest', 'text', 'hasOnlyKeys', 'testStatus', 'aggregateError', 'publicResult', 'abortOnDisconnect', 'modelConnectionTestsHandler', 'apiError'];
function selected(file) {
  const ast = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return ast.statements.filter(node => ts.isFunctionDeclaration(node) && selectedNames.includes(node.name?.text)).map(node => [node.name.text, node.getText(ast)]);
}
const selectedFrozen = selected(join(root, sourceFile)); assert.equal(selectedFrozen.length, 10);
assert.deepEqual(selected(join(cwd, sourceFile)), selectedFrozen);
const relations = [];
for (const [prior, name] of [['208', 'onboarding-commit'], ['541', 'connection-task-errors']]) {
  const file = 'tests/nonfrontend-conformance/W6-remediation-' + name + '.spec.mjs';
  const previous = join(artifacts, 'W6/remediation/repair' + prior, file);
  if (!existsSync(previous)) continue;
  assert.ok(readFileSync(previous).equals(readFileSync(join(run.source, file))));
  relations.push({ file, previous, current: join(run.source, file), exact_bytes_equal: true });
}
const existing = JSON.parse(read(join(base, 'reviews/w6-dialog-cancel-emitter-2530-disposition-2610.json')));
assert.equal(existing.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR');
const original = JSON.parse(read(join(artifacts, 'W5/r1710-frozen626-a/original-w5-2600.json')));
assert.equal(original.original_test_bytes_mtime_preserved, true); assert.equal(original.exit_code, 0); assert.equal(original.passing.length, 1);
const entry = { id: 'W5-2680-W6-ONBOARDING-CANCEL', disposition: 'ACCEPTED_BOUNDED_EVIDENCE',
  request: 'W6-ONBOARDING-PROBE-CANCEL-637', report: 'reviews/w6-onboarding-cancel-2680.md',
  run_id: run.run_id, artifact: run.artifact, frozen: run.source, copied_files: run.comparisons.length,
  selected_original_functions_current_equal: selectedFrozen.map(([name]) => name),
  counts: [5], covered: 'Held text success after cancellation drains before settlement and cannot launch image; preabort dispatches zero probes; image-held falsy cancellation starts no next model; rejected text preserves original cancellation Error; EventEmitter HTTP disconnect handler aborts and drains text, sends no response and retires both listeners. Busy slot remains held during original work, cancelled run saves no record, successor admitted.',
  boundary: 'AST-selected original functions, controlled probe/config/credential-equality substitute; actual EventEmitter listeners, no native HTTP transport or real provider physical abort. Full current onboarding source differs in clone cleanup outside ten selected functions; no current whole-module acceptance.',
  remaining: 'Never-invoked prepared reservation, actual HTTP/provider cancellation, postcommit reload retry and clone cleanup remain separate.',
  retained_test_relations: relations, preserved: run.preserved,
  formal_dispatch_626: { instruction: '16:04 user formal re-review assignment', disposition: existing.disposition,
    report: 'reviews/w6-dialog626-spreadsheet624-2610.md', original: original.artifact,
    counts: { unchanged_original_w5: 1, error_or_false_by_cleanup_success_or_failure: 4, sdk_original_separate: 15 },
    scope: 'Stable frozen626 already independently executed; Error/false exact primary or ordered [primary,cleanup], one cancellation/removal, listener gone, repeated terminal no repeat. Prior bounded617 excludes this failure. No duplicate rerun.' },
  counting: 'One bounded W6 repair group47 to48. W5 selected greens302 and historical41 first reds/31 W5 findings unchanged; one separate cross-owner task descendant OPEN. No626 or632/634 rerun.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Frozen Onboarding Cancellation Review 2680\n\nACCEPTED_BOUNDED_EVIDENCE frozen6375/5.\n\n' + entry.covered + '\n\n' + entry.boundary + '\n\n' + entry.remaining + '\n\nOriginal6351/2 bytes/mtime preserved. Ten selected functions equal current source; frozen closure copied ' + entry.copied_files + ' files. Existing commit/task controls were previously reviewed; no second full11 rerun or extra group.\n\n16:04 formal626 assignment resolved by existing2610 evidence: unchanged W5 counterexample1/1 plus Error/false x cleanup success/failure4/4 and separate SDK/original15/15 on stable626. Exact original or ordered aggregate errors, no duplicate terminal/remove;617 never accepted this failure.\n\n' + entry.counting + '\n\nTask2650 first-red and cleanup proof retained. W3 owns original execution files; W5 will verify consumer composition against stable W3 delivery. No cross-chat send or production edit.\n');
const runsFile = join(base, 'runs.jsonl');
const before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(runsFile, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: entry.id, source_request: entry.request, status: entry.disposition, report: entry.report, counts: [5], bounded_w6_groups: 48, cross_chat_message_sent: false },
  { request_id: 'W5-2680-FORMAL-626-RECEIPT', source_request: '16:04 formal626 assignment', status: existing.disposition, report: entry.formal_dispatch_626.report,
    counts: entry.formal_dispatch_626.counts, rerun: false, original_red_preserved: true, cross_chat_message_sent: false },
  { request_id: 'W5-2680-TASK2650-W3-STABLE-CONSUMER', source_request: '16:04 task2650 owner assignment', owner: 'W3 execution provider/composition; W5 BackgroundTaskRuntime consumer',
    status: 'AWAIT_STABLE_W3_PROVIDER_DELIVERY',
    request: 'Provide stable exact DetachedShellPort.ts/ExecutionWorldBundle.ts candidate paths and native group lifetime/exit contract. W5 will rerun unchanged2650 Linux counterexample plus2620 simple-child controls on one frozen combined closure. If child.exit remains leader-only, explicitly specify retained native group cleanup authority after exit; BackgroundTaskRuntime.stop currently no-ops completed and killAll selects running, so consumer change needs defined provider group-lifetime receipt rather than guessing a new public interface.',
    first_red: 'W5-2650-linux-task-descendant-a', cleanup_confirmed: true, report: 'reviews/linux-task-descendant-2650.md', cross_chat_message_sent: false },
]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], report: entry.report, selected_w5_green_names: 302, bounded_w6_groups: 48, whole_clause_pass: false }]);
const update = 'Checkpoint2680: formal16:04 assignments consumed.637 frozen independent5/5 accepted bounded, original6351/2 preserved; ten selected functions equal current while unrelated clone drift excluded. W6 groups47 to48, W5 greens302/historical41 reds/31 findings unchanged.626 already verified2610 stable4/4 + unchanged W5 original1/1 + separate15/15; formal dispatch linked, no duplicate rerun.632/634 not repeated. Task2650 first-red/cleanup retained; exact W3 stable provider contract/candidate request recorded before W5 consumer+original Linux combination; no cross-owner edit/send. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2680.json'), JSON.stringify({ exit_code: 0, tests: 5, copied_files: entry.copied_files,
  selected_current_functions_equal: 10, original_red_preserved: true, bounded_w6_groups: 48,
  formal626_reuses_verified2610: true, whole_clause_pass: false, goal_complete: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ tests: 5, copied_files: entry.copied_files, groups: 48, formal626: 'reused verified2610' }));
