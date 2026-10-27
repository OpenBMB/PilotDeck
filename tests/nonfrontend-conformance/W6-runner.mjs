import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6';
const snapshot = join(artifacts, 'snapshot');
const candidate = 'e30d6bd77340af4a4d5dabc92392d879ecaf1ece';
mkdirSync(artifacts, { recursive: true });
const record = [];
const git = (...args) => spawnSync('git', args, { cwd: source, encoding: 'utf8' });
if (git('rev-parse', 'HEAD').stdout.trim() !== candidate) throw new Error('Source candidate drift');
if (process.argv[2] === 'prepare') {
  if (existsSync(snapshot)) throw new Error('Snapshot already exists; preserve original evidence');
  mkdirSync(snapshot);
  const files = git('ls-files', '-z').stdout.split('\0').filter(Boolean);
  for (const path of files) {
    const from = join(source, path), to = join(snapshot, path);
    if (!existsSync(from)) throw new Error('Missing source ' + path);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to, { recursive: false });
    if (!readFileSync(from).equals(readFileSync(to))) throw new Error('Copy differs ' + path);
    record.push({ path, candidate, equal: true });
  }
  mkdirSync(join(snapshot, 'node_modules'));
  for (const dep of readdirSync(join(source, 'node_modules'))) {
    if (dep === '@pilotdeck') continue;
    symlinkSync(join(source, 'node_modules', dep), join(snapshot, 'node_modules', dep));
  }
  mkdirSync(join(snapshot, 'node_modules/@pilotdeck'));
  symlinkSync(join(snapshot, 'packages/sdk'), join(snapshot, 'node_modules/@pilotdeck/sdk'));
  for (const path of ['ui', 'apps/desktop', 'src/context/memory/edgeclaw-memory-core']) {
    if (existsSync(join(source, path, 'node_modules'))) symlinkSync(join(source, path, 'node_modules'), join(snapshot, path, 'node_modules'));
  }
  cpSync(join(source, 'tests/nonfrontend-conformance'), join(snapshot, 'tests/nonfrontend-conformance'), { recursive: true });
  writeFileSync(join(artifacts, 'source-snapshot.json'), JSON.stringify({ candidate, source, snapshot, profile: 'macOS arm64 Node22, original source snapshot with borrowed read-only dependencies', files: record }, null, 2));
  console.log(JSON.stringify({ files: record.length, snapshot, candidate }));
} else {
  const id = process.argv[2];
  if (!/^[A-Za-z0-9_-]+$/.test(id ?? '')) throw new Error('run id required');
  const command = process.argv.slice(3);
  const startedAt = new Date().toISOString();
  const result = spawnSync(command[0], command.slice(1), {
    cwd: snapshot, encoding: 'utf8', timeout: 240000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, W6_ARTIFACT_ROOT: artifacts, PILOTDECK_TELEMETRY_ENABLED: '0', E_ACCEPTANCE_EVIDENCE: join(artifacts, id) }
  });
  const data = { id, candidate, startedAt, finishedAt: new Date().toISOString(), cwd: snapshot, command, exit: result.status, signal: result.signal, error: result.error?.message };
  writeFileSync(join(artifacts, id + '.log'), result.stdout + result.stderr);
  writeFileSync(join(artifacts, id + '.json'), JSON.stringify(data, null, 2));
  console.log(JSON.stringify(data));
  console.log((result.stdout + result.stderr).slice(-8000));
  process.exitCode = result.status ?? 1;
}

