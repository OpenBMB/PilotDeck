import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(artifacts); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const ledger = join(base, 'runs.jsonl'), oldRuns = read(ledger).trimEnd().split('\n').map(JSON.parse), runs = [], captures = [];
for (const [folder, expected, report, disposition] of [
  ['r3400-a2a-owner-698-a', 4, 'reviews/a2a-independent-3430.md', 'ACCEPTED_BOUNDED_EVIDENCE_SUPPLEMENT'],
  ['r3400-a2a-http-ack-699-a', 3, 'reviews/a2a-independent-3430.md', 'ACCEPTED_BOUNDED_EVIDENCE_SUPPLEMENT'],
  ['r3300-manifest-values-3420-a', 1, 'reviews/native-manifest-values-3430.md', 'AUTHOR_EXECUTED_PARTIAL_MANIFEST_CHARACTERIZATION'],
]) {
  const root = join(artifacts, folder), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!oldRuns.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, 0);
  assert.deepEqual(r.counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
  for (const name of r.passing) assert.ok(read(r.artifact).split('\n').includes(name));
  const drift = [];
  for (const f of c.files) {
    const frozen = readFileSync(join(root, f)); assert.ok(frozen.equals(readFileSync(join(r.source, f))), f);
    if (!frozen.equals(readFileSync(join(cwd, f)))) drift.push(f);
  }
  if (folder.includes('699')) {
    assert.deepEqual(drift, ['tests/nonfrontend-conformance/W6-remediation-a2a-http-ack.spec.ts']);
    const emit = f => ts.transpileModule(read(f), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    assert.equal(emit(join(root, drift[0])), emit(join(cwd, drift[0])));
  } else assert.deepEqual(drift, []);
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  r.independent_disposition = disposition; r.review_report = report; r.receipt = receipt;
  replace(receipt, before, JSON.stringify(r, null, 2)); runs.push(r);
  captures.push({ run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact, counts: r.counts, files: c.files.length, current_drift: drift, passing: r.passing });
}
append(ledger, runs);
const a2a = { id: 'W5-3430-A2A-INDEPENDENT', disposition: 'ACCEPTED_BOUNDED_EVIDENCE_SUPPLEMENT', captures: captures.slice(0, 2),
  source_reconciliation: 'W6/remediation/a2a-reconciliation-701.md', new_w6_repair_groups: 0, bounded_w6_groups: 60,
  limits: 'Held-body case proves finite unknown and writer.close by dispose return;no independent append/finite-before-close gate. Four other stage gates not executed. Local W3-OB019 scope has no added remote-process-crash prerequisite.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const manifest = { id: 'W5-3430-NATIVE-MANIFEST', disposition: 'AUTHOR_EXECUTED_PARTIAL_MANIFEST_CHARACTERIZATION', captures: captures.slice(2),
  focused_type_diagnostics: 0, focused_type_sources: 1387, controls: 18, missing_cron_links: 6,
  missing: { CronRuntime: ['listTasks', 'runTaskNow'], CronManager: ['updateTask', 'deleteTask', 'stopTask', 'runTaskNow'] },
  new_green_names: 1, selected_w5_green_names: 327, bounded_w6_groups: 60, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/a2a-independent-3430.jsonl'), JSON.stringify(a2a));
add(join(base, 'reviews/native-manifest-values-3430.jsonl'), JSON.stringify(manifest));
add(join(base, 'reviews/a2a-independent-3430.md'), `# W5 Independent A2A Evidence3430

ACCEPTED_BOUNDED_EVIDENCE_SUPPLEMENT. Exact frozen698 selected4/4 and699 selected3/3 independently exit0,fail/cancel/skip0,drift0. Separate original run IDs/receipts/TAP remain separate;no synthetic7-case run. Author receipt/log/candidate bytes and original mtimes preserved.698 all671 files equal current;699670 files differ only in test any-to-unknown type annotation,emitted JavaScript equal. No new W6 repair group:60 retained. W5 selected names unchanged by these independent W6 runs.

Actual Registry/Factory/native session storage/finite provider/loopback HTTP exercise original send/query/followup/cancel/recover and session/generation scope. Followup/cancel peers commit before connection loss;finite remote_unknown releases local IO without terminal consumption. Cold original GetTask recovers the original task exactly once,second recover already_consumed,one durable consumption and no effect replay. First send with lost acknowledgement has no trusted task ID:one send,durable unknown,cold recovery unknown,no invented GetTask. Native admission acknowledgement loss blocks HTTP;append acknowledgement loss retains observed terminal as unknown without consumption.

701 precision applies:held-body test name is provenance,not proof of internal append/finite-before-close ordering. It proves admitted operation finite unknown and writer.close completed by dispose return. Four original independently gated stage cases were source-inspected,not executed by3400. Twelve broader facet links/eleven facets remain whole-facet incomplete. Local W3-OB019 named scope is covered by the bounded original local cases;remote process crash is not added as a prerequisite. Original reds and earlier acceptance remain preserved,no production repair/current whole closure claim. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(base, 'reviews/native-manifest-values-3430.md'), `# W5 Actual Native Manifest Values3430

AUTHOR_EXECUTED_PARTIAL_MANIFEST_CHARACTERIZATION.3420 a1/1 exit0,fail/cancel/skip0,drift0;strict sole-root noEmit0/1387. One selected W5 characterization name326 to327;W6 groups60/provider sends10 unchanged. Passing known-gap characterization does not accept manifest completeness.

Test reads actual public Port type aliases with TypeScript AST and constructs original CronRuntime/CronManager/AlwaysOnRuntime/AlwaysOnManager plus second manager instances. All18 public control links exist as actual functions. Runtime manifests omit Cron listTasks/runTaskNow;manager manifests omit updateTask/deleteTask/stopTask/runTaskNow. AO declarations cover its three controls. These six Cron omissions remain PARTIAL_CRON_MANIFEST_NOT_ACCEPTED and preserve3360 owner reconciliation request;no production metadata edit or new product defect count.

Actual records use host-structural-1,frozen record/method arrays,single instance policy and original injecting owner dependencies in the same scope. Runtime project scope canonicalizes child/.. to original project;separate manager constructions have distinct operation scope IDs. Manager state and observation entities are empty with tracking incomplete. No manager starts,scheduler/turn runs or full owner graph activation. All constructed objects stop in finally. DomainModuleAssembly validates supplied method arrays,not public Port exhaustiveness;this evidence does not certify assembleModules wiring or complete observation/config lifecycle.

Exact candidate r3300-manifest-values-3420-a is ready for W4 independent bounded review. Current closure/whole clause false. Original3330/3350 reds retained;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const r = JSON.parse(before); if (!['cron/MAN/INVENTORY', 'cron/MAN/BEHAVIOR', 'always-on/MAN/INVENTORY', 'always-on/MAN/BEHAVIOR'].includes(r.subrequirement_id)) continue;
  r.native_manifest_values_3430 = { evidence: manifest, original_remaining_preserved: r.remaining, whole_clause_pass: false }; replace(clauses, before, JSON.stringify(r)); links++;
} assert.equal(links, 4);
add(join(artifacts, 'r3300-manifest-values-3420-a/typecheck-3430.json'), JSON.stringify({ diagnostics: 0, sources: 1387, root: 'tests/nonfrontend-conformance/W5-native-manifest-values-3420.spec.ts', profile: 'Workspace strict/noEmit sole root;48328 terminal exit0;frozen behavior separate' }, null, 2));
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: a2a.id, status: a2a.disposition, report: 'reviews/a2a-independent-3430.md', source_request: 'W6-A2A-HTTP-OWNER-700', runs: captures.slice(0, 2).map(x => x.run_id), new_w6_repair_groups: 0, cross_chat_message_sent: false },
  { request_id: manifest.id, status: 'STABLE_CHARACTERIZATION_READY_FOR_W4', report: 'reviews/native-manifest-values-3430.md', ...captures[2], owner_request: 'W5-3360-MANIFEST-METADATA-OWNER', missing_cron_links: 6, whole_clause_pass: false, cross_chat_message_sent: false }
]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3430-EVIDENCE', production: [], reports: ['reviews/a2a-independent-3430.md', 'reviews/native-manifest-values-3430.md'], selected_w5_green_names: 327, bounded_w6_groups: 60, new_green_names: 1, new_w6_repair_groups: 0, continuation_boundary_counterexamples: 3, continuation_new_findings: 2, whole_clause_pass: false }]);
const update = 'Checkpoint3430:independent frozen6984/4 and6993/3 separately accepted bounded evidence supplement,no W6 group increment(60).701 timing limitation retained,current699 test type-only drift emits equal JS.3420 actual native assembly/Port AST1/1/types0/1387 confirms six Cron declaration omissions,canonical project/distinct manager operation scopes and incomplete manager observation. Four MAN attachments;known-gap characterization W5 name326 to327,provider10 unchanged. Exact3420 W4 pending;3360 manifest owner request and3330/3350 reds remain open. Goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), heading = read(f).split('\n')[0]; replace(f, heading, heading + '\n\n' + update); }
const handoff = join(base, 'reviews/remaining-handoff-3360.md');
const stale = read(handoff).split('\n').find(l => l.startsWith('Latest assigned693+695'));
replace(handoff, stale, 'Latest assigned693+695 DONE bounded3310. Frozen698 selected4/4 and699 selected3/3 now independently accepted bounded3430,exact source request W6-A2A-HTTP-OWNER-700. Historical697 source-only/no-delivery wording is superseded for these captures.701 timing limit retained;four separate original stage-gate cases not executed in3400. No new repair group;avoid current QQ/HTTP changes and await exact further frozen delivery.');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ captures: captures.map(x => x.run_id), links, selected_w5_green_names: 327, bounded_w6_groups: 60 }));
