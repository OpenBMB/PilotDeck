import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const d = statfsSync(artifacts); assert.ok(d.bavail * d.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, v) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + v.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const runs = [], captures = [], ledger = join(base, 'runs.jsonl'), existing = read(ledger).trimEnd().split('\n').map(JSON.parse);
for (const [folder, expected, pass, disposition, report] of [
  ['r3300-cron-process-writers-3540-a', 1, 0, 'PRESERVED_FIXTURE_CHILD_EXIT_OBSERVATION_FAILURE', 'reviews/cron-process-writers-3550.md'],
  ['r3300-cron-process-writers-3540-b', 1, 0, 'PRESERVED_FIXTURE_MISSING_SCHEDULE_FAILURE', 'reviews/cron-process-writers-3550.md'],
  ['r3300-cron-process-writers-3540-c', 1, 1, 'AUTHOR_EXECUTED_BOUNDARY_CHARACTERIZATION', 'reviews/cron-process-writers-3550.md'],
  ['r3520-fallback-713-a', 7, 7, 'ACCEPTED_BOUNDED_W6_CONSUMER_ONLY', 'reviews/w6-fallback-cleanup-3550.md'],
]) {
  const root = join(artifacts, folder), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!existing.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, pass ? 0 : 1); assert.equal(r.counts.tests, expected); assert.equal(r.counts.pass, pass); assert.deepEqual(r.drift, []);
  for (const line of r.passing) assert.ok(read(r.artifact).split('\n').includes(line));
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  const currentDrift = c.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))));
  if (folder.includes('3540-c')) {
    assert.deepEqual(currentDrift, [c.tests[0]]);
    const emit = f => ts.transpileModule(read(f), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    assert.equal(emit(join(root, c.tests[0])), emit(join(cwd, c.tests[0])));
  }
  if (folder.includes('713')) {
    for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(r.source, f))), f);
    const original = 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts';
    assert.ok(readFileSync(join(root, original)).equals(readFileSync(join(artifacts, 'r3300-standalone-3320-b', original))));
    const selected = 'tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts';
    assert.ok(readFileSync(join(root, selected)).equals(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/automation-fallback-red712/' + selected)));
  }
  r.independent_disposition = disposition; r.review_report = report; r.receipt = receipt;
  replace(receipt, before, JSON.stringify(r, null, 2)); runs.push(r);
  captures.push({ run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact, counts: r.counts, passing: r.passing, current_drift: currentDrift, files: c.files.length });
}
append(ledger, runs);
const processEntry = { id: 'W5-3550-CRON-PROCESS-WRITERS', status: 'AUTHOR_EXECUTED_BOUNDARY_CHARACTERIZATION', report: 'reviews/cron-process-writers-3550.md', captures: captures.slice(0, 3),
  focused_type_diagnostics: 0, focused_type_sources: 1354, earlier_type_diagnostics: 1, type_only_current_edit_emitted_equal: true,
  supported_scope: 'same-process path queue only', observed_distributed_cas: false, new_product_findings: 0, new_green_names: 1, selected_w5_green_names: 335,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const consumer = { id: 'W5-3550-W6-CLEANUP', status: 'ACCEPTED_BOUNDED_W6_CONSUMER_ONLY', report: 'reviews/w6-fallback-cleanup-3550.md', capture: captures[3],
  source_request: 'W6-STANDALONE-CLEANUP-716', supersedes_current_candidate: '709;3530 historical six-case acceptance stays bounded',
  new_w6_repair_groups: 0, bounded_w6_groups: 61, w5_provider_independent_acceptance: false, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/cron-process-writers-3550.jsonl'), JSON.stringify(processEntry));
add(join(base, 'reviews/w6-fallback-cleanup-3550.jsonl'), JSON.stringify(consumer));
add(join(base, processEntry.report), `# W5 Cron Independent Process Writer Boundary3550

3540 c1/1 exit0,fail/cancel/skip0,drift0. Strict sole-root noEmit after ProcessEnv annotation0/1354;original captured c source differs only by that type annotation and emitted JavaScript is equal. Earlier typecheck1 diagnostic retained in this registration. a cancelled because child early exit had no observation path;b then exposed missing required schedule fixture. Both captures retained and excluded from product-red counts. One new characterization name334 to335;W6 groups61/provider10 unchanged.

Two real forked Node processes construct independent native CronTaskStore/CronRuntime objects for the same original project/task. Each original public update uses expectedRevision0 and reaches its own native writeTaskFile gate after reading revision0. Holding only that original boundary preserves original disk bytes. Release process2 and observe real native revision1/message2 commit;release process1 afterwards and observe real native revision1/message1 replace it. Both public calls return updated=true with revision1. Distinct PIDs and exit0/null signals are asserted;test finally terminates only its still-live owned children and awaits exits. No model/channel/Gateway turn is bound or run.

Current module-level taskFileMutationTails serializes native stores sharing a process,as independently characterized1350;it does not serialize these two processes or supply distributed CAS. Atomic temporary-file rename prevents partial JSON in this fixture but cannot make the read/check/write pair atomic between processes. Final cold file retains original task/session/status and last released writer's complete record. No fsync,power-loss,arbitrary timing or distributed-lock guarantee follows.

This is a documented capability boundary,not a new unconditional product defect:the owner must specify whether multiple Cron writer processes for one storage path are supported or require external exclusion. No production protocol change authorized here. Coordinator request names this exact decision;do not promote same-process1350 or this passing boundary assertion to cross-process CAS PASS. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(base, consumer.report), `# W5 Independent W6 Cleanup Follow-Up3550

Frozen713 selected seven cases independently7/7 exit0,fail/cancel/skip0,drift0:two unchanged3320b native originals,four709 consumer controls and one unchanged712 regression. Separate original7120/1 receipt/log bytes+mtime retained. Full author71366/66 is not inherited. Same consumer group61,no duplicate repair increment. W5 authored provider remains independently unaccepted until W4 review.

709 startup rollback already awaited stopGeneration and stored its exact false fallback-stop rejection. Later stop appended the same retained rejection again,changing one false into AggregateError.713 deletes only that second drainFallbackControls collection. New original regression proves startup AggregateError errors[original publication,false] and original cause,then later stop rejects exact false,one native stop invocation,cached stop identity and refused restart. No generic deduplication or retry introduced. Previous3530 six-case result remains historically valid,but is not whole709 acceptance or current713 proof.

Original3320 native submit/close/event assertions pass on713 with original identities/lock/override/files preserved. W5 only independently accepts W6 bundle consumption;provider3460/3490 remains W4's portion. Source/test equality or drift captured in JSONL;full current closure,all66 cases,distinct fallback generation identity,physical refused-close release,full Gateway shutdown and whole clause acceptance unproved. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(artifacts, 'r3300-cron-process-writers-3540-c/typecheck-3550.json'), JSON.stringify({ diagnostics: 0, sources: 1354, prior_diagnostics: 1,
  correction: 'NodeJS.ProcessEnv annotation only;emitted JS equals captured c', session: '99327 terminal exit0' }, null, 2));
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: processEntry.id, status: 'OWNER_CONTRACT_DECISION_REQUESTED_WITH_EXECUTED_BOUNDARY', report: processEntry.report, candidate: captures[2].candidate,
    request: 'Cron owner/coordinator declare supported single-process writer exclusion or allocate distributed CAS/locking contract. Two native processes each update revision0 to1 successfully;no production repair or unconditional new finding by this evidence continuation.', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: consumer.id, status: consumer.status, report: consumer.report, source_request: consumer.source_request, receipt: captures[3].receipt,
    new_w6_repair_groups: 0, bounded_w6_groups: 61, w5_provider_independent_acceptance: false, cross_chat_message_sent: false }
]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3550-BOUNDARIES', production: [], reports: [processEntry.report, consumer.report], selected_w5_green_names: 335,
  bounded_w6_groups: 61, new_product_findings: 0, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl'); let links = 0;
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (['cron/PERSIST/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.process_writers_3550 = { evidence: processEntry, original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
  } else if (['always-on/LIFE/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.w6_cleanup_3550 = { evidence: consumer, native_provider_review: 'W4 pending', original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
  }
} assert.equal(links, 5);
const update = 'Checkpoint3550:713 selected original3320b2+five W6 consumer controls independently7/7,exact712 red retained,single-line duplicate cleanup collection fixed;no new group(61).3540 real two-process native revision0 writers c1/1 exposes both updated=true/revision1,last release overwrites;boundary characterization not distributed CAS PASS/new defect. Types0/1354 after type-only ProcessEnv correction,original c emits equal;fixture a cancellation/b missing schedule retained. W5 name334 to335/provider10 unchanged;owner writer-support decision requested. Goal ACTIVE,W5 provider independent W4 review still pending.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ captures: captures.length, links, selected_w5_green_names: 335, bounded_w6_groups: 61 }));
