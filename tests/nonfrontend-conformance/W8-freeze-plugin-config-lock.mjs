import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statfsSync, symlinkSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawnSync } from 'node:child_process';
import { archiveInput } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation';
const retained = join(artifacts, 'stable-successor-20261025-r3/PilotDeck');
const root = join(artifacts, 'plugin-config-lock-20261025-fixed');
if (existsSync(root)) throw new Error('Receipt directory already exists');
const disk = statfsSync(source);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free');
const candidate = join(root, 'PilotDeck');
mkdirSync(candidate, { recursive: true });
const copied = spawnSync('/usr/bin/rsync', ['-a', '--exclude=node_modules', `${archiveInput(retained)}/`, `${candidate}/`], { encoding: 'utf8' });
if (copied.status !== 0) throw new Error(copied.stderr);
for (const dir of ['node_modules', 'ui/node_modules']) symlinkSync(join(retained, dir), join(candidate, dir));
const overlays = [
  'ui/server/routes/plugins.js', 'ui/server/utils/plugin-loader.js',
  'ui/server/utils/processSpawn.js', 'ui/server/utils/catchLog.js',
  'tests/nonfrontend-conformance/W8-plugin-activation-receipt.spec.mjs',
  'tests/nonfrontend-conformance/W8-plugin-config-lock-receipt.spec.mjs',
  'tests/nonfrontend-conformance/W8-freeze-plugin-config-lock.mjs',
  'tests/nonfrontend-conformance/W6-remediation-plugin-proxy-lifecycle.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-plugin-process-stop.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-plugin-readiness.spec.mjs',
  'ui/server/utils/plugin-process-manager.js',
];
for (const file of overlays) copyFileSync(join(source, file), join(candidate, file));
mkdirSync(join(root, 'tmp'));
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1',
  TMPDIR: join(root, 'tmp'), NODE_ENV: 'test', CI: '1', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
const tests = overlays.filter(file => file.endsWith('.spec.mjs'));
const node22 = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const node25 = '/Users/a1/.nvm/versions/node/v25.5.0/bin/node';
const specs = [
  { name: 'node22-persistence-activation', executable: node22,
    argv: ['--test', '--test-concurrency=1', '--test-timeout=30000', ...tests.slice(0, 2)] },
  { name: 'node25-plugin-controls', executable: node25,
    argv: ['--test', '--test-concurrency=1', '--test-timeout=30000', ...tests] },
];
const inputs = { source, retained, candidate, overlays, dependencyBinding: 'Explicit retained-r3 root/UI links; not standalone',
  env, specs, freeBytes: disk.bavail * disk.bsize, cwd: candidate };
writeFileSync(join(root, 'inputs.json'), JSON.stringify(inputs, null, 2));
const results = [];
for (const spec of specs) {
  const startedAt = new Date().toISOString();
  const run = spawnSync(spec.executable, spec.argv, { cwd: candidate, env, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 ** 2 });
  writeFileSync(join(root, `${spec.name}.stdout.log`), run.stdout ?? '');
  writeFileSync(join(root, `${spec.name}.stderr.log`), run.stderr ?? '');
  results.push({ name: spec.name, startedAt, endedAt: new Date().toISOString(), exit: run.status,
    signal: run.signal, error: run.error?.message ?? null });
  console.log(JSON.stringify(results.at(-1)));
}
const equal = overlays.every(file => readFileSync(join(source, file)).equals(readFileSync(join(candidate, file))));
writeFileSync(join(root, 'results.json'), JSON.stringify({ results, overlaysStillEqual: equal,
  candidateTopLevel: readdirSync(candidate) }, null, 2));
if (!equal || results.some(result => result.exit !== 0 || result.signal || result.error)) process.exitCode = 1;
