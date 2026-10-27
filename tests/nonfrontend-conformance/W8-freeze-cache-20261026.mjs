import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const source = fileURLToPath(new URL('../..', import.meta.url));
const phase = process.argv[2]; assert.match(phase, /^[a-z0-9-]+$/);
const baseRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/uni-successor-d';
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/cache-${phase}`;
assert.equal(fs.existsSync(root), false);
const base = JSON.parse(fs.readFileSync(path.join(baseRoot, 'inputs.json'))), candidate = path.join(root, 'PilotDeck');
const inputs = base.inputs.map(entry => {
  const copy = path.join(candidate, entry.file); fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.copyFileSync(entry.copy, copy); return { file: entry.file, original: entry.copy, copy, owner: entry.owner };
});
const overlays = ['ui/server/pilotdeck-bridge.js', 'tests/nonfrontend-conformance/W8-uni07-transcript-cache.spec.mjs'];
for (const file of overlays) {
  const original = path.join(source, file), copy = path.join(candidate, file);
  fs.mkdirSync(path.dirname(copy), { recursive: true }); fs.copyFileSync(original, copy);
  const existing = inputs.find(entry => entry.file === file);
  if (existing) existing.original = original;
  else inputs.push({ file, original, copy, owner: 'W8 bounded cache test' });
}
for (const [file, target] of Object.entries(base.dependencies)) fs.symlinkSync(target, path.join(candidate, file));
for (const name of ['home', 'pilot', 'tmp']) fs.mkdirSync(path.join(root, name));
const env = { ...base.env, HOME: path.join(root, 'home'), PILOT_HOME: path.join(root, 'pilot'), TMPDIR: path.join(root, 'tmp'), W8_CACHE_ARTIFACT: root };
delete env.NODE_OPTIONS;
const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', 'tests/nonfrontend-conformance/W8-uni07-transcript-cache.spec.mjs'];
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ baseRoot, candidate, inputs, overlays, dependencies: base.dependencies,
  executable: base.executable, argv, env, scope: 'Only original transcript cache AST closure with actual files;not final union or installed profile' }, null, 2));
const child = spawn(base.executable, argv, { cwd: candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.pipe(fs.createWriteStream(path.join(root, 'stdout.log'))); child.stderr.pipe(fs.createWriteStream(path.join(root, 'stderr.log')));
let timedOut = false; const startedAt = new Date().toISOString();
const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, 30000);
const result = await new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal }))); clearTimeout(timer);
const drift = inputs.filter(entry => !fs.readFileSync(entry.original).equals(fs.readFileSync(entry.copy))).map(entry => entry.file);
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify({ startedAt, endedAt: new Date().toISOString(), result,
  timedOut, drift, naturalCompletion: !timedOut && result.signal === null, wholeFacetPass: false, parentAcceptance: 0 }, null, 2));
console.log(JSON.stringify({ root, result, timedOut, drift })); process.exitCode = result.code === 0 && !timedOut && !drift.length ? 0 : 1;
