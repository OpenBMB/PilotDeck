import { copyFileSync, mkdirSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveInput } from '../../docs/plan/nonfrontend-conformance/W1/remediation/archive-inputs-20261026.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const base = resolveInput('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/project-binding-activation-0525/successor/candidate');
const phase = process.argv[2];
if (!['red', 'fixed'].includes(phase)) throw new Error('Expected red or fixed');
const disk = statfsSync(source);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free');
const output = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/binding-ui-0555-' + phase;
mkdirSync(output);
const candidate = join(output, 'candidate');
mkdirSync(candidate);
const copy = spawnSync('/usr/bin/rsync', ['-a', '--exclude=node_modules', `${base}/`, `${candidate}/`], { encoding: 'utf8' });
if (copy.status !== 0) throw new Error(copy.stderr);
symlinkSync(join(base, 'node_modules'), join(candidate, 'node_modules'));
const files = ['ui/server/routes/modules.js', 'ui/server/routes/projects.js', 'ui/server/projects.js',
  'tests/nonfrontend-conformance/W8-binding-ui-forwarding.spec.mjs', 'tests/nonfrontend-conformance/W8-freeze-binding-ui.mjs'];
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(source, file), join(candidate, file)); }
mkdirSync(join(output, 'tmp'));
const command = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', 'tests/nonfrontend-conformance/W8-binding-ui-forwarding.spec.mjs'];
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1', CI: '1', NODE_ENV: 'test', TZ: 'UTC',
  TSX_DISABLE_CACHE: '1', TMPDIR: join(output, 'tmp') };
writeFileSync(join(output, 'inputs.json'), JSON.stringify({ base, candidate, files, command, argv, cwd: candidate, env,
  freeBytes: disk.bavail * disk.bsize, dependencyBinding: 'Explicit W1 base node_modules link, ultimately mutable workspace dependencies; not standalone or immutable' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(command, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 60000 });
writeFileSync(join(output, 'stdout.log'), run.stdout ?? '');
writeFileSync(join(output, 'stderr.log'), run.stderr ?? '');
writeFileSync(join(output, 'results.json'), JSON.stringify({ startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null }, null, 2));
console.log(JSON.stringify({ output, exit: run.status }));
console.log(run.stdout);
console.error(run.stderr);
process.exitCode = run.status ?? 1;
