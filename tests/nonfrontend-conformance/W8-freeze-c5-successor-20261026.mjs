import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2] || 'a';
assert.match(phase, /^[a-z0-9-]+$/);
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/c5-successor-20261026-${phase}`;
assert.equal(fs.existsSync(root), false, 'Never overwrite a candidate');
const disk = fs.statfsSync(path.dirname(root));
const availableGiB = Number(disk.bavail) * Number(disk.bsize) / 1024 ** 3;
assert.ok(availableGiB >= 10, '10 GiB execution gate');
const historical = path.join(source, 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-native-delete-54-2330-receipt.json');
const review = JSON.parse(fs.readFileSync(historical, 'utf8'));
const base = review.author_candidate;
const previous = JSON.parse(fs.readFileSync(path.join(path.dirname(base), 'inputs.json'), 'utf8'));
const prepared = JSON.parse(fs.readFileSync(path.join(source, 'docs/plan/nonfrontend-conformance/W8/remediation/unified-stable-files-20261026.json'), 'utf8'));
const candidate = path.join(root, 'PilotDeck');
const changed = ['ui/server/routes/plugins.js', 'ui/server/utils/plugin-loader.js', 'ui/server/utils/plugin-deletion-participant.js',
  'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs',
  'tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs', 'tests/nonfrontend-conformance/W8-native-delete-gateway-worker.mjs'];
const extra = ['tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts',
  'tests/nonfrontend-conformance/W8-freeze-c5-successor-20261026.mjs',
  'tests/nonfrontend-conformance/W5-plugin-r70-resource-repair-20261025.spec.ts'];
const entries = new Map();
function copy(file, from, provenance) {
  const original = path.join(from, file), selected = path.join(candidate, file);
  if (!fs.statSync(original).isFile()) return;
  fs.mkdirSync(path.dirname(selected), { recursive: true }); fs.copyFileSync(original, selected);
  const a = fs.statSync(original), b = fs.statSync(selected);
  entries.set(file, { file, original, copy: selected, provenance, bytes: a.size,
    sourceMtimeMs: a.mtimeMs, copyMtimeMs: b.mtimeMs, source: from });
}
for (const file of previous.files) copy(file, base, 'REVIEW54_BASE');
for (const record of prepared.named_files) if (!entries.has(record.file)) copy(record.file, source, 'NAMED_UNIFIED_METADATA_NOT_EXECUTED');
for (const file of [...changed, ...extra]) copy(file, source, 'C5_NAMED_DELTA_OR_ORACLE');
const dependencies = previous.dependencies;
for (const file of ['node_modules', 'ui/node_modules']) fs.symlinkSync(path.join(dependencies, file), path.join(candidate, file));
for (const dir of ['home', 'tmp', 'scenes', 'cleanup']) fs.mkdirSync(path.join(root, dir), { recursive: true });
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
  PILOT_HOME: path.join(root, 'pilot-home'), W8_NATIVE_ARTIFACT: path.join(root, 'scenes'), W8_SPLIT_C5: '1',
  PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
const runs = [
  { id: 'web', file: 'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs', expected: '9/9;seven repeated because shared route/target/participant changed' },
  { id: 'cleanup', file: 'tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts', expected: 'Original owner must retain cleanup failure;record actual red without relabeling' },
];
const matrix = [
  { entry: 'Express DELETE/shared bridge/auth WS/createLocalGateway/native wholeRegistryDrain', configuration: 'Same HOME/canonical managed global target;one project;no session/model/channel', runs: ['web'],
    delta: 'Actual HTTP disconnect while original plugin SIGTERM waits;confirmed stop then unchanged source/config cancelled;SDK config-only survivor rebuild failure retains fence' },
  { entry: 'PluginRuntime/createPluginDeletionOwner/finish(cancelled)', configuration: 'Trusted builtin factory;fresh router resource;validator false;allocated disposer throws;two attempts then runtime.dispose', runs: ['cleanup'],
    delta: 'R72 missing allocated-candidate cleanup-error retention control' },
  { entry: 'R72 B no-factory/factory controls', configuration: 'Read-only exact owner files/oracle included;accepted safety contract retained', runs: [], limit: 'No unaffected8 rerun or old red rewritten;not combined15 pass' },
  { entry: 'Desktop/SDK business sessions/installed/native release/Windows', configuration: 'Named metadata included only', runs: [], limit: 'No desktop closure execution/new session/install/deployment;Windows USER_EXCLUDED_NOT_TESTED' },
];
const metadata = spawnSync(executable, ['--import', 'tsx', '--input-type=module', '-e',
  'import{createRequire}from"node:module";const r=createRequire(import.meta.url);console.log(JSON.stringify({node:process.version,abi:process.versions.modules,tsx:r.resolve("tsx"),sqlite:r.resolve("better-sqlite3"),sqliteVersion:r("better-sqlite3/package.json").version,sqliteConstruction:new(r("better-sqlite3"))(":memory:").prepare("select 1 value").get()}))'],
  { cwd: candidate, env, encoding: 'utf8' });
assert.equal(metadata.status, 0, metadata.stderr);
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, base, candidate, availableGiB, gateGiB: 10,
  files: [...entries.values()], changed, dependencies, externalMutableDependencyClosure: true,
  dependencyMetadata: JSON.parse(metadata.stdout.trim()), env, executable, cwd: candidate, matrix,
  historicalCandidateModified: false, wholeFacetPass: false }, null, 2));
const results = [];
for (const run of runs) {
  const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=300000', run.file];
  const selectedEnv = run.id === 'cleanup' ? { ...env, W8_NATIVE_ARTIFACT: path.join(root, 'cleanup') } : env;
  const startedAt = new Date().toISOString();
  const result = spawnSync(executable, argv, { cwd: candidate, env: selectedEnv, encoding: 'utf8', timeout: 320000, maxBuffer: 12 * 1024 ** 2 });
  fs.writeFileSync(path.join(root, `${run.id}.stdout.log`), result.stdout || '');
  fs.writeFileSync(path.join(root, `${run.id}.stderr.log`), result.stderr || '');
  results.push({ ...run, argv, startedAt, endedAt: new Date().toISOString(), exit: result.status,
    signal: result.signal, error: result.error?.message ?? null });
  console.log(run.id, result.status, result.stdout, result.stderr);
}
const drift = [...entries.values()].filter(e => !fs.readFileSync(e.original).equals(fs.readFileSync(e.copy))).map(e => e.file);
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify({ results, drift, naturalCompletion: results.every(r => r.signal === null && r.error === null),
  wholeFacetPass: false, independentReviewPending: true }, null, 2));
process.exitCode = results.every(r => r.exit === 0) && drift.length === 0 ? 0 : 1;
