import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/private-selected-closure-independent-20261025');
const author = join(artifacts, 'W6/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1087);
assert.equal(rows('coordination-requests.jsonl').length, 528);
const receipts = ['sdk-hook-start-red', 'sdk-hook-start-fixed', 'telemetry-cleanup-refusal'].map((name, index) => {
  const receipt = join(root, name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.counts, { tests: 2, pass: index === 0 ? 0 : 2, fail: index === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  if (index > 0) assert.deepEqual(run.current_drift, []);
  return { receipt, run };
});
const manifests = receipts.slice(0, 2).map(item => json(item.run.candidate));
assert.deepEqual(manifests[0].files, manifests[1].files);
const differences = manifests[0].files.filter(file => !readFileSync(join(manifests[0].candidate, file)).equals(readFileSync(join(manifests[1].candidate, file))));
assert.deepEqual(differences, ['packages/sdk/src/hook-server.ts']);
const controlDir = join(author, 'sdk-hook-start-admission-controls-20261025');
const controls = json(join(controlDir, 'receipt.json'));
assert.equal(controls.passed, 8); assert.equal(controls.failed, 0); assert.equal(controls.exit, 0);
const controlLog = read(controls.log);
assert.match(controlLog, /^# pass 8$/m); assert.match(controlLog, /^# fail 0$/m);
const controlManifest = json(controls.manifest);
const oldControl = json(join(root, 'sdk-hook-reentry-controls/candidate.json'));
const controlDifferences = controlManifest.files.filter(file => !existsSync(join(oldControl.candidate, file)) || !readFileSync(join(controls.candidate, file)).equals(readFileSync(join(oldControl.candidate, file))));
assert.deepEqual(controlDifferences.sort(), ['packages/sdk/src/hook-server.ts', 'tests/nonfrontend-conformance/W6-sdk-hook-start-admission.spec.mjs']);
const hookTypes = json(join(author, 'sdk-hook-start-admission-types-20261025/types-receipt.json'));
assert.deepEqual(hookTypes.diagnostics, []); assert.equal(hookTypes.sourceFiles, 311);
const telemetryManifest = json(receipts[2].run.candidate);
const telemetrySources = telemetryManifest.files.filter(file => file.startsWith('src/'));
assert.deepEqual(telemetrySources, ['src/telemetry/catchLog.ts', 'src/telemetry/sender.ts', 'src/telemetry/types.ts']);
const priorAtomic = join(author, 'telemetry-atomic-persist-fixed-20261025/PilotDeck');
assert.ok(telemetrySources.every(file => readFileSync(join(telemetryManifest.candidate, file)).equals(readFileSync(join(priorAtomic, file)))));
const telemetryLog = read(receipts[2].run.artifact);
for (const code of ['ENOSPC', 'EACCES', 'EPERM']) assert.ok(telemetryLog.includes(code));
const observations = ['partial-write', 'rename'].map(mode => {
  const file = join(root, 'telemetry-cleanup-refusal/runtime', mode, 'evidence.json'), value = json(file);
  assert.equal(value.primaryFailures, 1); assert.equal(value.cleanupFailures, 1);
  assert.equal(value.orphanLength, mode === 'partial-write' ? 19 : 726);
  assert.equal(statSync(value.orphan).size, value.orphanLength);
  assert.equal(value.restored, 2); assert.equal(value.uploads.length, 1);
  assert.deepEqual(value.uploads[0].map(event => event.eventId), ['original-saved', 'new-before-shutdown']);
  return { file, ...value };
});
const hookReport = 'reviews/w6-sdk-hook-start-admission-independent-20261025.md';
const telemetryReport = 'reviews/w6-telemetry-cleanup-refusal-independent-20261025.md';
const hook = {
  status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SDK_HOOK_START_ADMISSION_REPAIR',
  receipts: receipts.slice(0, 2), source_comparison: { inputs: manifests[0].files.length, manifest_paths_equal: true, differences },
  covered: 'Unchanged native fixtures independently0/2->2/2. Predecessor initial listen returns caller-replaced publicUrl;restart after original callback drain binds replacement path(original404/replacement200). Fixed preserves admitted publicUrl and admitted path(original200/replacement404),fresh token and caller mutations. Public URL fixture never contacts advertised example hostname.',
  review: 'No blocking finding in exact one-line options={...options} delta before first await. Declared host/port/path/publicUrl are primitive string/number fields,so shallow copy detaches the complete declared options record. Original close/start ownership and callback drain implementation remain unchanged. Fixed inputs current-equal at execution.',
  controls: { evidence_role: 'AUTHOR_8_CONTROL_ASSOCIATION_REUSED_NO_RERUN_OR_NEW_EXECUTION_CREDIT', receipt: join(controlDir, 'receipt.json'), counts: '8/8',
    prior_independent_report: 'reviews/w6-sdk-hook-close-reentry-independent-20261025.md', prior_independent_counts: 'reentry2/2 plus drain/timeout/sync-throw6/6',
    control_source_differences_from_prior: controlDifferences,
    limit: 'Same old control fixtures;sole production difference is reviewed options snapshot. Earlier independent controls belong to predecessor component candidate;current author8/8 is associated,not relabelled current independent8/8.' },
  types: { evidence_role: 'AUTHOR_STRICT_RECEIPT_REUSED_NOT_INDEPENDENTLY_RERUN', receipt: join(author, 'sdk-hook-start-admission-types-20261025/types-receipt.json'), diagnostics: 0, sourceFiles: 311 },
  limits: 'Two finite listen/restart schedules,borrowed node_modules. No arbitrary getters/proxies,mutable hook/callback configuration,all startup failure paths,abort-ignoring callbacks,self-await,remote reachability or full lifecycle guarantee. Prior containing SDK/installed closures remain historical;no rebuild. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active',
};
const telemetry = {
  status: 'INDEPENDENTLY_VERIFIED_BOUNDED_TELEMETRY_CLEANUP_REFUSAL_CHARACTERIZATION',
  receipts: receipts.slice(2), observations, source_comparison: { original_sources: telemetrySources, equal_to_prior_atomic_fixed: true, new_production_delta: [] },
  covered: 'Two new suffix fixtures independently2/2. Injected write wrapper performs real19-byte write then ENOSPC;rename wrapper throws EACCES before native replacement;cleanup wrapper throws EPERM. Primary and cleanup warnings occur separately. Original queue bytes survive and partial19/full726-byte temporary orphans remain unchanged. Best-effort first shutdown fulfills;late enqueue refused. Explicit shared retry persists original/new envelopes(attempts2/0)without HTTP and successful completion stays cached. Fresh disabled sender restores2 official envelopes;actual loopback204 receives one ordered batch;official queue removed and orphan retained.',
  review: 'No blocking finding in characterization. Sender restores only exact configured queueFilePath;no temporary-file scan exists. persistQueue finally makes one removal attempt and logs failure. Retry clears only failed disk completion cache while admission remains closed;it does not own cleanup of previously orphaned names. Local receiver accumulates parsed JSON and returns204 with no durable ingestion or dedup implementation.',
  limits: 'No durability repair or orphan-policy resolution. Native fs calls are wrapped with controlled errors,not actual full disk/permissions changes. No fsync,directory sync,power loss,process crash,multiwriter,cross-OS proof or deployed durable receiver/dedup. No automatic orphan cleanup/retention,first-failure reporting change or automatic Gateway retry. All8 owner facets remain open. Three original sender sources equal prior strict candidate;compiler not rerun. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active',
};
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entries) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + entries.map(JSON.stringify).join('\n')); };
for (const [report, evidence] of [[hookReport, hook], [telemetryReport, telemetry]]) {
  add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
  add(join(base, report), '# ' + evidence.status + '\n\n' + [evidence.covered, evidence.review, evidence.limits,
    report === hookReport ? 'Author8/8 old controls and strict0/311 associated without rerun. Prior independent2+6 control scope remains predecessor-only.' : 'New suffix only;no production change. Orphan artifacts deliberately retained. Local receiver is not durable ingestion.',
    'All author source/log/receipt bytes and mtime preserved by independent runner.1090 run rows/530 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0.'].join('\n\n') + '\n');
}
append('runs.jsonl', receipts.map(({ receipt, run }, index) => ({ ...run, receipt, review_report: index < 2 ? hookReport : telemetryReport })));
append('coordination-requests.jsonl', [
  { request_id: 'W5-W6-SDK-HOOK-START-ADMISSION-INDEPENDENT-20261025', status: hook.status, report: hookReport, whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-W6-TELEMETRY-CLEANUP-REFUSAL-INDEPENDENT-20261025', status: telemetry.status, report: telemetryReport, whole_clause_pass: false, cross_chat_message_sent: false },
]);
append('changes.jsonl', [{ id: 'W5-HOOK-START-TELEMETRY-CLEANUP-INDEPENDENT-20261025', reports: [hookReport, telemetryReport], production: [], independent_runs: 3, reused_old_controls: 8, runs: 1090, coordination: 530, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 SDK Hook start options independently0/2->2/2,old8 controls associated without rerun;telemetry cleanup-refusal suffix independently2/2,orphan policy/durable receiver remain open.1090 runs/530 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1090, coordination: 530, independent_receipts: 3, reports: [hookReport, telemetryReport], differences }));
