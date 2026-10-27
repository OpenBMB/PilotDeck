import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const host = json(join(artifacts, 'W5/r1710-frozen679-a/receipt.json')), automation = json(join(artifacts, 'W5/r1710-frozen682-a/receipt.json'));
for (const [run, count] of [[host, 17], [automation, 32]]) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, count]]);
  for (const row of run.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); }
}
const hostTest = 'tests/nonfrontend-conformance/W6-remediation-main-late-server.spec.mjs';
const hostOld = read(join(artifacts, 'W6/remediation/repair676', hostTest));
const hostExpected = hostOld.replace("'bind-close-failure', 'setter-error']", "'bind-close-failure', 'setter-error', 'bind-abort']")
  .replace("bindServer() { events.push('bind'); throw primary; }", "bindServer() { events.push('bind'); if (scene === 'bind-abort') { host.emit('SIGTERM'); return; } throw primary; }")
  .replace("scene.startsWith('cancel') ? abortReason : primary", "scene.startsWith('cancel') || scene === 'bind-abort' ? abortReason : primary");
assert.equal(read(join(host.cwd, hostTest)), hostExpected, 'Six original assertions unchanged;seventh bind-time cancellation appended');
const falsyTest = 'tests/nonfrontend-conformance/W6-remediation-automation-falsy.spec.ts';
assert.ok(read(join(automation.cwd, falsyTest)).startsWith(read(join(artifacts, 'W6/remediation/repair680', falsyTest))), 'Original twelve falsy assertion bodies retained');
const overlap = json(join(artifacts, 'W5/r3080-overlap-b/receipt.json'));
assert.equal(overlap.exit_code, 0); assert.deepEqual(overlap.drift, []); assert.deepEqual(overlap.executions.map(row => [row.exit_code, row.passing.length]), [[0, 1]]);
assert.ok(read(overlap.executions[0].artifact).includes('"stopReturnedWhileReplacementHeld":false,"cronPublishedAfterStop":false,"replacementPublished":false'));
for (const file of ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/storage/CronTaskStore.ts'])
  assert.ok(readFileSync(join(overlap.cwd, 'contract682', file)).equals(readFileSync(join(automation.cwd, file))), file);
const entries = [
  { id: 'W5-3100-W6-LATE-SERVER', report: 'reviews/w6-late-server-3100.md', request: 'W6-MAIN-LATE-SERVER-ROLLBACK-679', run: host, count: 17, groups: 56,
    relations: ['src/cli/pilotdeck.ts', 'src/cli/PilotDeckServerBootstrapBundle.ts'],
    covered: 'Seven actual native loopback-listener scenes execute original main/bootstrap through controlled VM dependencies. Late returned server cancellation,Error/false binding failure,setter failure and bind-time cancellation call exact returned close once;main and dependent automation/Gateway/KM cleanup stay pending while close held and native listener still accepts. Physical close precedes dependent rollback and ECONNREFUSED;original Error/false/AbortError or ordered primary+close AggregateError/cause retained;startup signal listeners retire. Ten unchanged CLI/TUI/falsy cleanup controls pass. Original six red676 assertion bodies retained;only seventh bind-time abort and its scene input added. Original six red676 and expanded678 failure logs preserved.',
    remaining: 'Controlled main host/VM signal emitter/native test listener,not native OS CLI signal delivery,production Web/channel listener initialization,actual Python service,provider/business receipt or never-settling close. No current full closure acceptance;frozen679 scope only.' },
  { id: 'W5-3100-W6-AUTOMATION-FALSY', report: 'reviews/w6-automation-falsy-3100.md', request: 'W6-AUTOMATION-FALSY-AND-2830-CURRENT-682', run: automation, count: 32, groups: 57,
    relations: ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/storage/CronTaskStore.ts'],
    covered: 'Sixteen original automation failure-value controls preserve exact undefined/false/0/empty/null final rejection,cached Promise/failed restart,prior-stop refusal before replacement,required undefined/false startup or reload primary and ordered cleanup/cause. Held replacement then undefined/false final cleanup remains pending until admission drains. Thirteen original bundle controls plus three native2830 successful/failed replacement/start-stop-restart pass. Original680 twelve assertion bodies retained verbatim as prefix;four controls appended. W5 exact3080 derivative additionally passes1/1 on frozen682 with original three target fields false and durable task/store ownership. Latest682 bundle/native manager/store relation exact;frozen675 original red-to-derivative relation3090 retained without rerun.',
    remaining: 'Controlled failure providers plus native future-task lifecycle,not actual active AgentLoop/model/business shutdown. Literal original2830 remains unchanged red0/1 due poststop manager read;never relabeled green. Frozen682 acceptance does not cover later source edits,arbitrary publication callback or partial restoration failures,whole clause or full objective.' },
];
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const queue = [], changes = [], ledger = join(base, 'runs.jsonl');
for (const item of entries) {
  const { run, ...data } = item;
  const entry = { ...data, disposition: 'ACCEPTED_BOUNDED_REPAIR', run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
    preserved: run.preserved, captured_files: run.comparisons.length, source: run.source,
    current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file)))).map(({ file }) => file),
    whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
  add(join(base, item.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
  add(join(base, item.report), '# W5 Independent Frozen' + (item === entries[0] ? '679' : '682') + ' Review3100\n\nACCEPTED_BOUNDED_REPAIR ' + item.count + '/' + item.count + '.\n\n' + item.covered + '\n\n' + item.remaining + '\n\nCaptured' + entry.captured_files + '/current drift' + JSON.stringify(entry.current_drift) + ';original logs bytes/mtime retained. W6 groups now' + item.groups + ';W5 selected names320/historical41 first reds31 findings unchanged. No production/provider/shared build/cross-chat sends. Goal active.\n');
  const before = read(ledger).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id);
  run.independent_disposition = entry.disposition; run.review_report = item.report; replace(ledger, before, JSON.stringify(run));
  queue.push({ request_id: item.id, status: entry.disposition, source_request: item.request, report: item.report, run_id: run.run_id, bounded_w6_groups: item.groups, cross_chat_message_sent: false });
  changes.push({ id: item.id, production: [], report: item.report, bounded_w6_groups: item.groups, selected_w5_green_names: 320, new_groups: 1, whole_clause_pass: false });
}
queue.push({ request_id: 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP', status: 'INDEPENDENTLY_ACCEPTED_BOUNDED_LATEST682', report: entries[1].report,
  original_relation: '3090 frozen675 original red retained/old derivative0/1 ->6751/1', latest_derivative: overlap.run_id, latest_native_controls: '68232/32 includes native3',
  original_fixture_status: 'UNCHANGED_RED_0_OF_1_POSTSTOP_DRAINING_REFUSAL', whole_clause_pass: false, cross_chat_message_sent: false });
append(join(base, 'coordination-requests.jsonl'), queue); append(join(base, 'changes.jsonl'), changes);
const update = 'Checkpoint3100: independent frozen67917/17 and68232/32 accepted bounded,new W6 groups55 to57. Original six server reds plus expanded bind-abort and original twelve falsy bodies retained;five logs bytes/mtime preserved. W5 exact2830 derivative on latest6821/1/no late publication,old/frozen675 relation3090 reused;literal original0/1 stays red poststop draining. W5 names320/historical41 reds31 findings unchanged. Native listener/controlled host+providers limits explicit. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(base, 'reviews/validation-3100.json'), JSON.stringify({ exit_code: 0, frozen679: 17, frozen682: 32, latest682_derivative: 1, preserved_logs: 5,
  bounded_w6_groups: 57, selected_w5_green_names: 320, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ frozen679: 17, frozen682: 32, latest_derivative: 1, groups: 57, names: 320 }));
