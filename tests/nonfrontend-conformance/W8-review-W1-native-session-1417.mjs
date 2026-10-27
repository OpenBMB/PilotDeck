import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const owner = `${artifacts}/W1/remediation/native-session-producer-1347-20261026`;
const candidate = `${owner}/successor/candidate`, red = `${owner}/red/candidate`;
const manifest = JSON.parse(fs.readFileSync(`${owner}/successor/inputs.json`));
const root = `${artifacts}/W8/remediation/review-W1-native-session-1417-r3`;
const dataRoot = '/private/tmp/pd-w8-session-review-1417-r3';
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const require = createRequire(path.join(candidate, 'package.json')), ts = require('typescript'), loader = require.resolve('tsx');
const capture = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 ** 2 }); return { exit: r.status, stdout: r.stdout, stderr: r.stderr }; };
const power = () => ({ battery: capture('/usr/bin/pmset', ['-g', 'batt']), assertions: capture('/usr/bin/pmset', ['-g', 'assertions']), lid: capture('/usr/sbin/ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4']) });
const disk = () => { const s = fs.statfsSync(owner), n = Number(s.bavail) * Number(s.bsize) / 1024 ** 3; assert.ok(n >= 10, `10 GiB gate: ${n}`); return n; };
disk(); assert.equal(fs.existsSync(root), false); assert.equal(fs.existsSync(dataRoot), false);
fs.mkdirSync(root, { recursive: true }); fs.mkdirSync(dataRoot);
const before = manifest.inputs.map(row => ({ file: row.file, bytes: fs.readFileSync(path.join(candidate, row.file)), mtime: fs.statSync(path.join(candidate, row.file), { bigint: true }).mtimeNs.toString() }));
assert.equal(before.length, 842);
const changed = before.filter(row => !row.bytes.equals(fs.readFileSync(path.join(red, row.file)))).map(row => row.file);
assert.deepEqual([...changed].sort(), [...manifest.production].sort());
const originalFile = 'tests/nonfrontend-conformance/W5-native-producer-gaps-20261026.spec.ts';
const original = fs.readFileSync(`${artifacts}/W5/native-producer-gaps-20261026/PilotDeck/${originalFile}`, 'utf8');
const derivatives = [];
for (const [name, selected] of [['red', red], ['successor', candidate]]) {
  const ast = ts.createSourceFile(originalFile, original, ts.ScriptTarget.Latest, true);
  const edits = ast.statements.filter(ts.isImportDeclaration).filter(row => row.moduleSpecifier.text.startsWith('.')).map(row => {
    const resolved = path.resolve(selected, path.dirname(originalFile), row.moduleSpecifier.text);
    const target = fs.existsSync(resolved) ? resolved : resolved.replace(/\.js$/, '.ts'); assert.ok(fs.existsSync(target));
    return { start: row.moduleSpecifier.getStart(ast), end: row.moduleSpecifier.getEnd(), text: JSON.stringify(target) };
  });
  let text = original;
  for (const edit of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  const file = path.join(root, `original-W5-${name}.spec.mts`); fs.writeFileSync(file, text);
  derivatives.push({ file, selected, changes: 'Import module specifiers only, parsed by TypeScript AST; entire original test body unchanged' });
}
const controls = fileURLToPath(new URL('./W8-review-W1-native-session-1417.spec.mjs', import.meta.url));
const saved = path.join(root, path.basename(controls)); fs.copyFileSync(controls, saved);
fs.copyFileSync(fileURLToPath(import.meta.url), path.join(root, 'runner.mjs'));
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, red, originalManifest: `${owner}/successor/inputs.json`, inputs: manifest.inputs,
  changed, derivatives, independentControls: { original: controls, saved }, loader, dependencies: manifest.externalMutableDependencies,
  productionCandidateCreated: false, productionEdits: false, parentAcceptance: 0 }, null, 2));
const sample = (event, fields = {}) => { const row = { event, wall: new Date().toISOString(), wallMs: Date.now(), monotonicMs: performance.now(), pid: process.pid, ...fields }; fs.appendFileSync(path.join(root, 'monotonic.jsonl'), JSON.stringify(row) + '\n'); return row; };
fs.writeFileSync(path.join(root, 'power-before.json'), JSON.stringify(power(), null, 2));
const start = sample('runner-start'), results = [];
const jobs = process.argv.includes('--wrapper-only') ? [{ id: 'observed-producer-retention', file: saved, expectedExit: 0, expectedPass: 1, expectedFail: 0, pattern: '^W8 observed fork retains' }] : [{ id: 'original-W5-red', file: derivatives[0].file, expectedExit: 1, expectedPass: 0, expectedFail: 1, pattern: '^W5 native PlanTodo' },
  { id: 'original-W5-successor', file: derivatives[1].file, expectedExit: 0, expectedPass: 1, expectedFail: 0, pattern: '^W5 native PlanTodo' },
  { id: 'independent-controls', file: saved, expectedExit: 0, expectedPass: 6, expectedFail: 0 }];
for (const job of jobs) {
  const data = path.join(dataRoot, job.id), output = path.join(root, job.id); fs.mkdirSync(data); fs.mkdirSync(output);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
    W5_ARTIFACT_ROOT: path.join(data, 'scenes'), W8_SESSION_CANDIDATE: candidate, PILOTDECK_TELEMETRY_DISABLED: '1' };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  const argv = ['--import', loader, '--test', '--test-concurrency=1', '--test-timeout=30000', ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), job.file];
  const begin = sample('job-start', { id: job.id, freeGiB: disk() });
  const child = spawn(node, argv, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  sample('child-start', { id: job.id, childPid: child.pid });
  let stdout = '', stderr = '', timedOut = false, force;
  child.stdout.on('data', data => { stdout += data; }); child.stderr.on('data', data => { stderr += data; });
  const heartbeat = setInterval(() => sample('job-running', { id: job.id, childPid: child.pid }), 1000);
  const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGTERM'); } catch {} force = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000); }, 60000);
  const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, signal: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal, error: null })); });
  clearInterval(heartbeat); clearTimeout(timer); clearTimeout(force);
  const end = sample('job-end', { id: job.id, ...status });
  const pass = Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
  const result = { ...job, ...status, argv, env, cwd: candidate, childPid: child.pid, timedOut, pass, fail, testMs: 30000, parentMs: 60000,
    wallMs: end.wallMs - begin.wallMs, monotonicMs: end.monotonicMs - begin.monotonicMs,
    expectedOutcomeObserved: status.exit === job.expectedExit && !status.signal && !status.error && !timedOut && pass === job.expectedPass && fail === job.expectedFail
      && (job.id !== 'original-W5-red' || stdout.includes('Session writer/projection producer identities must link native PlanTodo to original durable storage owner')) };
  fs.writeFileSync(path.join(output, 'stdout.log'), stdout); fs.writeFileSync(path.join(output, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  results.push(result); console.log(JSON.stringify({ id: job.id, pass, fail, exit: status.exit, expectedOutcomeObserved: result.expectedOutcomeObserved }));
  if (!result.expectedOutcomeObserved) break;
}
const inputDrift = before.filter(row => !row.bytes.equals(fs.readFileSync(path.join(candidate, row.file))) || row.mtime !== fs.statSync(path.join(candidate, row.file), { bigint: true }).mtimeNs.toString()).map(row => row.file);
const end = sample('runner-end'); fs.writeFileSync(path.join(root, 'power-after.json'), JSON.stringify(power(), null, 2));
const stamp = v => new Date(v).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
const lines = capture('/usr/bin/pmset', ['-g', 'log']).stdout.split('\n').filter(row => row.slice(0, 19) >= stamp(start.wall) && row.slice(0, 19) <= stamp(end.wall));
fs.writeFileSync(path.join(root, 'power-window.json'), JSON.stringify({ start: start.wall, end: end.wall, lines }, null, 2));
const taskProcesses = capture('/bin/ps', ['-axo', 'pid=,ppid=,command=']).stdout.split('\n').filter(row => row.includes(dataRoot) && Number(row.trim().split(/\s+/)[0]) !== process.pid);
const receipt = { candidate, red, results, inputDrift, taskProcesses, start, end, sleepWake: lines.filter(row => /Entering Sleep|Wake from|DarkWake from/.test(row)),
  freeGiB: disk(), expectedOutcomesObserved: results.length === jobs.length && results.every(row => row.expectedOutcomeObserved) && !inputDrift.length && !taskProcesses.length,
  originalRedRemainsFailed: true, productionEdits: false, wholeClausePass: false, parentAcceptance: 0, goalMutated: false };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ root, expectedOutcomesObserved: receipt.expectedOutcomesObserved, inputDrift, taskProcesses }));
process.exitCode = receipt.expectedOutcomesObserved ? 0 : 1;
