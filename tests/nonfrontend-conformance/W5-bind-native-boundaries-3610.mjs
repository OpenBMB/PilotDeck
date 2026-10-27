import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, v) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + v.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const existing = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse); assert.equal(existing.length, 633);
const entries = [];
for (const [folder, pass, disposition, report] of [
  ['r3300-native-observer-refusal-3590-a', 0, 'PRESERVED_FIXTURE_WRONG_APPLY_STATUS_EXPECTATION', 'reviews/native-observer-refusal-3610.md'],
  ['r3300-native-observer-refusal-3590-b', 1, 'AUTHOR_EXECUTED_PENDING_NONAUTHOR_REVIEW', 'reviews/native-observer-refusal-3610.md'],
  ['r3300-native-application-shutdown-3600-a', 1, 'AUTHOR_EXECUTED_PENDING_NONAUTHOR_REVIEW', 'reviews/native-application-shutdown-3610.md'],
]) {
  const root = join(artifacts, folder), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!existing.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, pass ? 0 : 1);
  assert.deepEqual(r.counts, { tests: 1, pass, fail: 1 - pass, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
  for (const line of [...r.passing, ...r.failing]) assert.ok(read(r.artifact).split('\n').includes(line));
  const drift = c.files.filter(f => !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))));
  if (folder.endsWith('3590-b')) {
    assert.deepEqual(drift, [c.tests[0]]);
    const emit = f => ts.transpileModule(read(f), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    assert.equal(emit(join(root, c.tests[0])), emit(join(cwd, c.tests[0])));
  }
  r.receipt = receipt; r.independent_disposition = disposition; r.review_report = report;
  replace(receipt, before, JSON.stringify(r, null, 2)); entries.push({ ...r, current_drift: drift, captured_files: c.files.length });
}
append(join(base, 'runs.jsonl'), entries);
const observer = { id: 'W5-3610-NATIVE-OBSERVER-REFUSAL', captures: entries.slice(0, 2), focused_type_diagnostics: 0, focused_type_sources: 1380,
  earlier_fixture_type_diagnostics: 2, type_only_current_edit_emitted_equal: true, new_w5_names: 1, independent_acceptance: false, whole_clause_pass: false };
const shutdown = { id: 'W5-3610-NATIVE-APPLICATION-SHUTDOWN', capture: entries[2], focused_type_diagnostics: 0, focused_type_sources: 1489,
  new_w5_names: 1, independent_acceptance: false, whole_clause_pass: false };
add(join(base, 'reviews/native-observer-refusal-3610.jsonl'), JSON.stringify(observer));
add(join(base, 'reviews/native-application-shutdown-3610.jsonl'), JSON.stringify(shutdown));
add(join(base, 'reviews/native-observer-refusal-3610.md'), `# W5 Native Observer Refusal3610

3590 b1/1 exit0,fail/cancel/skip0,drift0;focused strict noEmit0/1380. Earlier a0/1 expected nonexistent applied status;native successful apply restores original active status. That fixture failure and source/log remain separate,not product red. Typecheck initially found two diagnostics from calling native readEvents through append-only Port;type assertion/import correction emits byte-equal JavaScript to captured b,so no behavior rerun. One new W5 name336 to337;provider10/W6 groups61 unchanged.

Native future Cron task create commits revision0;native standalone AO apply performs exactly one controlled successful turn and original close,restores cycle active,removes override/lock,and persists apply_started/apply_completed. Shared RuntimeEntityStore's selected downstream emit throws original Error twice;flush separately throws once. Commands still return original successful receipts and cold native Cron record remains revision0. No observation retry or business resend;two emissions,one flush,one submit,one close stay exact.

Production createEntityQuery over that same native sink returns one confirmed record for each cron.task and always-on.phase,with memory/incomplete,downstream_failed and memory_history_process_local. Query leaves original task/cycle/event bytes+mtime and raw records unchanged. Thus confirmed domain observation is not a durable downstream receipt;observer failure is explicit completeness gap and does not rewrite the native owner result. Does not cover async downstream emit contract,actual durable observer backend,fsync or full Gateway wire. Uses W5 authored provider3490,so independent W4 review pending. Windows USER_EXCLUDED_NOT_TESTED;whole clauses false;goal ACTIVE.
`);
add(join(base, 'reviews/native-application-shutdown-3610.md'), `# W5 Native Application Shutdown3610

3600 exact1/1 exit0,fail/cancel/skip0,drift0;strict sole-root noEmit0/1489. One new W5 name337 to338;provider10/W6 groups61 unchanged. Reuses3320 submit/close ownership and3500 refusal characterization instead of rerunning them;adds actual application shutdown composition boundary absent from original callback-only tests/cli/pilotdeck-server-shutdown-bundle.spec.ts.

Original ProjectAutomationBundle native fallback reaches actual InProcessGateway.submitTurn,SessionRouter and AgentHandle with a controlled AgentSession. An owned real file descriptor belongs to handle onDispose. Application PilotDeckServerShutdownBundle.stop returns one cached Promise;held original submit keeps shutdown pending and old control sealed. After submit release,native Gateway.closeSession reaches held handle close:handle draining,descriptor still open,discovery lock still present,and no downstream server/flush/Gateway/telemetry callback has run.

Release native close;one submit/one close,handle disposed,descriptor EBADF,override/lock absent,router cache0. Exact order is native-close,server,flush,gateway,telemetry. Gateway callback awaits actual disposeAsync then original router.shutdown. No session acquired after stop. Finally releases original gates and drains only owned resources.

Server/channel/telemetry callbacks are controlled and no network server or platform channel is started. This is actual Gateway/Router/Handle/native fallback plus original shutdown coordinator,not full createLocalGateway resource graph/model provider/process exit or physical refused-close guarantee.3500's failed descriptor outcomes remain distinct. W5 provider author cannot independently accept this chain;W4 review pending. Windows USER_EXCLUDED_NOT_TESTED;whole clauses/current complete closure false;goal ACTIVE.
`);
add(join(entries[1].cwd, 'typecheck-3610.json'), JSON.stringify({ diagnostics: 0, sources: 1380, prior_diagnostics: 2, emitted_runtime_equal: true, session: '42152 terminal exit0' }, null, 2));
add(join(entries[2].cwd, 'typecheck-3610.json'), JSON.stringify({ diagnostics: 0, sources: 1489, session: '75919 terminal exit0' }, null, 2));
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (['cron/UNI-06/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR', 'cron/OBS/BEHAVIOR', 'always-on/OBS/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.observer_refusal_3610 = { evidence: observer, original_remaining_preserved: row.remaining }; links++;
  } else if (['always-on/LIFE/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.application_shutdown_3610 = { evidence: shutdown, original_remaining_preserved: row.remaining }; links++;
  } else continue;
  replace(clauses, before, JSON.stringify(row));
} assert.ok(links >= 4);
append(join(base, 'coordination-requests.jsonl'), [observer, shutdown].map((entry, i) => ({ request_id: entry.id,
  status: 'STABLE_AUTHOR_EVIDENCE_READY_FOR_W4', report: i ? entries[2].review_report : entries[1].review_report,
  receipt: i ? entries[2].receipt : entries[1].receipt, request: 'Review exact original native chain only;provider3490 remains separately pending. No provider resend/full suite.',
  independent_acceptance: false, cross_chat_message_sent: false, whole_clause_pass: false })));
append(join(base, 'changes.jsonl'), [{ id: 'W5-3610-NATIVE-BOUNDARIES', production: [], runs: entries.map(r => r.run_id), selected_w5_green_names: 338,
  bounded_w6_groups: 61, new_product_findings: 0, whole_clause_pass: false }]);
const update = 'Checkpoint3610:3590 observer refusal b1/1/types0/1380 retains native Cron/AO receipts and explicit incomplete/downstream_failed query,no retry;a wrong applied-status fixture retained,type-only native reader correction emits equal.3600 actual fallback->Gateway/Router/Handle->application shutdown1/1/types0/1489 holds downstream teardown until original close and descriptor release. W5 names336 to338;W6 groups61/provider10 unchanged.636 unique runs/531 clauses/152 queue rows;both author chains W4 pending. Writer support-topology question pending,no default exclusion;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
const mapping = join(base, 'reviews/automation-query-source-map-3580.md');
const mappingLine = read(mapping).split('\n').find(line => line.startsWith('Remaining local minimum:'));
replace(mapping, mappingLine, mappingLine.replace('Remaining local minimum:original native producer with selected downstream observer refusal,verify durable command receipt stays authoritative and live query reports downstream_failed without retry.',
  'Completed3610:3590 b executes original native Cron/AO producer with selected downstream observer refusal,durable command receipt preserved and live query reports downstream_failed without retry;exact report native-observer-refusal-3610.md.'));
const handoff = join(base, 'reviews/remaining-handoff-3360.md');
const handoffLine = read(handoff).split('\n').find(line => line.startsWith('Next local evidence:'));
replace(handoff, handoffLine, handoffLine.replace('Next local evidence:downstream observation refusal for native Cron/AO producer with durable receipt/no retry and explicit query gap.',
  'Completed3610:downstream observation refusal3590 and actual fallback/Gateway application shutdown3600,each1/1 and focused types0;exact W4 candidates registered. Continue requirement-by-requirement source mapping for further uncovered public/lifecycle/config boundaries;do not treat these two additions as goal completion.'));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: entries.length, links, names: 338, groups: 61 }));
