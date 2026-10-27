import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/plugin-participant-20261025-r3';
if (fs.existsSync(root)) throw Error('Receipt exists');
const candidate = path.join(root, 'PilotDeck');
const files = [];
function copy(file) {
  const selected = path.join(source, file);
  if (fs.lstatSync(selected).isSymbolicLink()) return;
  if (fs.statSync(selected).isDirectory()) {
    for (const name of fs.readdirSync(selected)) {
      if (['node_modules', '.git', 'logs'].includes(name) || /\.(?:log|db|sqlite)$/.test(name)) continue;
      copy(path.join(file, name));
    }
    return;
  }
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.copyFileSync(selected, path.join(candidate, file)); files.push(file);
}
for (const dir of ['src', 'packages', 'ui/server', 'ui/shared']) copy(dir);
for (const file of ['package.json', 'ui/package.json', 'tsconfig.json', 'tests/sdk/E-phase2-chain-fixture.ts',
  'tests/nonfrontend-conformance/W8-plugin-delete-drain.spec.mjs',
  'tests/nonfrontend-conformance/W8-plugin-deletion-consumer.spec.mjs',
  'tests/nonfrontend-conformance/W8-plugin-participant.spec.mjs',
  'tests/nonfrontend-conformance/W8-plugin-participant-worker.mjs',
  'tests/nonfrontend-conformance/W8-freeze-plugin-participant.mjs']) copy(file);
const dependencies = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3/PilotDeck';
for (const file of ['node_modules', 'ui/node_modules']) fs.symlinkSync(path.join(dependencies, file), path.join(candidate, file));
for (const dir of ['home', 'tmp', 'participants']) fs.mkdirSync(path.join(root, dir));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=45000',
  'tests/nonfrontend-conformance/W8-plugin-participant.spec.mjs',
  'tests/nonfrontend-conformance/W8-plugin-deletion-consumer.spec.mjs',
  'tests/nonfrontend-conformance/W8-plugin-delete-drain.spec.mjs'];
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
  W8_DELETE_ROOT: root, W8_DELETE_WIRE: '1', W8_PARTICIPANT_ARTIFACT: path.join(root, 'participants'),
  PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, dependencies, executable,
  argv, env, cwd: candidate, limits: 'Real local participant resources;actual Gateway unknown refusal;route resource fixtures. No production coverage provider or successful real permit.' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 150000, maxBuffer: 8 * 1024 ** 2 });
fs.writeFileSync(path.join(root, 'stdout.log'), run.stdout || '');fs.writeFileSync(path.join(root, 'stderr.log'), run.stderr || '');
const drift = files.filter(file => !fs.readFileSync(path.join(candidate, file)).equals(fs.readFileSync(path.join(source, file))));
const result = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal,
  error: run.error?.message ?? null, files: files.length, sourceDrift: drift };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));console.log(run.stdout);console.error(run.stderr);
process.exitCode = run.status === 0 && !run.error && !run.signal && !drift.length ? 0 : 1;
