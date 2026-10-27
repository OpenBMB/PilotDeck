import { mkdirSync, statfsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { resolveInput } from '../../docs/plan/nonfrontend-conformance/W1/remediation/archive-inputs-20261026.mjs';

const candidate = resolveInput('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/project-binding-activation-0525/successor/candidate');
const output = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/review-W1-binding-0555';
const disk = statfsSync(candidate);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free');
mkdirSync(output);
mkdirSync(join(output, 'tmp'));
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1', NODE_ENV: 'test', CI: '1', TZ: 'UTC',
  TSX_DISABLE_CACHE: '1', TMPDIR: join(output, 'tmp') };
const test = 'tests/nonfrontend-conformance/W1-project-binding-activation.spec.ts';
const processes = [
  { name: 'independent-tests', argv: ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', test] },
  { name: 'independent-strict', argv: ['node_modules/typescript/bin/tsc', '--noEmit', '--target', 'ES2022', '--module', 'NodeNext',
    '--moduleResolution', 'NodeNext', '--strict', '--skipLibCheck', '--esModuleInterop', '--jsx', 'react-jsx', '--types', 'node', test] },
];
writeFileSync(join(output, 'inputs.json'), JSON.stringify({ candidate, command: node, cwd: candidate, env, processes,
  freeBytes: disk.bavail * disk.bsize, dependencyBinding: 'W1 candidate explicitly links mutable workspace node_modules; dependency closure is not self-contained or immutable' }, null, 2));
const results = [];
for (const entry of processes) {
  const startedAt = new Date().toISOString();
  const run = spawnSync(node, entry.argv, { cwd: candidate, env, encoding: 'utf8', timeout: 60000 });
  writeFileSync(join(output, entry.name + '.stdout.log'), run.stdout ?? '');
  writeFileSync(join(output, entry.name + '.stderr.log'), run.stderr ?? '');
  results.push({ name: entry.name, startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null });
  console.log(entry.name, run.status, run.stdout, run.stderr);
}
writeFileSync(join(output, 'results.json'), JSON.stringify(results, null, 2));
process.exitCode = results.some(result => result.exit !== 0) ? 1 : 0;
