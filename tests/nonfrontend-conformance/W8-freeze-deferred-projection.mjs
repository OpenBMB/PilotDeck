import { copyFileSync, mkdirSync, statfsSync, symlinkSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const artifactRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation';
const retained = join(artifactRoot, 'stable-successor-20261025-r3/PilotDeck');
const phase = process.argv[2];
if (!['red', 'fixed'].includes(phase)) throw new Error('Expected red or fixed');
const disk = statfsSync(source);
const freeBytes = disk.bavail * disk.bsize;
if (freeBytes < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free');
const root = join(artifactRoot, `deferred-projection-20261025-${phase}`);
mkdirSync(root);
const candidate = join(root, 'PilotDeck');
const files = ['ui/package.json', 'ui/server/staffdeck-publish-runtime.mjs', 'ui/server/staffdeck-publish-route.js',
  'ui/server/utils/catchLog.js', 'ui/server/utils/catchLog.cjs',
  'tests/nonfrontend-conformance/W8-deferred-projection.spec.mjs',
  'tests/nonfrontend-conformance/W8-freeze-deferred-projection.mjs'];
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
symlinkSync(join(retained, 'ui/node_modules'), join(candidate, 'ui/node_modules'));
const command = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--test', '--test-concurrency=1', '--test-timeout=30000', 'tests/nonfrontend-conformance/W8-deferred-projection.spec.mjs'];
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1', CI: '1', TZ: 'UTC', NODE_ENV: 'test' };
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, candidate, retained, files, command, argv, env,
  cwd: candidate, freeBytesBeforeRun: freeBytes, dependencyBinding: 'Explicit retained r3 ui/node_modules symlink; no installation or standalone claim' }, null, 2));
const startedAt = new Date().toISOString();
const result = spawnSync(command, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 60000 });
writeFileSync(join(root, 'stdout.log'), result.stdout ?? '');
writeFileSync(join(root, 'stderr.log'), result.stderr ?? '');
writeFileSync(join(root, 'results.json'), JSON.stringify({ startedAt, endedAt: new Date().toISOString(), exit: result.status,
  signal: result.signal, error: result.error?.message ?? null }, null, 2));
console.log(JSON.stringify({ root, exit: result.status }));
console.log(result.stdout);
console.error(result.stderr);
process.exitCode = result.status ?? 1;
