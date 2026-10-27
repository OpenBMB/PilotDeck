import fs from './W6-archive-inputs-20261026.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2];
if (!phase || !/^[a-z0-9-]+$/.test(phase)) throw Error('Unique phase required');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = `${artifacts}/W6/remediation/native-owner-20261026-${phase}`;
if (fs.existsSync(root)) throw Error('Existing evidence must be preserved');
const disk = fs.statfsSync(path.dirname(root));
if (Number(disk.bavail) * Number(disk.bsize) < 10 * 1024 ** 3) throw Error('Less than 10 GiB available');
const discovery = JSON.parse(fs.readFileSync(`${artifacts}/W8/remediation/discovery-owner-web-20261026-d/inputs.json`));
const c5 = JSON.parse(fs.readFileSync(`${artifacts}/W8/remediation/c5-successor-20261026-a/inputs.json`));
const cleanup = JSON.parse(fs.readFileSync(`${artifacts}/W5/plugin-cleanup-successor-c-20261026/candidate.json`));
const c4 = JSON.parse(fs.readFileSync(`${artifacts}/W5/runtime-authority-fixed-d-20261026/candidate.json`));
const entityRepair = JSON.parse(fs.readFileSync(`${artifacts}/W5/entity-source-r77-repair-20261026/candidate.json`));
const phaseRepair = JSON.parse(fs.readFileSync(`${artifacts}/W5/ao-durable-phase-session-repair-20261026-c/candidate.json`));
const previous = JSON.parse(fs.readFileSync(`${artifacts}/W6/remediation/native-owner-20261026-unified3c/inputs.json`));
const candidate = path.join(root, 'PilotDeck');
const selected = new Map(discovery.files.map(row => [row.file, { original: row.copy, owner: 'W8 stable discovery-d closure' }]));
for (const file of ['src/cron/storage/CronEntitySource.ts', 'src/always-on/storage/AlwaysOnEntitySource.ts']) {
  selected.set(file, { original: path.join(entityRepair.candidate, file), owner: 'W5 stable R77 domain repair; independent review separate' });
}
for (const file of ['src/always-on/storage/AlwaysOnEntitySource.ts', 'src/always-on/protocol/phaseSessionKey.ts',
  'src/always-on/runtime/DiscoveryFire.ts']) {
  selected.set(file, { original: path.join(phaseRepair.candidate, file), owner: 'W5 stable AO actual phase-session repair-c; supersedes R77 AO source; review pending' });
}
for (const file of ['tests/sdk/E-phase2-chain-fixture.ts', 'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs',
  'tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs', 'tests/nonfrontend-conformance/W8-native-delete-gateway-worker.mjs',
  'tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts']) {
  selected.set(file, { original: path.join(c5.candidate, file), owner: 'W8 stable C5-a oracle' });
}
for (const file of ['src/extension/plugins/runtime/PluginRuntime.ts',
  'tests/nonfrontend-conformance/W5-plugin-cleanup-retention-20261026.spec.ts',
  'tests/nonfrontend-conformance/W5-plugin-r70-resource-repair-20261025.spec.ts']) {
  selected.set(file, { original: path.join(file === 'src/extension/plugins/runtime/PluginRuntime.ts' ? c4.candidate : cleanup.candidate, file), owner: file === 'src/extension/plugins/runtime/PluginRuntime.ts' ? 'W5 final-d C4 runtime owner; independent review pending' : 'W5 stable cleanup-successor-c; independent review pending' });
}
for (const file of ['tests/nonfrontend-conformance/W5-plugin-runtime-authority-bypass-20261026.spec.ts',
  'tests/nonfrontend-conformance/W5-plugin-runtime-authority-repaired-20261026.spec.ts',
  'tests/nonfrontend-conformance/W6-plugin-contribution-authority.spec.mjs']) {
  selected.set(file, { original: path.join(c4.candidate, file), owner: 'W5 final-d C4 exact tests' });
}
for (const file of [...previous.overlays, 'src/cli/GatewayCommandCatalogBundle.ts', 'src/cli/GatewaySessionResourceLeaseBundle.ts',
  'src/cli/createLocalGateway.ts', 'tests/nonfrontend-conformance/W6-freeze-unified-owner.mjs',
  'tests/nonfrontend-conformance/W6-archive-inputs-20261026.mjs']) {
  selected.set(file, { original: path.join(source, file), owner: 'W6 current finite C3/C6 delta' });
}
if (phase.includes('red-cleanup')) selected.set('src/cli/GatewaySessionResourceLeaseBundle.ts', {
  original: path.join(previous.candidate, 'src/cli/GatewaySessionResourceLeaseBundle.ts'), owner: 'W6 original cleanup counterexample',
});
const inputs = [];
for (const [file, origin] of selected) {
  const copy = path.join(candidate, file);
  fs.mkdirSync(path.dirname(copy), { recursive: true }); fs.copyFileSync(origin.original, copy);
  const info = fs.statSync(origin.original);
  inputs.push({ file, ...origin, copy, bytes: info.size, sourceMtimeMs: info.mtimeMs, copyMtimeMs: fs.statSync(copy).mtimeMs });
}
for (const [file, target] of Object.entries(previous.dependencies)) {
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true }); fs.symlinkSync(target, path.join(candidate, file));
}
for (const dir of ['home', 'tmp', 'scenes']) fs.mkdirSync(path.join(root, dir));
const executable = previous.executable;
const env = { ...previous.env, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'), W6_OWNER_ARTIFACT: path.join(root, 'scenes') };
delete env.W6_OWNER_CASE;
if (phase.includes('red-cleanup')) { env.W6_OWNER_CASE = 'mcp-cleanup-failure'; env.W6_OWNER_SDK_ONLY = '1'; }
const checks = [
  { name: 'types', argv: ['tests/nonfrontend-conformance/W6-plugin-deletion-types.mjs'] },
  { name: 'behavior', argv: ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=90000', 'tests/nonfrontend-conformance/W6-native-owner.spec.mjs'] },
];
if (phase.includes('final')) checks.push(
  { name: 'web-c5', argv: ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=300000',
    'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs'], env: { W8_SPLIT_C5: '1', W8_NATIVE_ARTIFACT: path.join(root, 'web-c5') } },
  { name: 'cleanup-original', argv: ['--import', 'tsx', '--test', '--test-concurrency=1',
    'tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts'] },
  { name: 'cleanup-successor', argv: ['--import', 'tsx', '--test', '--test-concurrency=1',
    '--test-name-pattern=W5 (failed candidate|held candidate|confirmed failed-candidate|disposal during held)',
    'tests/nonfrontend-conformance/W5-plugin-cleanup-retention-20261026.spec.ts'] },
  { name: 'discovery-web', argv: discovery.argv },
);
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, candidate, inputs, dependencies: previous.dependencies,
  externalMutableDependencies: true, executable, env, cwd: candidate, checks, historicalCandidatesModified: false }, null, 2));
for (const check of checks) {
  const checkEnv = { ...env, ...check.env };
  if (check.name === 'web-c5') fs.mkdirSync(checkEnv.W8_NATIVE_ARTIFACT);
  const startedAt = new Date().toISOString();
  const child = spawn(executable, check.argv, { cwd: candidate, env: checkEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(fs.createWriteStream(path.join(root, `${check.name}.stdout.log`))); child.stdout.pipe(process.stdout);
  child.stderr.pipe(fs.createWriteStream(path.join(root, `${check.name}.stderr.log`))); child.stderr.pipe(process.stderr);
  const result = await new Promise(resolve => child.once('exit', (exit, signal) => resolve({ exit, signal })));
  const drift = inputs.filter(row => !fs.readFileSync(row.original).equals(fs.readFileSync(row.copy))).map(row => row.file);
  fs.writeFileSync(path.join(root, `${check.name}.json`), JSON.stringify({ ...result, executable, argv: check.argv, env: checkEnv, startedAt,
    endedAt: new Date().toISOString(), cwd: candidate, drift }, null, 2));
  if (result.exit !== 0 || result.signal || drift.length) { process.exitCode = 1; break; }
}
