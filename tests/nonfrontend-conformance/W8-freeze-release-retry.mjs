import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/release-retry-20261025';
if (existsSync(root)) throw new Error('Receipt directory already exists');
const candidate = join(root, 'PilotDeck');
const files = ['apps/desktop/scripts/retry-release-build.cjs', 'apps/desktop/scripts/retry-release-build.test.mjs',
  'tests/nonfrontend-conformance/W8-freeze-release-retry.mjs'];
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
const executable = '/Users/a1/.nvm/versions/node/v25.5.0/bin/node';
const argv = ['--test', '--test-concurrency=1', 'apps/desktop/scripts/retry-release-build.test.mjs'];
const env = { PATH: '/usr/bin:/bin', HOME: '/Users/a1', NODE_ENV: 'test', CI: '1', TZ: 'UTC' };
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, executable, argv, cwd: candidate, env,
  dependencyBinding: 'Node standard library only; API calls are injected local stubs' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 30000 });
writeFileSync(join(root, 'stdout.log'), run.stdout ?? '');
writeFileSync(join(root, 'stderr.log'), run.stderr ?? '');
const result = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null,
  copiedFilesStillEqual: files.every(file => readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))) };
writeFileSync(join(root, 'results.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
console.log(run.stdout);
console.error(run.stderr);
if (run.status !== 0 || run.signal || run.error || !result.copiedFilesStillEqual) process.exitCode = 1;
