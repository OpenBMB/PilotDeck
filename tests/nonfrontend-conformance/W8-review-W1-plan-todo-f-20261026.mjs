import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const frozenRoot = `${artifacts}/W6/remediation/final-integration-successor-f-20261026`;
const frozen = JSON.parse(fs.readFileSync(`${frozenRoot}/inputs.json`));
const candidate = frozen.candidate;
const root = `${artifacts}/W8/remediation/review-W1-plan-todo-f-1317-r3`;
const dataRoot = '/private/tmp/pd-w8-f-review-1317-r3';
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const originalTest = fileURLToPath(new URL('./W8-review-W1-plan-todo-f-20261026.spec.mjs', import.meta.url));
const capture = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 ** 2 }); return { exit: r.status, stdout: r.stdout, stderr: r.stderr }; };
const power = () => ({ battery: capture('/usr/bin/pmset', ['-g', 'batt']), assertions: capture('/usr/bin/pmset', ['-g', 'assertions']), lid: capture('/usr/sbin/ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4']) });
const availableGiB = () => { const s = fs.statfsSync(path.dirname(root)); const n = Number(s.bavail) * Number(s.bsize) / 1024 ** 3; assert.ok(n >= 10); return n; };
availableGiB(); assert.equal(fs.existsSync(root), false); assert.equal(fs.existsSync(dataRoot), false);
fs.mkdirSync(root, { recursive: true }); fs.mkdirSync(dataRoot);
const savedTest = path.join(root, path.basename(originalTest));
fs.copyFileSync(originalTest, savedTest); fs.copyFileSync(fileURLToPath(import.meta.url), path.join(root, 'runner.mjs'));
const snapshots = frozen.inputs.map(row => ({ ...row, before: fs.readFileSync(row.copy) }));
assert.equal(snapshots.length, 1687);
const originDrift = snapshots.filter(row => !row.before.equals(fs.readFileSync(row.original))).map(row => row.file);
const require = createRequire(path.join(candidate, 'package.json'));
const loader = require.resolve('tsx');
const web = JSON.parse(fs.readFileSync(`${artifacts}/W8/remediation/union-inputs-1217-a/handoff.json`));
const w8Mismatch = web.inputs.filter(row => !fs.readFileSync(row.copy).equals(fs.readFileSync(path.join(candidate, row.file)))).map(row => row.file);
assert.equal(web.inputs.length, 38); assert.deepEqual(w8Mismatch, []);
const manifest = { candidate, frozenManifest: `${frozenRoot}/inputs.json`, productionInputs: frozen.inputs,
  testDerivatives: [{ original: originalTest, copy: savedTest, byteEqual: fs.readFileSync(originalTest).equals(fs.readFileSync(savedTest)), role: 'W8 independent assertions only' }],
  dependencies: frozen.dependencies, loader, dataRoot, w8Inputs: 38, w8Mismatch, originDrift,
  productionEdits: false, productionCandidateCreated: false, goalMutated: false, parentAcceptance: 0 };
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify(manifest, null, 2));
const sample = (event, fields = {}) => { const row = { event, wall: new Date().toISOString(), wallMs: Date.now(), monotonicMs: performance.now(), pid: process.pid, ...fields }; fs.appendFileSync(path.join(root, 'monotonic.jsonl'), JSON.stringify(row) + '\n'); return row; };
fs.writeFileSync(path.join(root, 'power-before.json'), JSON.stringify(power(), null, 2));
const start = sample('runner-start');
const jobs = [
  { id: 'original-w5-cold', file: path.join(candidate, 'tests/nonfrontend-conformance/W5-plan-todo-native-cold-wire-20261026.spec.ts'), testMs: 30000, parentMs: 45000, expected: 1 },
  { id: 'independent-source-controls', file: savedTest, testMs: 15000, parentMs: 30000, expected: 6 },
  { id: 'original-full-dashboard-entry', file: path.join(candidate, 'tests/nonfrontend-conformance/W8-union-web-dashboard-entry.spec.mjs'), testMs: 15000, parentMs: 30000, expected: 1 },
].filter(job => !process.argv.includes('--controls-only') || job.id !== 'original-w5-cold');
const results = [];
for (const job of jobs) {
  const data = path.join(dataRoot, job.id), output = path.join(root, job.id); fs.mkdirSync(data); fs.mkdirSync(output);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
    W5_ARTIFACT_ROOT: data, W8_UNION_ENTRY_ARTIFACT: data, W8_REVIEW_F: candidate, PILOTDECK_TELEMETRY_DISABLED: '1' };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR']) fs.mkdirSync(env[key]);
  const argv = ['--import', loader, '--test', '--test-concurrency=1', `--test-timeout=${job.testMs}`, job.file];
  const before = sample('job-start', { id: job.id, availableGiB: availableGiB() });
  const child = spawn(node, argv, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  sample('child-start', { id: job.id, childPid: child.pid });
  let stdout = '', stderr = '', timedOut = false, force;
  child.stdout.on('data', b => { stdout += b; }); child.stderr.on('data', b => { stderr += b; });
  const heartbeat = setInterval(() => sample('job-running', { id: job.id, childPid: child.pid }), 1000);
  const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGTERM'); } catch {} force = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000); }, job.parentMs);
  const status = await new Promise(resolve => { child.once('error', e => resolve({ exit: null, signal: null, error: e.message })); child.once('close', (exit, signal) => resolve({ exit, signal, error: null })); });
  clearInterval(heartbeat); clearTimeout(timer); clearTimeout(force);
  const after = sample('job-end', { id: job.id, ...status });
  const pass = Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
  const result = { ...job, ...status, argv, env, cwd: candidate, childPid: child.pid, timedOut, pass, fail,
    wallMs: after.wallMs - before.wallMs, monotonicMs: after.monotonicMs - before.monotonicMs,
    ok: status.exit === 0 && !status.signal && !status.error && !timedOut && pass === job.expected && fail === 0 };
  fs.writeFileSync(path.join(output, 'stdout.log'), stdout); fs.writeFileSync(path.join(output, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  results.push(result); console.log(JSON.stringify({ id: job.id, pass, fail, exit: status.exit, ok: result.ok }));
  if (!result.ok) break;
  if (job.id === 'original-w5-cold') {
    const observations = JSON.parse(fs.readFileSync(path.join(data, 'observations.json')));
    assert.deepEqual(observations.page, observations.explicit);
    assert.ok(observations.page.records.every(row => row.data.entityChange.entity.id === 'original-plan-todo-session'));
    assert.ok(observations.page.records.every(row => !Object.hasOwn(row.correlation, 'operationId') && !Object.hasOwn(row.data.entityChange, 'receiptId')));
    fs.copyFileSync(path.join(data, 'observations.json'), path.join(output, 'observations.json'));
  }
}
const inputDrift = snapshots.filter(row => !row.before.equals(fs.readFileSync(row.copy))).map(row => row.file);
const end = sample('runner-end');
fs.writeFileSync(path.join(root, 'power-after.json'), JSON.stringify(power(), null, 2));
const powerLog = capture('/usr/bin/pmset', ['-g', 'log']);
const stamp = v => new Date(v).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
const powerLines = powerLog.stdout.split('\n').filter(line => line.slice(0, 19) >= stamp(start.wall) && line.slice(0, 19) <= stamp(end.wall));
fs.writeFileSync(path.join(root, 'power-window.json'), JSON.stringify({ start: start.wall, end: end.wall, lines: powerLines }, null, 2));
const processSnapshot = capture('/bin/ps', ['-axo', 'pid=,ppid=,command=']);
const taskProcesses = processSnapshot.stdout.split('\n').filter(line => line.includes(dataRoot) && Number(line.trim().split(/\s+/)[0]) !== process.pid);
fs.writeFileSync(path.join(root, 'processes-after.json'), JSON.stringify({ exit: processSnapshot.exit, taskProcesses }, null, 2));
const receipt = { candidate, manifest: path.join(root, 'inputs.json'), results, inputDrift, taskProcesses,
  start, end, sleepWake: powerLines.filter(line => /Entering Sleep|Wake from|DarkWake from/.test(line)),
  selectedJobsPass: results.length === jobs.length && results.every(row => row.ok) && !inputDrift.length && !taskProcesses.length,
  productionCandidateCreated: false, productionEdits: false, wholeFacetPass: false, parentAcceptance: 0, goalMutated: false };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ root, selectedJobsPass: receipt.selectedJobsPass, inputDrift, taskProcesses }));
process.exitCode = receipt.selectedJobsPass ? 0 : 1;
