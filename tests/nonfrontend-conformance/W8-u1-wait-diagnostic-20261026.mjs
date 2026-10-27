import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2];
assert.match(phase, /^[a-z0-9-]+$/);
const mode = process.argv[3] || 'cancelled';
assert.ok(['cancelled', 'cancelled-rebuild-failure', 'web-delta'].includes(mode));
const baseRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/unified-owner-20261026-u1';
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/u1-wait-${phase}`;
assert.equal(fs.existsSync(root), false);
assert.ok(Number(fs.statfsSync(source).bavail) * Number(fs.statfsSync(source).bsize) >= 10 * 1024 ** 3);
const base = JSON.parse(fs.readFileSync(path.join(baseRoot, 'inputs.json')));
const candidate = path.join(root, 'PilotDeck');
const inputs = base.inputs.map(entry => {
  const copy = path.join(candidate, entry.file);
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.copyFileSync(entry.copy, copy);
  return { file: entry.file, original: entry.copy, copy, owner: entry.owner };
});
const overlays = ['tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs',
  'tests/nonfrontend-conformance/W8-native-delete-gateway-worker.mjs',
  'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs'];
for (const file of overlays) {
  fs.copyFileSync(path.join(source, file), path.join(candidate, file));
  inputs.find(entry => entry.file === file).original = path.join(source, file);
}
for (const [file, target] of Object.entries(base.dependencies)) fs.symlinkSync(target, path.join(candidate, file));
const scene = path.join(root, 'scene');
for (const name of ['scene', 'scene/home', 'scene/pilot-home', 'tmp']) fs.mkdirSync(path.join(root, name), { recursive: true });
const env = { ...base.env, HOME: path.join(scene, 'home'), PILOT_HOME: path.join(scene, 'pilot-home'),
  TMPDIR: path.join(root, 'tmp'), W8_NATIVE_SCENE: scene };
if (mode === 'web-delta') Object.assign(env, { W8_SPLIT_UNIFIED: '1', W8_NATIVE_ARTIFACT: scene });
const argv = mode === 'web-delta'
  ? ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=120000', 'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs']
  : ['--import', 'tsx', 'tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs', mode];
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ baseRoot, candidate, inputs, overlays, executable: base.executable,
  argv, env, mode, productionDelta: [], purpose: 'Exact u1 production cohort;test-side wait checkpoints only;not unified acceptance' }, null, 2));
const startedAt = new Date().toISOString();
const child = spawn(base.executable, argv, { cwd: candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.pipe(fs.createWriteStream(path.join(root, 'stdout.log')));
child.stderr.pipe(fs.createWriteStream(path.join(root, 'stderr.log')));
let parentTimedOut = false;
const watchdog = setTimeout(() => { parentTimedOut = true; child.kill('SIGTERM'); }, 140000);
const result = await new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
clearTimeout(watchdog);
const drift = inputs.filter(entry => !fs.readFileSync(entry.original).equals(fs.readFileSync(entry.copy))).map(entry => entry.file);
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify({ startedAt, endedAt: new Date().toISOString(), result, drift, parentTimedOut, parentBoundMs: 140000,
  naturalCompletion: result.signal === null, wholeFacetPass: false }, null, 2));
console.log(JSON.stringify({ root, result, drift }));
process.exitCode = !parentTimedOut && result.code === 0 && result.signal === null && drift.length === 0 ? 0 : 1;
