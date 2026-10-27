import { copyFileSync, existsSync, mkdirSync, statfsSync, symlinkSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawnSync } from 'node:child_process';
import { archiveInput } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation';
const retained = join(artifacts, 'stable-successor-20261025-r3/PilotDeck');
const phase = process.argv[2];
if (!['red', 'red-v2', 'fixed'].includes(phase)) throw new Error('Expected red, red-v2 or fixed');
const disk = statfsSync(source);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free');
const root = join(artifacts, `startup-residuals-20261025-${phase}`);
if (existsSync(root)) throw new Error('Snapshot already exists');
const candidate = join(root, 'PilotDeck');
mkdirSync(candidate, { recursive: true });
const copied = spawnSync('/usr/bin/rsync', ['-a', '--exclude=node_modules', '--exclude=.git', `${archiveInput(retained)}/`, `${candidate}/`], { encoding: 'utf8' });
if (copied.status !== 0) throw new Error(copied.stderr);
for (const directory of ['node_modules', 'ui/node_modules']) symlinkSync(join(retained, directory), join(candidate, directory));
const files = ['ui/server/webRuntimeSupervisor.js', 'ui/server/routes/modules.js', 'apps/desktop/src/main.ts',
  'tests/nonfrontend-conformance/W8-startup-residuals.test.js', 'tests/nonfrontend-conformance/W8-startup-residuals.config.mjs',
  'tests/nonfrontend-conformance/W8-freeze-startup-residuals.mjs'];
for (const file of files) copyFileSync(join(source, file), join(candidate, file));
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const vitest = join(retained, 'node_modules/.pnpm/vitest@4.1.7_@types+node@22.19.19_jsdom@29.1.1_@noble+hashes@2.2.0__vite@7.3.3_@types+n_c5bc592766ed5d5782c6cd91fa00314f/node_modules/vitest/vitest.mjs');
const argv = [vitest, 'run', '--config', 'tests/nonfrontend-conformance/W8-startup-residuals.config.mjs', '--reporter=verbose'];
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1', TMPDIR: process.env.TMPDIR,
  NODE_ENV: 'test', CI: '1', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ phase, source, candidate, base: retained, files,
  dependencyBinding: 'Retained r3 root/ui node_modules via explicit absolute symlinks; no package installation.',
  command: node, argv, cwd: candidate, env, freeBytesBeforeRun: disk.bavail * disk.bsize }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(node, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 ** 2 });
writeFileSync(join(root, 'stdout.log'), run.stdout ?? '');
writeFileSync(join(root, 'stderr.log'), run.stderr ?? '');
writeFileSync(join(root, 'results.json'), JSON.stringify({ startedAt, endedAt: new Date().toISOString(),
  exit: run.status, signal: run.signal, error: run.error?.message ?? null }, null, 2));
console.log(JSON.stringify({ root, exit: run.status, signal: run.signal }));
console.log(run.stdout);
console.error(run.stderr);
process.exitCode = run.status ?? 1;
