import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const source = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const phase = process.argv[2] || 'fixed';
if (!/^[a-z0-9-]+$/.test(phase)) throw new Error('Invalid receipt suffix');
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-${phase}`;
if (existsSync(root)) throw new Error('Receipt already exists');
const candidate = join(root, 'PilotDeck');
const files = [
  'package.json', 'ui/server/routes/plugins.js', 'ui/server/utils/plugin-loader.js',
  'ui/server/utils/plugin-process-manager.js', 'ui/server/utils/plugin-runtime-owner.js',
  ...['catchLog.js', 'catchLog.cjs', 'processSpawn.js', 'processIdentity.cjs'].map(file => `ui/server/utils/${file}`),
  ...['W8-plugin-runtime-worker.mjs', 'W8-plugin-runtime-owner.spec.mjs', 'W8-freeze-plugin-runtime-owner.mjs',
    'W8-plugin-activation-receipt.spec.mjs', 'W8-plugin-config-lock-receipt.spec.mjs'].map(file => `tests/nonfrontend-conformance/${file}`),
];
const spawnRed = phase.startsWith('spawn-red');
const timeoutRed = phase === 'timeout-red';
const stopRed = phase === 'stop-unknown-red';
const activationRed = phase === 'activation-unknown-red';
const baseline = activationRed
  ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-stop-unknown-fixed-r2/PilotDeck'
  : stopRed
  ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-startup-fixed/PilotDeck'
  : timeoutRed
  ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-spawn-fixed/PilotDeck'
  : spawnRed
  ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-drain-fixed/PilotDeck'
  : phase === 'drain-red'
  ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-runtime-owner-20261025-final/PilotDeck'
  : '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-config-lock-20261025-fixed/PilotDeck';
const red = phase === 'red' || phase === 'drain-red' || spawnRed || timeoutRed || stopRed || activationRed;
const replaced = ['ui/server/routes/plugins.js', 'ui/server/utils/plugin-loader.js', 'ui/server/utils/plugin-process-manager.js',
  ...(phase === 'drain-red' || spawnRed || timeoutRed || stopRed || activationRed ? ['ui/server/utils/plugin-runtime-owner.js'] : [])];
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  cpSync(join(red && replaced.includes(file) ? baseline : source, file), join(candidate, file));
}
const retained = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/stable-successor-20261025-r3/PilotDeck';
for (const directory of ['node_modules', 'ui/node_modules']) symlinkSync(join(retained, directory), join(candidate, directory));
mkdirSync(join(root, 'tmp')); mkdirSync(join(root, 'home'));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--test', '--test-concurrency=1', '--test-timeout=120000', 'tests/nonfrontend-conformance/W8-plugin-runtime-owner.spec.mjs'];
if (phase === 'red') argv.splice(3, 0, '--test-name-pattern=real independent|runtime success|uninstall after');
else if (phase === 'drain-red') argv.splice(3, 0, '--test-name-pattern=stop admission|local unknown');
else if (spawnRed) argv.splice(3, 0, '--test-name-pattern=failed OS spawn');
else if (timeoutRed) argv.splice(3, 0, '--test-name-pattern=readiness timeout confirms');
else if (stopRed) argv.splice(3, 0, '--test-name-pattern=unconfirmed stop during');
else if (activationRed) argv.splice(3, 0, '--test-name-pattern=unconfirmed startup never');
else argv.push('tests/nonfrontend-conformance/W8-plugin-activation-receipt.spec.mjs', 'tests/nonfrontend-conformance/W8-plugin-config-lock-receipt.spec.mjs');
const env = { PATH: `${dirname(executable)}:/usr/bin:/bin`, HOME: join(root, 'home'), TMPDIR: join(root, 'tmp'), TZ: 'UTC', NODE_ENV: 'test' };
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, baseline: red ? baseline : null, candidate, files, retained, executable, argv, env, cwd: candidate,
  dependency: 'Existing retained r3 external dependency links; actual Express routes and node:sqlite; no better-sqlite3' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 ** 2 });
writeFileSync(join(root, 'stdout.log'), run.stdout ?? ''); writeFileSync(join(root, 'stderr.log'), run.stderr ?? '');
const results = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null,
  copiedFilesStillEqual: files.every(file => readFileSync(join(candidate, file)).equals(readFileSync(join(red && replaced.includes(file) ? baseline : source, file)))) };
writeFileSync(join(root, 'results.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results)); console.log(run.stdout); console.error(run.stderr);
if (run.status !== (red ? 1 : 0) || run.signal || run.error || !results.copiedFilesStillEqual) process.exitCode = 1;
