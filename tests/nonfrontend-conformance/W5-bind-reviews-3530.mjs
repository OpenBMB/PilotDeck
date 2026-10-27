import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(artifacts); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, v) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + v.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const root = join(artifacts, 'r3520-fallback-709-a'), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
assert.equal(r.exit_code, 0); assert.deepEqual(r.counts, { tests: 6, pass: 6, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
for (const line of r.passing) assert.ok(read(r.artifact).split('\n').includes(line));
for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(r.source, f))), f);
for (const p of r.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const redRoot = join(artifacts, 'r3300-standalone-3320-b'), originalTest = 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts';
assert.ok(readFileSync(join(root, originalTest)).equals(readFileSync(join(redRoot, originalTest))));
assert.equal(JSON.parse(read(join(redRoot, 'receipt.json'))).counts.fail, 2);
const checkedFiles = ['src/cli/ProjectAutomationBundle.ts', 'src/always-on/runtime/createApplyHandler.ts', originalTest];
const checkedEqual = checkedFiles.filter(f => readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))));
const drift = c.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))));
r.independent_disposition = 'ACCEPTED_BOUNDED_W6_CONSUMER_ONLY'; r.review_report = 'reviews/w6-fallback-independent-3530.md'; r.receipt = receipt;
replace(receipt, before, JSON.stringify(r, null, 2)); append(join(base, 'runs.jsonl'), [r]);
const consumer = { id: 'W5-3530-W6-FALLBACK', status: r.independent_disposition, source_request: 'W6-STANDALONE-DRAIN-REVIEW-711', report: r.review_report,
  run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact, counts: r.counts, passing: r.passing,
  checked_current_equal: checkedEqual, current_drift: drift, bounded_w6_groups: 61, new_w6_repair_groups: 1,
  w5_provider_independent_acceptance: false, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/w6-fallback-independent-3530.jsonl'), JSON.stringify(consumer));
add(join(base, consumer.report), `# W5 Independent W6 Fallback Consumer3530

ACCEPTED_BOUNDED_W6_CONSUMER_ONLY. Frozen709 exact two original3320b names plus four W6 standalone-consumer names independently6/6 exit0,fail/cancel/skip0,drift0. One W6 consumer repair group60 to61;W5 selected334/provider10 unchanged. Author70965/65 is not inherited. Independent original tests byte-equal3320b;original red0/2 and author receipt/log/candidate bytes+mtimes retained. Current source/test equality and drift are listed in JSONL. W6 appended another test and changed bundle during registration;later changes are excluded,not a full current closure certification.

Exact original native disabled-AO scenarios now observe stop pending during admitted submit and original close,with original lock/override/session/unknown cycle and unchanged plan/project files. Separate held original event appends keep stop pending with zero persisted facts,then exactly apply_started/apply_completed persist. These execution facts establish combined observed behavior but do not let W5 independently accept its authored provider;that portion remains W4 review. Original a and b are not rewritten.

W6-only source delta retains original fallback handles in a Map,seals native stop synchronously after caching bundle stop promise,unpublishes Gateway controls and joins drain on stop/replacement/startup publication failure. Four consumer controls verify exact handle/cached stop,held reload drain,cached false failure preventing restart,and failed-publication cleanup before startup rejection. Replacement test uses the same injected handle for repeated factory returns;it does not independently prove distinct old/new generation identities. Native restart/reentry/full65 regressions remain author-only or earlier candidate-bounded,not silently inherited.

Legacy injected AlwaysOnControlPort without stop remains structurally compatible and carries no native-drain guarantee. Map is handle retention,not second apply/event owner. Source joins all retained handles and retains rejected drains. Unknown/not_configured identities are unchanged. No physical refused-close release,model cancellation,actual Gateway shutdown,process crash or durable multi-file atomicity inference. W4 must review native provider3490;W5 only independently accepts W6 consumer boundary. Whole clause/current closure false;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
const w4path = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/storage-query-manifest-review-2016.json');
const w4 = JSON.parse(read(w4path)), captures = [];
assert.equal(w4.id, 'W4-STORAGE-QUERY-MANIFEST-2016'); assert.equal(w4.production_repairs_reviewed, false); assert.equal(w4.manifest_completeness_accepted, false);
for (const rr of w4.results) {
  assert.equal(rr.exit_code, 0); assert.equal(rr.counts.fail, 0); assert.equal(rr.counts.cancelled, 0); assert.equal(rr.counts.skipped, 0); assert.deepEqual(rr.captured_drift, []);
  for (const line of rr.passing) assert.ok(read(rr.log).split('\n').includes(line));
  const ac = JSON.parse(read(join(rr.author_root, 'candidate.json')));
  assert.equal(ac.files.length, rr.candidate_files);
  for (const file of ac.files) assert.ok(readFileSync(join(rr.author_root, file)).equals(readFileSync(join(rr.snapshot, file))), rr.id + ':' + file);
  captures.push({ id: rr.id, author_run: rr.author_run, counts: rr.counts, passing: rr.passing, log: rr.log, snapshot: rr.snapshot, candidate_files: rr.candidate_files, classification: rr.classification });
}
for (const red of w4.red_history) { assert.equal(statSync(red.log).mtimeMs, red.mtime_ms); assert.equal(statSync(red.log).size, red.bytes); }
const received = { id: 'W5-3530-W4-R45-CONSUMED', status: w4.verdict, source: w4path, report: 'reviews/w4-storage-query-manifest-3530.md', captures,
  production_repairs_reviewed: false, manifest_completeness_accepted: false, new_green_names: 0, whole_clause_pass: false };
add(join(base, 'reviews/w4-storage-query-manifest-3530.jsonl'), JSON.stringify(received));
add(join(base, received.report), `# W5 Consumed W4 R45 Storage Query Manifest3530

W4-STORAGE-QUERY-MANIFEST-2016 independently verifies frozen3300 3/3,3380b1/1 and3420 known-gap characterization1/1 in three separate runs. W5 checked original TAP exact names,all37/36/561 sparse candidate files byte-equal author captures and original four red-history file sizes/mtimes. No behavior rerun,new green or synthetic5-case suite.

Disposition BOUNDED_EVIDENCE_VERIFIED_WITH_KNOWN_MANIFEST_GAP preserves six Cron omissions in original3420. Current CronManager/CronRuntime repairs and durableContext drift explicitly excluded. manifest_completeness_accepted=false,production_repairs_reviewed=false. This resolves earlier W4 pending3300/3380b/3420 only for frozen assertions;3490 repair,3440 wire,3500 close characterization and provider2540/2570 remain separate pending. Goal ACTIVE,Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: consumer.id, status: consumer.status, report: consumer.report, source_request: consumer.source_request, receipt, counts: r.counts, bounded_w6_groups: 61, w5_provider_independent_acceptance: false, cross_chat_message_sent: false },
  { request_id: received.id, status: received.status, report: received.report, supersedes_captured_pending: ['W5-3310-STORAGE-3300', 'W5-3390-LIVE-PAGINATION', 'W5-3430-NATIVE-MANIFEST'], production_repairs_reviewed: false, cross_chat_message_sent: false }
]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3530-REVIEWS', production: [], reports: [consumer.report, received.report], selected_w5_green_names: 334, bounded_w6_groups: 61, new_w6_repair_groups: 1, whole_clause_pass: false }]);
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (!['always-on/LIFE/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.w6_fallback_consumer_3530 = { evidence: consumer, native_provider_author_review: 'W4 pending3490', original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
}
const update = 'Checkpoint3530:frozen709 exact original3320b2+four W6 consumer controls independently6/6 exit0,accepted bounded W6 consumer only,new group60 to61. W5 provider self-acceptance false/W4 pending3490;original3320 reds retained. W4 R45 exact3300 3/3,3380b1/1,3420 known-gap1/1 consumed by raw TAP/all captured source equality;no repair completeness acceptance. W5 names334/provider10 unchanged. Distinct fallback-generation identity not independently covered;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ independent: r.counts, w4Captures: captures.length, links, bounded_w6_groups: 61 }));
