import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2] || 'fixed';
if (!/^[a-z0-9-]+$/.test(phase)) throw Error('Invalid phase');
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-delete-drain-20261025-${phase}`;
if (fs.existsSync(root)) throw Error('Receipt exists');
const candidate = path.join(root, 'PilotDeck');
fs.mkdirSync(candidate, { recursive: true });
const files = [];
function copy(file) {
  if (fs.lstatSync(path.join(source, file)).isSymbolicLink()) return;
  if (fs.statSync(path.join(source, file)).isDirectory()) {
    for (const name of fs.readdirSync(path.join(source, file))) {
      if (['node_modules', '.git', 'logs'].includes(name) || /\.(?:log|db|sqlite)$/.test(name)) continue;
      copy(path.join(file, name));
    }
  } else {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
    fs.copyFileSync(path.join(source, file), path.join(candidate, file));
    files.push(file);
  }
}
for (const dir of ['src', 'packages', 'ui/server', 'ui/shared']) copy(dir);
for (const file of ['package.json', 'ui/package.json', 'tsconfig.json', 'tests/sdk/E-phase2-chain-fixture.ts',
  'tests/nonfrontend-conformance/W8-plugin-delete-drain.spec.mjs', 'tests/nonfrontend-conformance/W8-freeze-plugin-delete-drain.mjs']) copy(file);
const predecessor = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-activation-unknown-fixed/PilotDeck';
const route = 'ui/server/routes/plugins.js';
const red = phase.startsWith('red');
if (red) fs.copyFileSync(path.join(predecessor, route), path.join(candidate, route));
const dependencies = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3/PilotDeck';
for (const file of ['node_modules', 'ui/node_modules']) fs.symlinkSync(path.join(dependencies, file), path.join(candidate, file));
for (const dir of ['home', 'tmp', 'runtime']) fs.mkdirSync(path.join(root, dir));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=45000', 'tests/nonfrontend-conformance/W8-plugin-delete-drain.spec.mjs'];
if (phase === 'wire') argv.splice(5, 0, '--test-name-pattern=actual held');
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
  W8_DELETE_ROOT: root, ...(phase === 'wire' ? { W8_DELETE_WIRE: '1' } : {}), PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, predecessor: red ? predecessor : null,
  dependencies, executable, argv, env, cwd: candidate, limits: 'Actual Express HTTP and local Gateway with held contribution leases; shared bridge accessor fixture returns original local Gateway; external existing dependency links' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 ** 2 });
fs.writeFileSync(path.join(root, 'stdout.log'), run.stdout || '');fs.writeFileSync(path.join(root, 'stderr.log'), run.stderr || '');
const result = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null,
  copiedFilesStillEqual: files.every(file => fs.readFileSync(path.join(candidate, file)).equals(fs.readFileSync(path.join(red && file === route ? predecessor : source, file)))) };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));console.log(run.stdout);console.error(run.stderr);
process.exitCode = run.status === (red ? 1 : 0) && !run.error && !run.signal && result.copiedFilesStillEqual ? 0 : 1;
