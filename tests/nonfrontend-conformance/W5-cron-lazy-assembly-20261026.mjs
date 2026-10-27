import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/final-integration-successor-f-20261026';
const successor = process.argv.includes('--successor-b');
const successorC = process.argv.includes('--successor-c');
const rootReview = process.argv.includes('--root-review');
const producerGaps = process.argv.includes('--producer-gaps');
const storageRepair = process.argv.includes('--storage-repair');
const storageBindings = process.argv.includes('--storage-bindings');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (storageRepair ? 'native-storage-producer-repair-20261026' : producerGaps ? 'native-producer-gaps-20261026' : rootReview ? 'root-integration-independent-20261026' : 'cron-lazy-assembly-20261026') + (successorC ? '-c' : successor ? '-b' : '');
const candidate = path.join(root, 'PilotDeck');
const testFile = 'tests/nonfrontend-conformance/' + (producerGaps || storageRepair ? 'W5-native-producer-gaps-20261026.spec.ts' : rootReview ? 'W5-root-native-generation-20261026.spec.ts' : 'W5-cron-lazy-assembly-20261026.spec.ts');
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
assert.equal(process.cwd(), workspace);
assert.equal(JSON.parse(fs.readFileSync(path.join(base, 'integration-receipt.json'))).selectedJobsPass, true);
assert.equal(fs.existsSync(root), false);
const disk = fs.statfsSync(path.dirname(root));
const availableGiB = Number(disk.bavail) * Number(disk.bsize) / 1024 ** 3;
assert.ok(availableGiB >= 10);
fs.mkdirSync(candidate, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(base, 'inputs.json')));
const capture = file => { const info = fs.statSync(file, { bigint: true }); return { bytes: fs.readFileSync(file).toString('base64'), mtimeNs: String(info.mtimeNs) }; };
const inputs = manifest.inputs.map(entry => ({ file: entry.file, original: entry.copy }));
if (storageRepair) {
  const edits = ['src/always-on/runtime/NativeAutomationStorageAssembly.ts', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts',
    'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/cron/runtime/CronProjectStorageProvider.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'];
  for (const file of edits) {
    const entry = inputs.find(entry => entry.file === file);
    if (entry) entry.original = path.join(workspace, file); else inputs.push({ file, original: path.join(workspace, file) });
  }
}
inputs.push({ file: testFile, original: path.join(workspace, testFile) });
if (storageBindings) for (const file of ['tests/nonfrontend-conformance/W5-root-native-generation-20261026.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-lazy-assembly-20261026.spec.ts']) inputs.push({ file, original: path.join(workspace, file) });
for (const entry of inputs) {
  entry.copy = path.join(candidate, entry.file);
  fs.mkdirSync(path.dirname(entry.copy), { recursive: true });
  execFileSync('/bin/cp', ['-c', entry.original, entry.copy]);
  assert.ok(fs.readFileSync(entry.copy).equals(fs.readFileSync(entry.original)));
  entry.before = capture(entry.copy);
  entry.originalBefore = capture(entry.original);
}
for (const [file, target] of Object.entries(manifest.dependencies)) {
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.symlinkSync(target, path.join(candidate, file));
}
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, base, inputs, dependencies: manifest.dependencies, availableGiB }, null, 2));
const data = '/private/tmp/' + (storageRepair ? 'pd-w5-storage-repair-20261026' : producerGaps ? 'pd-w5-producer-gaps-20261026' : rootReview ? 'pd-w5-root-review-20261026' : 'pd-w5-cron-lazy-20261026') + (successorC ? '-c' : successor ? '-b' : '');
assert.equal(fs.existsSync(data), false);
const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
  HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
  W5_ARTIFACT_ROOT: path.join(data, 'scenes'), PILOTDECK_TELEMETRY_DISABLED: '1' };
for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key], { recursive: true });
env.W6_ARTIFACT_ROOT = env.W5_ARTIFACT_ROOT;
if (rootReview && successor) env.W5_REQUIRE_LAZY_GRAPH = '1';
if (storageRepair) env.W5_NATIVE_STORAGE_ONLY = '1';
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  ...(storageBindings ? ['tests/nonfrontend-conformance/W5-root-native-generation-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-cron-lazy-assembly-20261026.spec.ts'] : [
    ...(rootReview ? ['tests/nonfrontend-conformance/W6-root-session-association-20261026.spec.ts'] : []), testFile])];
const started = Date.now(), monotonic = performance.now();
const child = spawn(node, args, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
let stdout = '', stderr = '', timedOut = false;
child.stdout.on('data', value => { stdout += value; });
child.stderr.on('data', value => { stderr += value; });
const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 45000);
const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal })); });
clearTimeout(timer);
fs.writeFileSync(path.join(root, 'stdout.log'), stdout);
fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
const drift = inputs.filter(entry => JSON.stringify(capture(entry.copy)) !== JSON.stringify(entry.before)
  || JSON.stringify(capture(entry.original)) !== JSON.stringify(entry.originalBefore)).map(entry => entry.file);
const pass = Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
const receipt = { candidate, base, inputs: inputs.length, args, env, childPid: child.pid, ...status, pass, fail, timedOut,
  wallMs: Date.now() - started, monotonicMs: performance.now() - monotonic, drift,
  ok: status.exit === 0 && !status.signal && !status.error && !timedOut && pass === (storageRepair ? 2 : rootReview || producerGaps ? 3 : 1) && fail === 0 && drift.length === 0,
  productionEdits: [], wholeClausePass: false, parentAcceptance: 0 };
if (fs.existsSync(path.join(env.W5_ARTIFACT_ROOT, 'observations.json'))) fs.copyFileSync(path.join(env.W5_ARTIFACT_ROOT, 'observations.json'), path.join(root, 'observations.json'));
if (producerGaps || storageRepair) for (const file of fs.readdirSync(env.W5_ARTIFACT_ROOT).filter(file => file.endsWith('-producer-gap.json'))) {
  fs.copyFileSync(path.join(env.W5_ARTIFACT_ROOT, file), path.join(root, file));
}
fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt));
process.exitCode = receipt.ok ? 0 : 1;
