import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readArchivedInput, copyArchivedInput } from './W6-archive-inputs-20261026.mjs';

const workspace = fileURLToPath(new URL('../..', import.meta.url));
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const name = process.argv.find(arg => arg.startsWith('--name='))?.slice(7) ?? 'producer-receiver-a-20261026';
assert.match(name, /^producer-receiver-[a-z]-20261026$/);
const root = path.join(artifacts, name), candidate = path.join(root, 'PilotDeck');
const base = JSON.parse(fs.readFileSync(path.join(artifacts, 'final-integration-successor-f-20261026/inputs.json')));
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const nativeProducerRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-interfaces-successor-20261026-b/PilotDeck';
const nativeProducerFiles = ['src/always-on/runtime/NativeAutomationStorageAssembly.ts',
  'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts',
  'src/cron/runtime/CronProjectStorageProvider.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts',
  'tests/nonfrontend-conformance/W5-native-producer-gaps-20261026.spec.ts'];
const interfaces = ['src/always-on/runtime/AlwaysOnManager.ts', 'src/plan-todo/runtime/NativePlanTodoRuntime.ts',
  'src/always-on/runtime/createApplyHandler.ts', 'tests/nonfrontend-conformance/W5-producer-metadata-interfaces-1317-20261026.spec.ts'];
const overlays = ['src/cli/ModuleAssemblyAssociation.ts', 'src/cli/ProjectAutomationBundle.ts',
  'src/cli/ProjectSessionRuntimeBundle.ts', 'src/cli/SessionPlanTodoBundle.ts', 'src/cli/createLocalGateway.ts', 'src/cli/pilotdeck.ts',
  'tests/nonfrontend-conformance/W6-producer-metadata-receiver-20261026.spec.ts',
  'tests/nonfrontend-conformance/W6-producer-owner-generation-20261026.spec.ts',
  'tests/nonfrontend-conformance/W6-producer-receiver-candidate-20261026.mjs'];
overlays.push('tests/nonfrontend-conformance/W6-native-owner-drain-gates-20261026.spec.ts');
overlays.push('tests/nonfrontend-conformance/W6-root-ownership-successor-20261026.spec.ts');
function gate() {
  const disk = fs.statfsSync(artifacts), freeGiB = Number(disk.bavail) * Number(disk.bsize) / 1024 ** 3;
  assert.ok(freeGiB >= 10, `Disk gate ${freeGiB}`);
  return freeGiB;
}
if (!process.argv.includes('--run')) {
  const freeGiB = gate();
  assert.ok(!fs.existsSync(root));
  const inputs = new Map();
  function copy(file, original, owner) {
    const target = path.join(candidate, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    copyArchivedInput(original, target);
    inputs.set(file, { file, original, copy: target, owner, bytes: fs.statSync(target).size });
  }
  for (const entry of base.inputs) copy(entry.file, path.join(base.candidate, entry.file), 'immutable-F');
  copy('tests/nonfrontend-conformance/W6-archive-inputs-20261026.mjs', path.join(workspace, 'tests/nonfrontend-conformance/W6-archive-inputs-20261026.mjs'), 'W6-archive-reader');
  for (const file of overlays) copy(file, path.join(workspace, file), 'W6-finite-receiver');
  if (process.argv.includes('--native-producers')) {
    for (const file of [...nativeProducerFiles, ...interfaces]) copy(file, path.join(nativeProducerRoot, file), 'W5-final-B-nine-production');
    const file = 'tests/nonfrontend-conformance/W5-native-fallback-owner-20261026.spec.ts';
    copy(file, '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/native-fallback-owner-20261026/PilotDeck/' + file, 'W5-frozen-native-fallback');
  }
  if (process.argv.includes('--original-lazy')) {
    const file = 'tests/nonfrontend-conformance/W5-root-native-generation-20261026.spec.ts';
    copy(file, '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/root-integration-independent-20261026-b/PilotDeck/' + file,
      'W5-unchanged-original-lazy-requires');
  }
  for (const [file, target] of Object.entries(base.dependencies)) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
    fs.symlinkSync(target, path.join(candidate, file));
  }
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, base: base.candidate,
    inputs: [...inputs.values()], dependencies: base.dependencies, freeGiB,
    nativeProducerRoot: process.argv.includes('--native-producers') ? nativeProducerRoot : null,
    originalLazy: process.argv.includes('--original-lazy'),
    scope: 'Finite W6 receiver, optional exact W5 final-B nine production files; W1/W4 producer delivery pending, no full G integration' }, null, 2));
  console.log(JSON.stringify({ candidate, inputs: inputs.size, freeGiB }));
  process.exit(0);
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.copy).equals(readArchivedInput(entry.original))).map(entry => entry.file);
assert.deepEqual(drift(), []);
const output = path.join(root, 'verification');
assert.ok(!fs.existsSync(output)); fs.mkdirSync(output);
const data = `/private/tmp/pd-w6-${name}`;
assert.ok(!fs.existsSync(data)); fs.mkdirSync(data);
const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1',
  PILOTDECK_TELEMETRY_DISABLED: '1', HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
  W6_ARTIFACT_ROOT: path.join(data, 'root'), W5_ARTIFACT_ROOT: path.join(data, 'native') };
for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W6_ARTIFACT_ROOT', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key], { recursive: true });
const types = `import ts from 'typescript'; const cfg=ts.readConfigFile('tsconfig.json',ts.sys.readFile); const parsed=ts.parseJsonConfigFileContent(cfg.config,ts.sys,process.cwd()); const p=ts.createProgram(${JSON.stringify(overlays.filter(file => file.endsWith('.ts')))}, {...parsed.options,noEmit:true,incremental:false}); const d=ts.getPreEmitDiagnostics(p); console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=> '\\n'})); console.log(JSON.stringify({diagnostics:d.length})); process.exitCode=d.length?1:0;`;
const jobs = [
  { id: 'native-owner-drain', files: [overlays[9]], expected: 2 },
  { id: 'root-ownership-successor', files: [overlays[10]], expected: 2 },
  { id: 'receiver', files: [overlays[6]], expected: 6 },
  { id: 'native-lazy-ownership', files: [overlays[7]], expected: 1 },
  { id: 'root-association', files: ['tests/nonfrontend-conformance/W6-root-session-association-20261026.spec.ts'], expected: 2 },
  { id: 'automation-lifecycle', files: ['tests/cli/project-automation-bundle.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-automation-reentry.spec.ts'], expected: 27 },
  { id: 'types', types: true },
];
if (manifest.nativeProducerRoot) {
  jobs.unshift({ id: 'native-storage-producers', files: [nativeProducerFiles[6]], expected: 2,
    env: { W5_NATIVE_STORAGE_ONLY: '1' } });
  jobs.unshift({ id: 'producer-interfaces', files: [interfaces[3]], expected: 5 });
  jobs.unshift({ id: 'native-fallback', files: ['tests/nonfrontend-conformance/W5-native-fallback-owner-20261026.spec.ts'], expected: 1 });
}
if (manifest.originalLazy) jobs.unshift({ id: 'original-lazy-requires',
  files: ['tests/nonfrontend-conformance/W5-root-native-generation-20261026.spec.ts'], expected: 1, env: { W5_REQUIRE_LAZY_GRAPH: '1' } });
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
const selectedJobs = only ? jobs.filter(job => only.split(',').includes(job.id)) : jobs;
assert.ok(selectedJobs.length);
const results = [];
for (const job of selectedJobs) {
  gate();
  const args = job.types ? ['--input-type=module', '-e', types] : ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000', ...job.files];
  const start = performance.now();
  const result = spawnSync(node, args, { cwd: candidate, env: { ...env, ...job.env }, timeout: 140000, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 });
  fs.writeFileSync(path.join(output, `${job.id}.stdout.log`), result.stdout ?? '');
  fs.writeFileSync(path.join(output, `${job.id}.stderr.log`), result.stderr ?? '');
  const pass = Number(result.stdout?.match(/^# pass (\d+)$/m)?.[1] ?? 0);
  const row = { id: job.id, exit: result.status, signal: result.signal, error: result.error?.message,
    elapsedMs: performance.now() - start, pass, expected: job.expected,
    ok: result.status === 0 && !result.signal && !result.error && (job.types || pass === job.expected) };
  results.push(row); console.log(JSON.stringify(row));
  fs.writeFileSync(path.join(output, 'progress.json'), JSON.stringify(results, null, 2));
  if (!row.ok) break;
}
const inputDrift = drift();
const receipt = { candidate, results, inputDrift, data, scope: manifest.scope, selectedJobs: selectedJobs.map(job => job.id),
  passed: results.length === selectedJobs.length && results.every(result => result.ok) && !inputDrift.length,
  goalMutated: false, globalCountsMutated: false, wholeClausePass: false, parentAcceptance: 0 };
fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
process.exitCode = receipt.passed ? 0 : 1;
