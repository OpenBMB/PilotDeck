import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1039);
assert.equal(rows('coordination-requests.jsonl').length, 504);
const report = 'reviews/cr13-pl04-authorized-repair-20261025.md';
const authorRuns = [
  ['cron-stop-failure-repair-20261025', 3], ['plugin-refresh-admission-repair-20261025', 1],
  ['cron-stop-live-owner-repair-20261025', 1], ['plugin-lease-repair-control-20261025', 1],
].map(([name, pass]) => {
  const root = join(artifacts, 'r3300-' + name + '-a');
  const receipt = join(root, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, pass); assert.equal(run.counts.fail, 0);
  assert.deepEqual(run.drift, []);
  for (const file of json(run.candidate).files) {
    assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))), file);
  }
  const typesFile = join(root, 'focused-types-3810.json');
  const types = existsSync(typesFile) ? json(typesFile) : undefined;
  if (types) assert.equal(types.diagnostics, 0);
  return { ...run, receipt, focused_types: types, review_report: report };
});
const preservedRoot = join(artifacts, 'cr13-pl04-preserved-originals-20261025');
assert.equal(existsSync(preservedRoot), false); mkdirSync(preservedRoot);
const preserved = [];
for (const [name, root, source, test] of [
  ['cron', join(artifacts, 'cron-stop-failure-current-20261025'), 'candidate/src/cron/runtime/CronRuntime.ts', 'candidate/tests/nonfrontend-conformance/W5-cron-stop-failure-1140.spec.ts'],
  ['plugin', join(artifacts, 'r3300-plugin-refresh-admission-4290-a'), 'src/extension/plugins/runtime/PluginRuntime.ts', 'tests/nonfrontend-conformance/W5-plugin-refresh-admission-4290.spec.ts'],
]) {
  for (const file of ['receipt.json', 'candidate.json', 'test.log', source, test]) {
    const original = join(root, file), copy = join(preservedRoot, name, file);
    mkdirSync(dirname(copy), { recursive: true }); copyFileSync(original, copy);
    preserved.push({ original, copy, mtime_ms: statSync(original).mtimeMs });
  }
  const currentSource = source.replace(/^candidate\//, ''), currentTest = test.replace(/^candidate\//, '');
  assert.ok(readFileSync(join(root, test)).equals(readFileSync(join(workspace, currentTest))));
  const diff = spawnSync('git', ['diff', '--no-index', '--', join(root, source), join(workspace, currentSource)], { encoding: 'utf8' });
  assert.equal(diff.status, 1);
  preserved.push({ diff_name: name, diff: diff.stdout });
}
for (const item of preserved.filter(item => item.original)) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtimeMs, item.mtime_ms);
}
const status = 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW';
const repair = {
  status, authorization: 'User coordinator06:25 delegation:prioritize confirmed CR13/PL04 original defects,identify owner/protocol/minimal remedy,and repair within W5 whitelist;preserve reds and freeze for W4.',
  report, production: ['src/cron/runtime/CronRuntime.ts', 'src/extension/plugins/runtime/PluginRuntime.ts'], authorRuns, preserved,
  cr13: { owner: 'W5 CronRuntime.finishStop', protocol: 'Native task execution lock excludes another process from preclaim through terminal writes;stop drains original fire and admitted controls before session cleanup.',
    change: 'After obtaining task lock and rereading current task,allow session cleanup even for residual running status when store exposes execution-lock capability. Without capability retain nonrunning guard. No task/history mutation or CAS change.',
    proven: 'Unchanged original1140 three assertions3/3 strict0/1357;retained override cleared and session closed before original error rejection,admitted create drained,and scheduler undefined/fire errors preserved in order. Existing actual two-process live-owner startup/stop test1/1 proves losing runtime never closes active owner session;both original processes joined.',
    limits: 'Optional injected capability must honor exclusive callback contract. No arbitrary cleanup refusal,physical Gateway session disposal,power loss,cross-host/network filesystem or whole Cron acceptance. Required multiwriter expectedRevision R57/R58/R59 preserved;no rerun or weakening.' },
  pl04: { owner: 'W5 PluginRuntime public acquisition methods', protocol: 'module-entity-contract.zh.md:211/299 stop_accepting refuses new work while admitted operations drain.',
    change: 'All three acquisition methods synchronously check existing disposalRequested before registry.acquire. Original refresh/style/lease draining untouched.',
    proven: 'Unchanged original4290 fixture0/1->1/1 strict0/1336;all three late leases refused during held native manifest read. Original1730 consumer control1/1 preserves generation and waits exact preexisting session/catalog lease release.',
    limits: 'Direct PluginRuntime/native manifest only;no external plugin/Gateway ingress or all reentrant getter schedules.' },
  whole_clause_pass: false, independent_review: 'PENDING_LOCAL_W4_REVIEW', windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active',
};
const sdkReport = 'reviews/w6-sdk-store-read-admission-independent-20261025.md';
const sdkRuns = ['red', 'fixed', 'controls'].map(name => {
  const receipt = join(artifacts, 'private-selected-closure-independent-20261025/sdk-store-read-' + name, 'receipt.json');
  const run = json(receipt);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, name === 'red' ? ['packages/sdk/src/session-store.ts'] : []);
  assert.equal(run.exit_code, name === 'red' ? 1 : 0);
  assert.equal(run.counts.pass, name === 'red' ? 0 : name === 'fixed' ? 3 : 6);
  for (const item of run.preserved) { assert.equal(statSync(item.file).size, item.size); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); }
  return { ...run, receipt, review_report: sdkReport };
});
const [red, fixed] = sdkRuns, files = json(red.candidate).files;
assert.deepEqual(files, json(fixed.candidate).files);
const delta = files.filter(file => !readFileSync(join(red.cwd, file)).equals(readFileSync(join(fixed.cwd, file))));
assert.deepEqual(delta, ['packages/sdk/src/session-store.ts']);
const sdk = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_SDK_READ_ADMISSION', report: sdkReport, executions: sdkRuns, delta,
  covered: 'Identical original load/exportSession/listSubkeys fixtures independently0/3->3/3. Existing normalizer detaches admitted key before asynchronous read/enumeration;path,expected identity and list filtering consume same key. Original entries/snapshot mtime/subpath retained,caller mutation retained,late target absent. Six unchanged append-order/admitted-append/schema-refusal controls6/6.',
  limits: 'Private readSnapshotAtPath entry barrier with actual native read. Snapshot mtime is stored field;these read fixtures do not assert physical filesystem mtime. Mirror only,not native Gateway authority,multiwriter/crash/fsync or historical migration. Strict0/311 is author provenance,not independently rerun. No SDK production edit or repeated prior independent groups. Fixed/control closures equal workspace at execution;author bytes/mtimes unchanged.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, data) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + data.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(repair, null, 2));
add(join(base, report), '# CR13 And PL04 Authorized Repair\n\n' + [status, repair.authorization,
  JSON.stringify(repair.cr13, null, 2), JSON.stringify(repair.pl04, null, 2),
  'Exact original tests unchanged. Ten original source/test/receipt/manifest/log records copied and bytes/mtimes preserved. Separate immutable candidates and source diffs supplied locally for W4;no cross-chat send. Original historical CR13 R30 and all reds retained. Author results are not independent acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.'
].join('\n\n') + '\n');
for (const item of preserved.filter(item => item.diff_name)) add(join(base, 'reviews/' + item.diff_name + '-repair-20261025.diff'), item.diff);
add(join(base, sdkReport.replace('.md', '.json')), JSON.stringify(sdk, null, 2));
add(join(base, sdkReport), '# SDK Mirror Read Admission Independent Review\n\n' + [sdk.status, sdk.covered, sdk.limits,
  'Independent red0/3,fixed3/3,controls6/6. Sole production delta session-store.ts;original fixtures equal. Raw receipts and preservation entries in JSON. Parent acceptance0;whole_clause_pass=false;goal ACTIVE.'
].join('\n\n') + '\n');
append('runs.jsonl', [...authorRuns, ...sdkRuns]);
append('coordination-requests.jsonl', [
  ...['W5-CR-13', 'W5-PL-04'].map(id => ({ request_id: id + '-REPAIR-20261025', status, owner: 'W4 independent reviewer', report,
    candidate: authorRuns[id === 'W5-CR-13' ? 0 : 1].candidate, controls_candidate: authorRuns[id === 'W5-CR-13' ? 2 : 3].candidate,
    cross_chat_message_sent: false, whole_clause_pass: false })),
  { request_id: 'W5-W6-SDK-STORE-READ-ADMISSION-INDEPENDENT-20261025', status: sdk.status, report: sdkReport, cross_chat_message_sent: false, whole_clause_pass: false },
]);
for (const before of read(join(base, 'defects.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['W5-CR-13', 'W5-PL-04'].includes(row.id)) continue;
  row.status = status; row.authorized_repair_20261025 = { report, status, candidate: authorRuns[row.id === 'W5-CR-13' ? 0 : 1].candidate, whole_clause_pass: false };
  row.repair_authorized = true; row.production_repair = true;
  replace(join(base, 'defects.jsonl'), before, JSON.stringify(row));
}
append('changes.jsonl', [{ id: 'W5-CR13-PL04-SDK-READ-20261025', production: repair.production, reports: [report, sdkReport], runs: 1046, coordination: 507, raw_defects: 73, subrequirements: 531, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Authorized CR13/PL04 repaired:original3/3+1/1 strict0;two-process live-owner and retained lease controls1/1 each. Frozen candidates pending W4. SDK read admission independently0/3->3/3,controls6/6.1046 runs/507 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1046, coordination: 507, repairs: status, sdk: sdk.status, preserved: preserved.filter(item => item.original).length }));
