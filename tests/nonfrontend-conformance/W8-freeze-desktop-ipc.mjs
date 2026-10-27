import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const scenario = process.argv[2] || 'ipc-persist';
if (!['ipc-persist', 'normal', 'tray-quit', 'fullscreen-quit', 'native-picker', 'native-picker-memory'].includes(scenario)) throw new Error('Unsupported receipt scenario');
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-${scenario}-20261025${scenario === 'normal' ? '-focus' : ''}`;
if (existsSync(root)) throw new Error('Receipt directory already exists');
const disk = statfsSync(source);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free');
const candidate = join(root, 'PilotDeck');
const files = [
  'package.json',
  'apps/desktop/scripts/verify-desktop-lifecycle.cjs',
  'apps/desktop/scripts/fixtures/desktop-lifecycle.cjs',
  ...['catchLog.js', 'catchLog.cjs', 'processTree.js', 'processIdentity.cjs', 'processScope.cjs', 'processGuardian.cjs', 'processJobHost.cjs', 'processJob.ps1']
    .map(file => `ui/server/utils/${file}`),
  'tests/nonfrontend-conformance/W8-freeze-desktop-ipc.mjs',
];
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
for (const dir of ['apps/desktop/src', 'apps/desktop/resources/icons']) cpSync(join(source, dir), join(candidate, dir), { recursive: true });
const require = createRequire(join(source, 'apps/desktop/scripts/verify-desktop-lifecycle.cjs'));
const dependencies = {};
const modules = join(candidate, 'apps/desktop/node_modules');
mkdirSync(modules);
for (const name of ['typescript', 'electron', 'electron-updater']) {
  const target = realpathSync(dirname(require.resolve(`${name}/package.json`)));
  dependencies[name] = { target, version: JSON.parse(readFileSync(join(target, 'package.json'), 'utf8')).version };
  symlinkSync(target, join(modules, name));
}
mkdirSync(join(root, 'tmp'));
const executable = '/Users/a1/.nvm/versions/node/v25.5.0/bin/node';
const argv = ['apps/desktop/scripts/verify-desktop-lifecycle.cjs', scenario];
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1', TMPDIR: join(root, 'tmp'),
  NODE_ENV: 'test', CI: '1', TZ: 'UTC' };
if (scenario === 'native-picker' || scenario === 'native-picker-memory') {
  env.PILOTDECK_TEST_PICKER_FILE = join(root, 'native-picker.txt');
  writeFileSync(env.PILOTDECK_TEST_PICKER_FILE, 'W8 private native picker fixture\n');
}
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, copiedDirectories: ['apps/desktop/src', 'apps/desktop/resources/icons'],
  dependencies, dependencyBinding: 'Existing installed absolute package targets; transitive packages remain external', executable, argv, cwd: candidate, env,
  freeBytes: disk.bavail * disk.bsize }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 ** 2 });
writeFileSync(join(root, 'stdout.log'), run.stdout ?? '');
writeFileSync(join(root, 'stderr.log'), run.stderr ?? '');
const result = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null,
  copiedFilesStillEqual: files.every(file => readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))) };
writeFileSync(join(root, 'results.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
console.log(run.stdout);
console.error(run.stderr);
if (run.status !== 0 || run.signal || run.error || !result.copiedFilesStillEqual) process.exitCode = 1;
