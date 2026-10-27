import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2];
if (!['red', 'fixed', 'fixed-r2'].includes(phase)) throw Error('Expected red, fixed or fixed-r2');
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/web-cleanup-20261025-${phase}`;
if (fs.existsSync(root)) throw Error('Candidate already exists');
const candidate = path.join(root, 'PilotDeck');
const files = ['ui/server/index.js', 'ui/server/utils/plugin-process-manager.js',
  'tests/nonfrontend-conformance/W8-web-startup-cleanup.spec.mjs', 'tests/nonfrontend-conformance/W8-freeze-web-cleanup.mjs'];
for (const file of files) {
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.copyFileSync(path.join(source, file), path.join(candidate, file));
}
const dependency = fs.realpathSync(path.join(source, 'node_modules/typescript'));
fs.mkdirSync(path.join(candidate, 'node_modules'));
fs.symlinkSync(dependency, path.join(candidate, 'node_modules/typescript'));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const args = ['--test', 'tests/nonfrontend-conformance/W8-web-startup-cleanup.spec.mjs'];
const env = { PATH: '/usr/bin:/bin', NODE_ENV: 'test', TZ: 'UTC' };
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ phase, source, candidate, files, dependency, executable, args, env, cwd: candidate }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, args, { cwd: candidate, env, encoding: 'utf8', timeout: 30000 });
fs.writeFileSync(path.join(root, 'stdout.log'), run.stdout ?? '');
fs.writeFileSync(path.join(root, 'stderr.log'), run.stderr ?? '');
const result = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ root, ...result }));
console.log(run.stdout);
process.exitCode = run.status ?? 1;
