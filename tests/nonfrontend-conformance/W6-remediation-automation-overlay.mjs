import { mkdirSync, readdirSync, readFileSync, writeFileSync, symlinkSync, existsSync, appendFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const baseline = join(artifacts, 'repair686');
const [id, ...tests] = process.argv.slice(2);
if (!/^automation-[a-z0-9-]+$/.test(id ?? '') || !tests.length) throw new Error('Unique automation id and explicit tests required');
const disk = statfsSync(artifacts);
const availableBytes = disk.bavail * disk.bsize;
if (availableBytes < 10 * 1024 ** 3) throw new Error('Data free space below 10 GiB; candidate not started');
const candidate = join(artifacts, id);
if (existsSync(candidate)) throw new Error('Immutable candidate already exists');
mkdirSync(candidate);
const overrides = ['src/cli/ProjectAutomationBundle.ts', ...tests];
// A sparse directory overlay keeps all inherited files bound to one frozen source baseline.
function layer(relative = '') {
  const path = join(baseline, relative);
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const rel = relative ? relative + '/' + entry.name : entry.name;
    const target = join(candidate, rel);
    if (overrides.includes(rel)) {
      writeFileSync(target, readFileSync(join(workspace, rel)));
    } else if (overrides.some(file => file.startsWith(rel + '/'))) {
      mkdirSync(target); layer(rel);
    } else symlinkSync(join(baseline, rel), target);
  }
}
layer();
for (const file of overrides) if (!existsSync(join(candidate, file))) throw new Error('Missing overlay file ' + file);
const manifest = { id, baseline, candidate, overrides, inherited: 'Exact frozen repair686 source; dependencies borrowed read-only',
  availableBytesBefore: availableBytes,
  comparisons: overrides.map(file => ({ file, current_equal: readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))) })) };
writeFileSync(join(candidate, 'overlay-manifest.json'), JSON.stringify(manifest, null, 2));
const startedAt = new Date().toISOString();
const command = ['node', '--import', 'tsx', '--test', '--test-concurrency=1', ...tests];
const result = spawnSync(command[0], command.slice(1), { cwd: candidate, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, NODE_OPTIONS: '', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: artifacts } });
const receipt = { id, snapshotId: id, candidateFiles: join(candidate, 'overlay-manifest.json'), command, cwd: candidate,
  startedAt, finishedAt: new Date().toISOString(), exit: result.status, signal: result.signal, error: result.error?.message,
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log'), baseline, overrides };
writeFileSync(receipt.log, result.stdout + result.stderr);
writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt));
console.log((result.stdout + result.stderr).slice(-14000));
process.exitCode = result.status ?? 1;
