import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(artifacts); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const report = 'reviews/authorized-repairs-3490.md', runs = [], captures = [], ledger = join(base, 'runs.jsonl');
const existing = read(ledger).trimEnd().split('\n').map(JSON.parse);
for (const [name, count, pass] of [['cron-repair-3470-a', 2, 0], ['cron-repair-3470-b', 2, 2], ['fallback-provider-3480-a', 3, 3], ['cron-original-3340-repaired-a', 1, 1], ['cron-0715-control-repaired-a', 1, 1]]) {
  const root = join(artifacts, 'r3300-' + name), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!existing.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, pass ? 0 : 1);
  assert.deepEqual(r.counts, { tests: count, pass, fail: count - pass, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
  for (const line of r.passing) assert.ok(read(r.artifact).split('\n').includes(line));
  for (const f of c.files.filter(f => !f.startsWith('tests/'))) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
  r.receipt = receipt; r.review_report = report; r.independent_disposition = pass ? 'AUTHOR_FIXED_PENDING_NONAUTHOR_REVIEW' : 'PRESERVED_FIXTURE_FAILURE';
  replace(receipt, before, JSON.stringify(r, null, 2)); runs.push(r);
  captures.push({ run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact, counts: r.counts, passing: r.passing, files: c.files.length });
}
append(ledger, runs);
const production = ['src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts', 'src/always-on/runtime/createApplyHandler.ts'];
const baseline = ['r3300-manifest-values-3420-a', 'r3300-manifest-values-3420-a', 'r3300-standalone-3320-b'];
const diffs = production.map((file, i) => {
  const before = join(artifacts, baseline[i], file), after = join(cwd, file);
  const r = spawnSync('diff', ['-u', before, after], { encoding: 'utf8' }); assert.equal(r.status, 1); return r.stdout;
}).join('\n');
add(join(base, 'reviews/authorized-repair-delta-3490.patch'), diffs);
const preserved = [];
for (const folder of ['r3300-standalone-3320-a', 'r3300-standalone-3320-b', 'r3300-history-order-3340-a', 'r3300-manifest-values-3420-a']) {
  const root = join(artifacts, folder), receipt = join(root, 'receipt.json'), r = JSON.parse(read(receipt)), c = JSON.parse(read(r.candidate));
  assert.equal(r.counts.pass, folder.includes('3420') ? 1 : 0);
  preserved.push({ receipt, counts: r.counts, test: join(root, c.tests[0]), artifact: r.artifact, artifact_mtime_ms: statSync(r.artifact).mtimeMs,
    test_mtime_ms: statSync(join(root, c.tests[0])).mtimeMs });
}
assert.ok(readFileSync(join(artifacts, 'r3300-history-order-3340-a/tests/nonfrontend-conformance/W5-cron-history-order-3340.spec.ts')).equals(readFileSync(join(cwd, 'tests/nonfrontend-conformance/W5-cron-history-order-3340.spec.ts'))));
const entry = { id: 'W5-3490-AUTHORIZED-REPAIRS', status: 'AUTHOR_FIXED_PENDING_NONAUTHOR_REVIEW', authority: 'Coordinator20:16 explicit delegation', report,
  production, scoped_delta: 'reviews/authorized-repair-delta-3490.patch', captures, preserved,
  focused_type_diagnostics: 0, focused_type_sources: 1381, focused_type_roots: ['tests/nonfrontend-conformance/W5-cron-repair-3470.spec.ts', 'tests/nonfrontend-conformance/W5-fallback-provider-drain-3480.spec.ts'],
  prior_selected_w5_green_names: 328, new_author_repair_test_names: 5, selected_w5_green_names: 333, original_red_repair_pass_counted_as_new_coverage: false,
  bounded_w6_groups: 60, independent_acceptance: false, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/authorized-repairs-3490.jsonl'), JSON.stringify(entry));
add(join(base, report), `# W5 Authorized Cron And Fallback Repairs3490

AUTHOR_FIXED_PENDING_NONAUTHOR_REVIEW under coordinator20:16. W5 owns exactly three production changes:global CronManager history truncation,six Cron manifest method additions,and createApplyHandler fallback lifecycle API. This supersedes earlier evidence-only/no-production restriction only for these named portions. Existing dirty manager/runtime lifecycle work is preserved;exact incremental delta against captured3420/3320 sources is authorized-repair-delta-3490.patch. No bundle/shared dependency/source outside those three files edited by W5. Goal unchanged ACTIVE.

CronManager unscoped includeHistory reads each loaded runtime with Infinity before startedAt descending global sort and caller limit. Native store already reads full file then slices/reverses,so store ordering/protocol and scoped list remain unchanged.3470 b2/2 verifies global limits0/1/2/3 over out-of-start-order completion,scoped last-append semantics,unchanged bytes/mtime,no-history omission and AST-derived six controls in both frozen native manifests. a0/2 retained:wrong expected store reversal and selecting borrowed assembly[0] were fixture errors. Actual owner record selection corrected. No store sort repair.

Unchanged original3340 body now1/1 in a separate repaired candidate;original3340 red capture remains0/1. Exact0715 sorted-input/duplicate-task owner control selected alone1/1;its historical accepted candidate remains bounded. No E suites or broad local-obligation suite rerun.3420 old characterization/source capture remains1/1 proving pre-fix omissions;new3470 manifest assertion is separate,not edited3420 into a pass for changed expectations.

Fallback API announced in3460 before implementation:createApplyHandler returns callable ApplyHandler with stop():Promise<void>;native standalone control exposes same stop. Admission enters pending before provider acquisition. stop synchronously seals,reuses promise,allSettled joins original admitted operations and aggregates their rejection reasons. Each fire run finally awaits original drainEvents after native close/override deletion/lock release. Existing domain append error handling remains advisory,no invented append retry or borrowed resource disposal. Late apply refuses before provider.create. W6 must retain/stop the original fallback instance;W5 did not edit ProjectAutomationBundle.

3480 provider-only3/3 proves immediate stop after admission waits held original submit,then held close and lock;cached stop identity and late no-acquisition refusal;original unknown/cycle status preserved;held native event appends keep apply/stop pending until both persist;original acquisition refusal aggregates unchanged Error and cached rejected stop. No full bundle acceptance or physical resource-release-after-refused-close claim. Original3320a/b remain,combined repair awaits frozen W6 consumer. W4 reviews W5 production portions;W5 may independently review W6 portion only.

Focused strict noEmit on two new roots0/1381,terminal session10929. Seven passing assertions across four separate captures(2,3,1,1),not synthetic suite. Five new author repair test names move selected W5 coverage328 to333;the same original red's repaired pass and0715 reused name are not recounted. W6 bounded groups60/provider10 unchanged. Independent acceptance false;all whole clauses/current closure false. Windows USER_EXCLUDED_NOT_TESTED.

W4 stable exact candidates:r3300-cron-repair-3470-b(2),r3300-fallback-provider-3480-a(3),r3300-cron-original-3340-repaired-a(1),r3300-cron-0715-control-repaired-a(1),each under /Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5 with candidate.json/receipt.json/test.log. Original reds remain open pending nonauthor disposition. Remaining native HTTP upgrade,durable domain query,physical close refusal cleanup and distributed writers contract work remains separate.
`);
add(join(artifacts, 'r3300-cron-repair-3470-b/typecheck-3490.json'), JSON.stringify({ diagnostics: 0, sources: 1381, roots: entry.focused_type_roots, profile: 'Workspace strict/noEmit two repair roots;10929 terminal exit0;frozen behavior separate' }, null, 2));
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: entry.status, report, source_requests: ['W5-3350-CRON-HISTORY-ORDER', 'W5-3360-MANIFEST-METADATA-OWNER', 'W5-3460-AO-FALLBACK-API'],
  api_ready: 'native standalone control.stop():Promise<void> and callable apply.stop();retain exact instance', candidate_roots: captures.filter(x => x.counts.pass).map(x => x.candidate), reviewer: 'W4 for W5 production;W5 only reviews W6 consumer', cross_chat_message_sent: false, independent_acceptance: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [entry]);
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const r = JSON.parse(before);
  if (!['cron/QUERY/BEHAVIOR', 'cron/MAN/BEHAVIOR', 'cron/MAN/INVENTORY', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(r.subrequirement_id)) continue;
  r.authorized_repair_3490 = { evidence: entry, original_remaining_preserved: r.remaining, independently_accepted: false }; replace(clauses, before, JSON.stringify(r)); links++;
}
const update = 'Checkpoint3490:coordinator20:16 authorized exactly CronManager global pre-limit repair,six Cron MAN additions and W5 native fallback lifecycle API.3470 b2/2,3480 provider3/3,unchanged3340 repaired1/1,exact0715 control1/1 separately;two repair roots types0/1381. Original3340/3320 reds and3420 characterization preserved. API3460 announced before source edit;W6 bundle untouched. Author-fixed pending nonauthor W4 review,never self-independent acceptance. Five new repair names328 to333;W6 groups60/provider10 unchanged,whole clauses false. Exact delta and four stable sparse candidates registered;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ captures: captures.length, links, selected_w5_green_names: 333, independent_acceptance: false }));
