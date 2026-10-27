import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { readArchivedInput, copyArchivedInput, archivedInput } from './W6-archive-inputs-20261026.mjs';

const source = fileURLToPath(new URL('../..', import.meta.url));
const baselineRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W7/remediation/W8-native-delete54-review';
const baseline = path.join(baselineRoot, 'PilotDeck');
const phase = process.argv[2] ?? 'initial';
if (!/^[a-z0-9-]+$/.test(phase)) throw Error('Invalid phase');
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/native-owner-20261026-${phase}`;
if (fs.existsSync(root)) throw Error('Existing evidence must be preserved');
const disk = fs.statfsSync(path.dirname(root));
if (Number(disk.bavail) * Number(disk.bsize) < 10 * 1024 ** 3) throw Error('Less than 10 GiB available');
const candidate = path.join(root, 'PilotDeck');
const originalInputs = JSON.parse(fs.readFileSync(path.join(baselineRoot, 'inputs.json')));
const overlays = ['tests/nonfrontend-conformance/W6-native-owner.spec.mjs',
  'tests/nonfrontend-conformance/W6-archive-inputs-20261026.mjs',
  'tests/nonfrontend-conformance/W6-native-owner-worker.mjs', 'tests/nonfrontend-conformance/W6-freeze-native-owner.mjs'];
if (phase.startsWith('fixed') || phase === 'final') overlays.push('src/cli/ProjectRuntimeRegistry.ts');
if (phase.startsWith('activation') || phase.startsWith('sdk-client') || phase.startsWith('unified')) overlays.push('src/cli/ProjectRuntimeRegistry.ts', 'src/cli/ProjectSessionFactory.ts',
  'src/cli/ProjectSessionRuntimeBundle.ts', 'src/cli/GatewayRuntimeRefreshBundle.ts', 'src/gateway/protocol/types.ts',
  'src/gateway/protocol/reloadConfigResult.ts',
  'tests/nonfrontend-conformance/W6-plugin-deletion-types.mjs');
if (phase.startsWith('unified3')) overlays.push('src/cli/PluginContributionAuthority.ts', 'src/cli/ProjectRuntimeResourcesBundle.ts',
  'src/cli/NativePluginDeletionCoverage.ts');
const inputs = [];
for (const file of new Set([...originalInputs.files, ...overlays])) {
  const original = path.join(overlays.includes(file) ? source : baseline, file);
  const copy = path.join(candidate, file);
  fs.mkdirSync(path.dirname(copy), { recursive: true }); copyArchivedInput(original, copy);
  const archived = archivedInput(original);
  const info = archived ? { size: archived.size, mtime: new Date(Number(archived.mtimeNs) / 1e6) } : fs.statSync(original);
  inputs.push({ file, original, copy, length: info.size, mtime: info.mtime.toISOString() });
}
for (const [file, target] of Object.entries(originalInputs.dependencies)) {
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.symlinkSync(target, path.join(candidate, file));
}
for (const dir of ['home', 'tmp', 'scenes']) fs.mkdirSync(path.join(root, dir));
const executable = originalInputs.executable;
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=90000', 'tests/nonfrontend-conformance/W6-native-owner.spec.mjs'];
const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
  W6_OWNER_ARTIFACT: path.join(root, 'scenes'), PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1' };
if (phase !== 'initial' && phase !== 'final' && !phase.startsWith('unified')) env.W6_OWNER_SDK_ONLY = '1';
if (phase.startsWith('fixed') || phase.startsWith('red')) env.W6_OWNER_CASE = 'sdk-held';
if (phase === 'red-rebuild') env.W6_OWNER_CASE = 'sdk-rebuild-clear';
if (phase.startsWith('activation')) env.W6_OWNER_CASE = 'activation';
if (phase.startsWith('sdk-client')) env.W6_OWNER_CASE = 'sdk-client';
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ baseline, candidate, source, inputs, overlays,
  dependencies: originalInputs.dependencies, executable, argv, env, cwd: candidate }, null, 2));
const startedAt = new Date().toISOString();
const child = spawn(executable, argv, { cwd: candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.pipe(fs.createWriteStream(path.join(root, 'stdout.log'))); child.stdout.pipe(process.stdout);
child.stderr.pipe(fs.createWriteStream(path.join(root, 'stderr.log'))); child.stderr.pipe(process.stderr);
const result = await new Promise(resolve => child.once('exit', (exit, signal) => resolve({ exit, signal })));
fs.writeFileSync(path.join(root, 'result.json'), JSON.stringify({ ...result, startedAt, endedAt: new Date().toISOString(),
  baselineModified: inputs.some(row => !readArchivedInput(row.original).equals(fs.readFileSync(row.copy))) }, null, 2));
process.exitCode = result.exit === 0 && !result.signal ? 0 : 1;
