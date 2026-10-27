import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2] || 'initial';
const split = phase.startsWith('split-');
if (!/^[a-z0-9-]+$/.test(phase)) throw Error('Invalid phase');
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/native-delete-20261025-${phase}`;
if (fs.existsSync(root)) throw Error('Receipt exists');
const candidate = path.join(root, 'PilotDeck');
const files = [];
function copy(file) {
  const selected = path.join(source, file);
  if (fs.lstatSync(selected).isSymbolicLink()) return;
  if (fs.statSync(selected).isDirectory()) {
    for (const name of fs.readdirSync(selected)) {
      if (['node_modules', '.git', 'logs'].includes(name) || /\.(?:log|db|sqlite)$/.test(name)) continue;
      copy(path.join(file, name));
    }
    return;
  }
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.copyFileSync(selected, path.join(candidate, file)); files.push(file);
}
for (const dir of ['src', 'packages', 'ui/server', 'ui/shared']) copy(dir);
for (const file of ['package.json', 'ui/package.json', 'tsconfig.json', 'tests/sdk/E-phase2-chain-fixture.ts',
  'tests/nonfrontend-conformance/W8-native-delete.spec.mjs', 'tests/nonfrontend-conformance/W8-native-delete-worker.mjs',
  'tests/nonfrontend-conformance/W8-freeze-native-delete.mjs']) copy(file);
if (split) for (const file of ['W8-native-delete-split.spec.mjs', 'W8-native-delete-split-worker.mjs',
  'W8-native-delete-gateway-worker.mjs']) copy(`tests/nonfrontend-conformance/${file}`);
const dependencies = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3/PilotDeck';
for (const file of ['node_modules', 'ui/node_modules']) fs.symlinkSync(path.join(dependencies, file), path.join(candidate, file));
for (const dir of ['home', 'tmp', 'scenes']) fs.mkdirSync(path.join(root, dir));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=300000',
  `tests/nonfrontend-conformance/W8-native-delete${split ? '-split' : ''}.spec.mjs`];
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
  W8_NATIVE_ARTIFACT: path.join(root, 'scenes'), PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
if (phase.startsWith('split-negative')) env.W8_SPLIT_NEGATIVE = '1';
if (phase.startsWith('split-failures')) env.W8_SPLIT_FAILURES = '1';
if (phase.startsWith('split-all')) env.W8_SPLIT_ALL = '1';
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, dependencies, executable, argv, env,
  cwd: candidate, limits: 'Actual Express/shared bridge/authenticated WS/createLocalGateway/native granting provider/PluginRuntime/optional subprocess;explicit fault controls;no full external/custom host coverage.' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 320000, maxBuffer: 12 * 1024 ** 2 });
fs.writeFileSync(path.join(root, 'stdout.log'), run.stdout || ''); fs.writeFileSync(path.join(root, 'stderr.log'), run.stderr || '');
const drift = files.filter(file => !fs.readFileSync(path.join(candidate, file)).equals(fs.readFileSync(path.join(source, file))));
const result = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal,
  error: run.error?.message ?? null, files: files.length, sourceDrift: drift };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result)); console.log(run.stdout); console.error(run.stderr);
process.exitCode = run.status === 0 && !run.error && !run.signal && !drift.length ? 0 : 1;
