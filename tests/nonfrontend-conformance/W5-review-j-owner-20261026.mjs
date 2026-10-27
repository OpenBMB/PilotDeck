import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022', store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const j = '5c6be827ba08c9409089e5a4d53d60957413c4a3', b = 'efbbc16a89e8538d08b10c474fba1ed7f3cc3757';
const attempt = process.argv.find(arg => arg.startsWith('--attempt='))?.slice(10) ?? 'a'; assert.match(attempt, /^[a-z]$/);
const id = `w5-j-owner-independent-20261026-${attempt}`, out = `${art}/W5/remediation/j-owner-independent-20261026-${attempt}`, candidate = `${out}/PilotDeck`;
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const command = (exe, args) => execFileSync(exe, args, { cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 });
const archive = (op, name, root) => JSON.parse(command('python3', [`${store}/candidate_store.py`, op, '--id', name, '--root', root]));
const gate = () => { const s = fs.statfsSync(path.dirname(out)); const bytes = Number(s.bavail) * Number(s.bsize); assert.ok(bytes >= 10 * 1024 ** 3); return bytes; };
assert.equal(fs.existsSync(out), false); gate(); fs.mkdirSync(out);
const save = (file, value) => fs.writeFileSync(`${out}/${file}`, JSON.stringify(value, null, 2));
const stamp = () => ({ wall: new Date().toISOString(), monotonicMs: performance.now() });
const lock = `${path.dirname(out)}/w5-owner-lazy-review.lock`, fd = fs.openSync(lock, 'wx'); fs.writeFileSync(fd, String(process.pid));
let capture, before, after, failure; const results = [];
async function run(name, args, pass, fail = 0) {
  const directory = `${out}/${name}`; fs.mkdirSync(directory);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1',
    HOME: `${directory}/home`, PILOT_HOME: `${directory}/pilot-home`, TMPDIR: `${directory}/tmp`, W5_ARTIFACT_ROOT: `${directory}/scenes`, W6_ARTIFACT_ROOT: `${directory}/scenes` };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  const start = stamp(), available = gate(), child = spawn(node, args, { cwd: candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', timedOut = false; child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, 60000);
  const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal })); }); clearTimeout(timer);
  const counts = Object.fromEntries(['pass', 'fail', 'cancelled', 'skipped'].map(key => [key, Number(stdout.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
  const result = { name, args, env, cwd: candidate, available, before: start, after: stamp(), ...status, timedOut, counts,
    expectedOutcome: status.exit === (fail ? 1 : 0) && !status.signal && !status.error && !timedOut && !counts.cancelled && !counts.skipped && (pass === null || counts.pass === pass && counts.fail === fail) };
  fs.writeFileSync(`${directory}/stdout.log`, stdout); fs.writeFileSync(`${directory}/stderr.log`, stderr); save(`${name}/result.json`, result); results.push(result); save('progress.json', results);
  console.log(JSON.stringify({ name, ...status, counts, expectedOutcome: result.expectedOutcome }));
}
try {
  assert.equal(command('git', ['rev-parse', 'refs/candidate-archive/w6-project-resource-ownership-20261026-j']).trim(), j);
  const production = command('git', ['diff', '--name-only', b, j, '--', 'src']).trim().split('\n');
  assert.deepEqual(production, ['src/cli/ProjectRuntimeRegistry.ts', 'src/cli/ProjectRuntimeResourcesBundle.ts', 'src/cli/createLocalGateway.ts']);
  save('production-diff.json', { b, j, production, diff: command('git', ['diff', b, j, '--', ...production]) });
  const original = 'tests/nonfrontend-conformance/W5-b-project-resource-inventory-20261026.spec.ts';
  assert.equal(command('git', ['show', `${j}:${original}`]), command('git', ['show', `ba533264f2957967d135ae7d489135a2e47c9080:${original}`]));
  save('restore.json', archive('restore', 'w6-project-resource-ownership-20261026-j', candidate));
  for (const file of ['W5-j-owner-independent-20261026.spec.ts', 'W5-j-session-mcp-original-red-20261026.spec.ts', 'W5-review-j-owner-20261026.mjs']) fs.copyFileSync(`${repo}/tests/nonfrontend-conformance/${file}`, `${candidate}/tests/nonfrontend-conformance/${file}`);
  gate(); capture = archive('capture', id, candidate); save('capture.json', capture); before = archive('verify', id, candidate);
  const changes = command('git', ['diff', '--name-status', j, capture.commit]).trim().split('\n'); assert.equal(changes.length, 3); assert.ok(changes.every(line => line.startsWith('A\ttests/nonfrontend-conformance/W5-'))); save('source-comparison.json', { j, changes, productionEqualsJ: true, originalProjectRedUnchanged: true });
  const deps = JSON.parse(fs.readFileSync(`${art}/W6/remediation/project-resource-ownership-20261026-j/inputs.json`)).dependencies;
  for (const [file, target] of Object.entries(deps)) { assert.ok(fs.statSync(target).isDirectory()); fs.mkdirSync(path.dirname(`${candidate}/${file}`), { recursive: true }); fs.symlinkSync(target, `${candidate}/${file}`); } save('dependencies.json', { node, paths: deps });
  const test = (file, pattern) => ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...(pattern ? [`--test-name-pattern=${pattern}`] : []), `tests/nonfrontend-conformance/${file}`];
  if (attempt !== 'b') {
  await run('original-project-red', test(path.basename(original)), 1);
  await run('world-tool-enumeration', test('W5-b-deeper-resource-inventory-20261026.spec.ts'), 1);
  for (const [name, pattern] of [['original-held', '^actual project objects'], ['original-failed', '^original failed project cleanup'], ['original-partial', '^failed project staging']]) await run(name, test('W6-project-resource-ownership-20261026.spec.ts', pattern), 1);
  await run('independent-graph', test('W5-j-owner-independent-20261026.spec.ts', '^W5 J actual project'), 1);
  }
  for (const [name, pattern] of [['sdk-held', '^W5 J actual SDK plugin held-success'], ['sdk-failed', '^W5 J actual SDK plugin failed'], ['partial-failed', '^W5 J failed partial rollback']]) await run(name, test('W5-j-owner-independent-20261026.spec.ts', pattern), 1);
  if (attempt !== 'b') {
  await run('actual-session-mcp-red', test('W5-j-session-mcp-original-red-20261026.spec.ts'), 1, 1);
  }
  const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(['tests/nonfrontend-conformance/W5-j-owner-independent-20261026.spec.ts','tests/nonfrontend-conformance/W5-j-session-mcp-original-red-20261026.spec.ts'],{...o.options,noEmit:true,incremental:false});const d=[...o.errors,...ts.getPreEmitDiagnostics(p)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
  await run('types', ['--input-type=module', '-e', types], null);
  after = archive('verify', id, candidate);
} catch (error) { failure = error.stack; }
finally {
  save('receipt.json', { j, b, capture, before, after, results, failure: failure ?? null, allExpectedOutcomes: !failure && results.every(row => row.expectedOutcome), productionEdits: false, fullGraphAccepted: false, parentAcceptance: 0, wholeClausePass: false, globalCounts: '67/1096 unchanged' });
  if (after) fs.rmSync(candidate, { recursive: true }); save('retirement.json', { sourceRetired: !fs.existsSync(candidate), rawEvidenceRetained: true }); fs.closeSync(fd); fs.unlinkSync(lock); process.exitCode = failure || results.some(row => !row.expectedOutcome) ? 1 : 0;
}
