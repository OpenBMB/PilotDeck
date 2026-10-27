import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2] || 'b'; assert.match(phase, /^[a-z0-9-]+$/);
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/discovery-owner-web-20261026-${phase}`;
assert.equal(fs.existsSync(root), false, 'Never overwrite a successor');
const stat = fs.statfsSync(path.dirname(root));
const availableGiB = Number(stat.bavail) * Number(stat.bsize) / 1024 ** 3;
assert.ok(availableGiB >= 10, '10 GiB execution gate');
const candidate = path.join(root, 'PilotDeck'), files = [];
const c5 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/c5-successor-20261026-a';
function copy(file) {
  const original = path.join(source, file), selected = path.join(candidate, file);
  const stat = fs.lstatSync(original); if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(original)) {
      if (['node_modules', '.git', 'logs'].includes(name) || /\.(?:log|db|sqlite)$/.test(name)) continue;
      copy(path.join(file, name));
    }
    return;
  }
  fs.mkdirSync(path.dirname(selected), { recursive: true }); fs.copyFileSync(original, selected);
  const captured = fs.statSync(selected), previous = path.join(c5, 'PilotDeck', file);
  files.push({ file, original, copy: selected, bytes: stat.size, sourceMtimeMs: stat.mtimeMs, copyMtimeMs: captured.mtimeMs,
    previousC5Path: fs.existsSync(previous) ? previous : null,
    previousC5BytesEqual: fs.existsSync(previous) ? fs.readFileSync(previous).equals(fs.readFileSync(selected)) : null });
}
for (const dir of ['src', 'packages', 'ui/server', 'ui/shared']) copy(dir);
for (const file of ['package.json', 'ui/package.json', 'tsconfig.json',
  'tests/nonfrontend-conformance/W8-discovery-owner-web-20261026.spec.ts',
  'tests/nonfrontend-conformance/W8-freeze-discovery-owner-web-20261026.mjs']) copy(file);
const dependencies = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3/PilotDeck';
for (const file of ['node_modules', 'ui/node_modules']) fs.symlinkSync(path.join(dependencies, file), path.join(candidate, file));
for (const dir of ['home', 'tmp', 'pilot-home', 'scene']) fs.mkdirSync(path.join(root, dir), { recursive: true });
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), PILOT_HOME: path.join(root, 'pilot-home'),
  TMPDIR: path.join(root, 'tmp'), W8_DISCOVERY_ARTIFACT: root,
  PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=120000',
  'tests/nonfrontend-conformance/W8-discovery-owner-web-20261026.spec.ts'];
const metadata = spawnSync(executable, ['--import', 'tsx', '--input-type=module', '-e',
  'import{createRequire}from"node:module";const r=createRequire(import.meta.url);console.log(JSON.stringify({node:process.version,abi:process.versions.modules,tsx:r.resolve("tsx"),sqlite:r.resolve("better-sqlite3"),sqliteVersion:r("better-sqlite3/package.json").version,sqliteConstruction:new(r("better-sqlite3"))(":memory:").prepare("select 1 value").get()}))'],
  { cwd: candidate, env, encoding: 'utf8' });
assert.equal(metadata.status, 0, metadata.stderr);
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, availableGiB, gateGiB: 10,
  executable, argv, cwd: candidate, env, dependencies, externalMutableDependencyClosure: true,
  dependencyMetadata: JSON.parse(metadata.stdout.trim()),
  predecessor: c5, predecessorModified: false, scope: 'F04/F06 original projects HTTP route/adapter/native store integration only',
  matrix: [{ entry: 'projects POST work-cycles apply/archive -> original discovery-plans.js -> DiscoveryPlanService/native stores',
    configurations: '12 scenes: success/error/throw/archive x active pointer target/other/none;held apply probes tokenless failed/completed refusal',
    gateway: 'Real shared bridge/RemoteGateway/authenticated WS/GatewayWsConnection;only apply owner response is controlled',
    resources: 'Physical task-owned snapshot-copy workspace disposal;other workspace preserved',
    limits: 'No actual model/apply agent/session/send/install/deployment;no W5 callback injected into Web;Windows USER_EXCLUDED_NOT_TESTED' }],
  c5Disposition: 'a retained Web9/9 author and cleanup0/1 RED;57 W5 repair/58 W7 review assigned separately;no C5 rerun or acceptance inferred',
  wholeFacetPass: false }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 140000, maxBuffer: 12 * 1024 ** 2 });
fs.writeFileSync(path.join(root, 'stdout.log'), run.stdout || ''); fs.writeFileSync(path.join(root, 'stderr.log'), run.stderr || '');
const currentSourceDrift = files.filter(e => !fs.readFileSync(e.original).equals(fs.readFileSync(e.copy))).map(e => e.file);
const results = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null,
  files: files.length, currentSourceDrift, naturalCompletion: run.status === 0 && run.signal === null && !run.error, wholeFacetPass: false,
  independentReviewPending: true, historicalA54Modified: false };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results)); console.log(run.stdout); console.error(run.stderr);
process.exitCode = run.status === 0 && !run.signal && !run.error ? 0 : 1;
