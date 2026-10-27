import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(artifacts); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = file => readFileSync(file, 'utf8');
let patch = '*** Begin Patch\n';
function add(file, value) {
  assert.ok(!existsSync(file), file);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n')
    + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n';
}
function append(file, rows) {
  const last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n'));
}
const ledger = join(base, 'runs.jsonl');
const existing = read(ledger).trimEnd().split('\n').map(JSON.parse);
const runs = [], captures = [];
for (const [name, count, report, disposition] of [
  ['r3290-lifecycle693-a', 7, 'reviews/w6-waiters-independent-3310.md', 'ACCEPTED_BOUNDED_REPAIR'],
  ['r3290-lifecycle695-a', 1, 'reviews/w6-waiters-independent-3310.md', 'ACCEPTED_BOUNDED_SUPPLEMENT'],
  ['r3300-storage-boundaries-a', 3, 'reviews/storage-boundaries-3310.md', 'AUTHOR_EXECUTED_BOUNDED'],
]) {
  const root = join(artifacts, name), file = join(root, 'receipt.json');
  const before = read(file).trimEnd(), run = JSON.parse(before), candidate = JSON.parse(read(run.candidate));
  assert.equal(run.exit_code, 0);
  assert.deepEqual(run.counts, { tests: count, pass: count, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.equal(run.passing.length, count);
  assert.ok(!existing.some(r => r.run_id === run.run_id));
  const log = read(run.artifact);
  for (const line of run.passing) assert.ok(log.split('\n').includes(line));
  for (const item of run.preserved ?? []) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtimeMs, item.mtime_ms);
  }
  for (const selected of candidate.files) assert.ok(readFileSync(join(root, selected)).equals(readFileSync(join(run.source, selected))), selected);
  const currentDrift = candidate.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f))));
  run.independent_disposition = disposition; run.review_report = report; run.receipt = file;
  replace(file, before, JSON.stringify(run, null, 2)); runs.push(run);
  captures.push({ run_id: run.run_id, receipt: file, counts: run.counts, source: run.source,
    files: candidate.files.length, source_bytes: candidate.source_bytes, current_drift: currentDrift });
}
append(ledger, runs);
const w6 = { id: 'W5-3310-W6-WAITERS-693-695', status: 'ACCEPTED_BOUNDED_REPAIR',
  source_requests: ['W6-AUTOMATION-STOP-WAITERS-694', 'W6-AUTOMATION-MULTIPLE-CLEANUP-695'],
  report: 'reviews/w6-waiters-independent-3310.md', captures: captures.slice(0, 2),
  new_groups: 1, bounded_w6_groups: 60, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const storage = { id: 'W5-3310-STORAGE-3300', status: 'AUTHOR_EXECUTED_BOUNDED',
  report: 'reviews/storage-boundaries-3310.md', capture: captures[2],
  assertions: runs[2].passing.map(l => l.replace(/^ok \d+ - /, '')),
  focused_type_diagnostics: 0, focused_type_sources: 1358,
  type_profile: 'Observed workspace strict TypeScript/noEmit with only W5-automation-storage-boundaries-3300.spec.ts as root; frozen behavioral capture checked separately.',
  clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'],
  selected_w5_green_names: 325, new_green_names: 3, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/w6-waiters-independent-3310.jsonl'), JSON.stringify(w6));
add(join(base, 'reviews/storage-boundaries-3310.jsonl'), JSON.stringify(storage));
add(join(base, w6.report), `# W5 Independent Stop Waiter693 And Multiple695 Review3310

ACCEPTED_BOUNDED_REPAIR: frozen693 selected7/7 and frozen695 supplement1/1 separately exit0,fail/cancel/skip0,drift0. One new bounded W6 group59 to60;695 does not add a group. Author69362/62 and69514/14 remain separate author evidence. Prior3210 acceptance is historical and is not inherited as execution of693.

Source relation uses reviews/w6-waiter-source-3240 and w6-multiple-source-3260. Frozen693 retains byte-equal original692 test and691 twelve-body prefix;its production change versus689 captures previousStop,awaits it,rejects a newer different stop,and clears only the exact awaited Promise.695 production bundle equals693 and retains the thirteen-body prefix. Original6860/6,6886/10 and69212/13 logs are byte-equal to retained copies and original mtimes unchanged at binding.

W5-3290-lifecycle693-a executes synchronous start/stop callback reentry,native Cron/AO fresh-manager restart,direct and queued native partial-start retry,and old waiter/newer stop generation ownership. W5-3290-lifecycle695-a executes only ordered multiple startup rollback failures including undefined/false;queued calls preserve ordered errors while cached stop/restart identity is asserted separately. Exact selections,TAP,source closures and drift are in companion JSONL and original receipts. Runs are serial,cache disabled,borrowed dependencies read-only,minimum before-run15956979712 bytes;no build or whole-tree snapshot.

Acceptance covers these selected assertions on frozen source only. Later current drift is listed explicitly;no full current closure,active business/channel dispatch,standalone fallback drain,full application shutdown or full facet acceptance.696 seven facet links remain author partial links. Windows USER_EXCLUDED_NOT_TESTED. A2A697 has no independent frozen delivery here and remains a source/scope request. No production repair or cross-chat message.
`);
add(join(base, storage.report), `# W5 Native Storage Boundaries3300 Registration3310

AUTHOR_EXECUTED_BOUNDED W5-3300-storage-boundaries-a3/3 exit0,fail/cancel/skip0,drift0. Workspace strict focused noEmit check returned0 diagnostics across1358 sources. Three new selected W5 names322 to325;historical41 first-red assertions31 findings/provider sends10 unchanged. Independent W4 review pending for this exact capture.

The native Cron discovery assertion extracts and sorts the union of task projectKey,valid history-line projectKey and canonical .cwd identity;duplicate identities deduplicate,malformed JSON history lines and regular directory entries are tolerated. Original three input bytes/mtimes remain unchanged. A native .cwd directory rejects EISDIR without rewriting inputs. The task JSON is intentionally an extraction fixture,not a valid complete task-store schema or recovery proof.

The native Cron startup assertion begins with history-only storage and an empty unstarted unscoped query. Native manager.start discovers the original project/run,writes .cwd and migration-v1 metadata,and exposes the exact normalized original run. No submit/abort/close effect occurs. It checks normalized history identity,not history-byte preservation through migration. Manager stops in finally.

The native AO direct-store assertion reads next-day normalized budget0 while original bytes/mtime stay unchanged. markFireStarted persists next-day budget1,original plan/cycle and new run;an unknown optional field is dropped. Supported outcome sequence failed/result_unknown/failed/aborted/no_plan/executed produces failure counters3/0/1/0/0/0 while budget/run/cycle remain stable. This is direct store transition evidence,not scheduler behavior,cross-process transaction/atomicity or an obligation to preserve unknown optional fields.

Exact original receipt,candidate and TAP are in the companion JSONL. Binding rechecked captured files against source;current drift is explicit. Minimal runtime closure,no shared build/cache/dependency mutation. Windows USER_EXCLUDED_NOT_TESTED. Four requirement attachments preserve original remaining text and whole-clause false. Native query/source analysis3220 and state analysis3250 remain complementary evidence. Goal ACTIVE;standalone3150,manifest reconciliation and named provider/Linux prerequisites remain open.
`);
const clauses = join(base, 'clauses.jsonl'); let links = 0;
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!storage.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.storage_boundaries_3300);
  row.storage_boundaries_3300 = { report: storage.report, evidence: storage.capture, assertions: storage.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); links++;
}
assert.equal(links, 4);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: w6.id, status: w6.status, report: w6.report, runs: runs.slice(0, 2).map(r => r.run_id), new_groups: 1, bounded_w6_groups: 60, cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: storage.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report: storage.report, run_id: runs[2].run_id,
    candidate: runs[2].candidate, receipt: runs[2].receipt, artifact: runs[2].artifact, independent_review: 'W4 pending exact3300 capture3/3;native extraction/startup/direct-store bounds', cross_chat_message_sent: false },
]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3310-BINDING', production: [], reports: [w6.report, storage.report],
  selected_w5_green_names: 325, bounded_w6_groups: 60, historical_first_red_assertions: 41, w5_findings: 31, provider_sends: 10, whole_clause_pass: false }]);
const update = 'Checkpoint3310: bound frozen693 selected7/7 plus695 supplement1/1 independently,one W6 group59 to60;original686/688/692 bytes+mtime retained,current drift excluded.3300 native discovery/startup/direct AO state3/3 with focused strict types0/1358,four bounded attachments,W4 exact candidate pending. W5 names322 to325;historical41 reds31 findings/provider10 unchanged. Coordinator disk release supersedes earlier named-scope pause;>=10GiB/single runner applies. Standalone3150 next;manifest metadata/A2A frozen delivery/provider/Linux prerequisites remain open;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: runs.map(r => r.run_id), links, w5: 325, w6: 60 }));
