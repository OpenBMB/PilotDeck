import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2] || 'u1'; assert.match(phase, /^[a-z0-9-]+$/);
const execute = process.argv.includes('--execute');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = `${artifacts}/W8/remediation/unified-owner-20261026-${phase}`;
assert.equal(fs.existsSync(root), false, 'Never overwrite a candidate');
const disk = fs.statfsSync(path.dirname(root));
const availableGiB = Number(disk.bavail) * Number(disk.bsize) / 1024 ** 3;
assert.ok(availableGiB >= 10, '10 GiB execution gate');
const roots = {
  W6: `${artifacts}/W6/remediation/native-owner-20261026-unified3c/PilotDeck`,
  W5: `${artifacts}/W5/plugin-cleanup-successor-c-20261026/candidate`,
  W8_C5: `${artifacts}/W8/remediation/c5-successor-20261026-a/PilotDeck`,
  W8_59: `${artifacts}/W8/remediation/discovery-owner-web-20261026-d/PilotDeck`,
};
const base = JSON.parse(fs.readFileSync(path.join(roots.W6, '../inputs.json'), 'utf8'));
const request59 = JSON.parse(fs.readFileSync(path.join(roots.W8_59, '../inputs.json'), 'utf8'));
const candidate = path.join(root, 'PilotDeck'), inputs = new Map(), overlays = [];
function copy(file, selectedRoot, owner, reason) {
  const original = path.join(selectedRoot, file), selected = path.join(candidate, file);
  assert.ok(fs.statSync(original).isFile(), file);
  const previous = inputs.get(file);
  if (previous && fs.readFileSync(previous.copy).equals(fs.readFileSync(original))) return;
  fs.mkdirSync(path.dirname(selected), { recursive: true }); fs.copyFileSync(original, selected);
  const a = fs.statSync(original), b = fs.statSync(selected);
  const entry = { file, original, copy: selected, owner, reason, bytes: a.size,
    originalMtimeMs: a.mtimeMs, copyMtimeMs: b.mtimeMs,
    replacedOriginal: previous?.original ?? null };
  inputs.set(file, entry); if (previous) overlays.push(entry);
}
for (const entry of base.inputs) copy(entry.file, roots.W6, 'W6_UNIFIED3C_BASE', 'Stable actual-entry candidate,not current workspace');
copy('src/extension/plugins/runtime/PluginRuntime.ts', roots.W5, 'W5_CLEANUP_C', 'Sole W5 repair production delta;W4 independent pending');
for (const file of ['ui/server/routes/plugins.js', 'ui/server/utils/plugin-loader.js', 'ui/server/utils/plugin-deletion-participant.js',
  'tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs', 'tests/nonfrontend-conformance/W8-native-delete-gateway-worker.mjs',
  'tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts']) {
  copy(file, roots.W8_C5, 'W8_C5_A', 'W7 independent58 mixed Web9 pass/cleanup red;historical input preserved');
}
// Bind request59's complete Always-On namespace plus its actual Web adapter and oracle.
// Only differing files overlay the stable base;unused scheduler sources gain no execution credit.
for (const entry of request59.files.filter(e => e.file.startsWith('src/always-on/')
  || ['src/storage/StoreWriteLock.ts', 'ui/server/discovery-plans.js',
    'tests/nonfrontend-conformance/W8-discovery-owner-web-20261026.spec.ts'].includes(e.file))) {
  copy(entry.file, roots.W8_59, 'W8_REQUEST59_D_W5_AO_OWNER', 'Exact request59 original callback/token native store cohort;W7 assigned');
}
copy('tests/nonfrontend-conformance/W5-plugin-cleanup-retention-20261026.spec.ts', roots.W5, 'W5_CLEANUP_C_ORACLE', 'Four new owner oracle cases;unchanged R72 eight reused');
for (const file of ['tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs',
  'tests/nonfrontend-conformance/W8-unified-successor-20261026.mjs']) copy(file, source, 'W8_RUNNER_ONLY', 'Select four changed shared-path scenes;no production delta');
for (const [file, target] of Object.entries(base.dependencies)) fs.symlinkSync(target, path.join(candidate, file));
for (const dir of ['home', 'pilot-home', 'tmp', 'web', 'cleanup', 'discovery']) fs.mkdirSync(path.join(root, dir), { recursive: true });
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), PILOT_HOME: path.join(root, 'pilot-home'),
  TMPDIR: path.join(root, 'tmp'), PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
const jobs = [
  { id: 'web-delta', files: ['tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs'],
    env: { W8_SPLIT_UNIFIED: '1', W8_NATIVE_ARTIFACT: path.join(root, 'web') }, expected: 4,
    reason: 'Changed ResourcesBundle/authority/native coverage and PluginRuntime.dispose;held-success must retain old consumers;cancelled must release unchanged source;rebuild/config failure must retain original owner/fence.' },
  { id: 'cleanup-delta', files: ['tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts',
    'tests/nonfrontend-conformance/W5-plugin-cleanup-retention-20261026.spec.ts'],
    env: { W8_NATIVE_ARTIFACT: path.join(root, 'cleanup'), W5_ARTIFACT_ROOT: path.join(root, 'cleanup') }, expected: 5,
    reason: 'Original unchanged W8 red on combined owner cohort plus four retention/race controls;not rerunning R72 eight already executed against same repaired Runtime.' },
  { id: 'discovery-delta', files: ['tests/nonfrontend-conformance/W8-discovery-owner-web-20261026.spec.ts'],
    pattern: 'HTTP (success retains other|error retains target|throw retains none|archive retains other)',
    env: { HOME: path.join(root, 'discovery/home'), PILOT_HOME: path.join(root, 'discovery/pilot-home'), W8_DISCOVERY_ARTIFACT: path.join(root, 'discovery') }, expected: 4,
    reason: 'Real route imports combined Gateway protocol/adapter closure;one each success/error/throw/archive includes original token/target/outside pointer,no12-scene repeat.' },
];
const matrix = [
  { id: 'C1', entry: 'CLI/server/ACP/A2A -> createLocalGateway -> authority', configuration: 'Same user/host HOME;canonical managed trees;one authority',
    owners: ['W6_UNIFIED3C_BASE'], prior: 'unified3c real competitor/release scene10-case author evidence', execute: [],
    gap: 'Per-adapter business effects and independent W6 review not implied;competitor code unchanged so no repeat.' },
  { id: 'C2/C3', entry: 'createLocalGateway -> Registry -> ResourcesBundle -> PluginRuntime;SDK configured survivor', configuration: 'One project/global demo;held session-contribution/catalog/public-runtime leases;SDK config-only survivor',
    owners: ['W6', 'W5', 'W8'], execute: ['web-delta'], prior: 'unified3c actual SDK preparation/load/cleanup/clear plus two-project bindings',
    gap: 'No new actual SDK session/model;active MCP/tool/router business effects untested. Disk SDK rebuild is Registry-owned;builtin cleanup control is separate Runtime path.' },
  { id: 'C4', entry: 'Direct Registry/ResourcesBundle/custom original authority;exported raw PluginRuntime/plugin/skill/style loaders', configuration: 'Direct assembler must supply original authority;extra retained bundle makes coverage refuse;durable fence prevents admission',
    owners: ['W6', 'W5'], execute: [], prior: 'unified3c custom-entry/provider-acquisition refusal unchanged',
    gap: 'Raw W5 public loader enrollment/refusal still open;cleanup repair does not enroll them;cannot claim global filesystem authority.' },
  { id: 'C5', entry: 'Express DELETE -> original Web ALS participant -> shared bridge/auth WS -> Gateway native coverage', configuration: 'Private HOME/PILOT_HOME;actual Web/Gateway/plugin OS processes;real HTTP disconnect;factory/validator trusted in owner control',
    owners: ['W8', 'W6', 'W5'], execute: ['web-delta', 'cleanup-delta'], prior: 'W7 independent58 Web9/9 + cleanup0/1 historical red',
    gap: 'W4 cleanup review pending;fresh candidate is retained unknown,not proven closed;no universal factory availability/arbitrary external isolation/OS leak oracle.' },
  { id: 'C6', entry: 'Gateway reloadExtensions/reloadConfig -> authenticated WS/Remote parser -> Web consumer', configuration: 'Version+UUID+numeric plugin revision+session binding facts;complete:false',
    owners: ['W6', 'W8'], execute: [], prior: 'unified3c activation/session fact author evidence;unchanged source',
    gap: 'Catalog/hook/style readiness and external host activation incomplete;deletion receipt cannot supply general activation result.' },
  { id: 'F04/F06', entry: 'Projects HTTP apply/archive -> discovery-plans -> DiscoveryPlanService/native stores', configuration: 'Actual original Web callback;controlled real authenticated WS apply owner;task-owned physical snapshot cleanup;no session/model',
    owners: ['W8', 'W5'], execute: ['discovery-delta'], prior: 'request59 d12/12 author,assigned W7;original tokenless guard retained',
    gap: 'No full AlwaysOnManager/apply-agent/model execution or cross-host crash guarantee;outside pointer and tokenless checks specific to named schedules.' },
  { id: 'ORIGINAL_WEB_UNI07', entry: 'Web bridge connections/replay/outbox/transcript caches/config watcher/collectors', configuration: 'Original-required-0031.md enumerated project/session scope,upstream source,invalidation/dedup/gaps/release',
    owners: ['W8', 'original Gateway/storage owners'], execute: [], prior: 'W6 named replay/watcher/title/HTTP evidence retained',
    gap: 'Outbox completeness/watermark/no-replay,all cache lifetime/release still exact production-entry obligations;not certified by delete/discovery tests.' },
  { id: 'ORIGINAL_DESKTOP_UNI05', entry: 'Electron main child readiness/config/retry IPC/quit/update/recovery/menu/picker', configuration: 'Development wrapper supported;actual sender/child/operation,parent/attempt and terminal owner method matrix required',
    owners: ['W8', 'Web/Gateway domain owners'], execute: [], prior: 'desktop42 development startup/retry and original file807 bounded evidence',
    gap: 'Retired-child packet/forwarded-event identity and parent/attempt proofs incomplete;private generation/PID not business event sequence;no installed update.' },
  { id: 'ENTITY_MODULE_OWNER', entry: 'Web modules host capability/public SDK/SOP/KM and entity query;desktop main projections', configuration: 'Selected production factory/method/error/version/config entries must bind original owner and sink/query source',
    owners: ['W1 assembly/schema', 'W4 runtime/session', 'W5 domain', 'W6 Gateway', 'W8 consumer', 'W7 reviewer'], execute: [],
    prior: 'finite-remaining-20261026.json original100/current105 and exact bounded receipts',
    gap: 'Not exercised by this successor;production method/provider/entity scope/cursor/retention completeness remain per-owner obligations;no implicit parent acceptance.' },
  { id: 'P1/P2', entry: 'Other host/user/legacy/unregistered/installed/native/release/Windows', configuration: 'Current provider same host/user;installed packages require separate named existing artifact', owners: ['coordinator/profile owners'], execute: [],
    gap: 'Mismatches refuse;legacy/custom bypass cannot count as covered. No install/deployment/publication/new sessions authorized. Windows USER_EXCLUDED_NOT_TESTED.' },
];
const metadata = spawnSync(executable, ['--import', 'tsx', '--input-type=module', '-e',
  'import{createRequire}from"node:module";const r=createRequire(import.meta.url);console.log(JSON.stringify({node:process.version,abi:process.versions.modules,tsx:r.resolve("tsx"),sqlite:r.resolve("better-sqlite3"),sqliteVersion:r("better-sqlite3/package.json").version,sqliteConstruction:new(r("better-sqlite3"))(":memory:").prepare("select 1 value").get()}))'],
  { cwd: candidate, env, encoding: 'utf8' });
assert.equal(metadata.status, 0, metadata.stderr);
const binding = { candidate, source, roots, inputs: [...inputs.values()], overlays, jobs, matrix, executable, env,
  cwd: candidate, availableGiB, gateGiB: 10, dependencies: base.dependencies, dependencyMetadata: JSON.parse(metadata.stdout.trim()),
  externalMutableDependencyClosure: true, reviewers: { W5: 'W4 pending', W6: 'independent pending', W8_59: 'W7 assigned', W8_58: 'mixed independent consumed' },
  preserved: 'a/54/unified3c/W5 cleanup-c/request59 d immutable;historical cleanup red not relabeled',
  counts: { originalClauses: 38, originalRequired: 100, currentFacets: 105 }, wholeParentPass: false };
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify(binding, null, 2));
fs.writeFileSync(path.join(root, 'entry-config-matrix.json'), JSON.stringify(matrix, null, 2));
console.log(JSON.stringify({ root, inputs: inputs.size, overlays: overlays.map(e => e.file), execute }));
if (!execute) process.exit(0);
const results = [];
for (const job of jobs) {
  const selectedEnv = { ...env, ...job.env };
  for (const name of ['HOME', 'PILOT_HOME']) fs.mkdirSync(selectedEnv[name], { recursive: true });
  const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=120000',
    ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), ...job.files];
  const startedAt = new Date().toISOString();
  const run = spawnSync(executable, argv, { cwd: candidate, env: selectedEnv, encoding: 'utf8', timeout: 140000, maxBuffer: 12 * 1024 ** 2 });
  fs.writeFileSync(path.join(root, `${job.id}.stdout.log`), run.stdout || ''); fs.writeFileSync(path.join(root, `${job.id}.stderr.log`), run.stderr || '');
  const pass = Number(run.stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0);
  const record = { id: job.id, argv, env: selectedEnv, expected: job.expected, pass, startedAt, endedAt: new Date().toISOString(),
    exit: run.status, signal: run.signal, error: run.error?.message ?? null };
  results.push(record); console.log(JSON.stringify(record));
}
const frozenDrift = [...inputs.values()].filter(e => !fs.readFileSync(e.original).equals(fs.readFileSync(e.copy))).map(e => e.file);
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify({ results, frozenDrift, wholeFacetPass: false,
  independentPending: true, untouchedEvidenceNotNewPass: true }, null, 2));
process.exitCode = results.every(r => r.exit === 0 && r.signal === null && r.error === null && r.pass === r.expected) && frozenDrift.length === 0 ? 0 : 1;
