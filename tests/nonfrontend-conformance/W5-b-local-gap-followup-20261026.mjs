import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const id = 'w5-b-local-gap-followup-20261026-a', out = `${art}/W5/remediation/b-local-gap-followup-20261026-a`;
const candidate = `${out}/PilotDeck`, sourceId = 'w6-owner-database-lazy-20261026-b';
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const b = 'efbbc16a89e8538d08b10c474fba1ed7f3cc3757';
const original = 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts';
const historyId = 'w5-full-history-20261026-0901';
const history = JSON.parse(fs.readFileSync(`${store}/candidates/${historyId}.json`));
const originalEntry = history.entries.find(entry => entry.path === original); assert.ok(originalEntry);
const command = (exe, args, encoding = 'utf8') => execFileSync(exe, args, { cwd: repo, encoding, maxBuffer: 16 * 1024 ** 2 });
const archive = (op, archiveId, root) => JSON.parse(command('python3', [`${store}/candidate_store.py`, op, '--id', archiveId, '--root', root]));
const free = () => { const s = fs.statfsSync(path.dirname(out)); const bytes = Number(s.bavail) * Number(s.bsize); assert.ok(bytes >= 10 * 1024 ** 3); return bytes; };
assert.equal(fs.existsSync(out), false); const captureFree = free(); fs.mkdirSync(out);
const save = (file, value) => fs.writeFileSync(`${out}/${file}`, JSON.stringify(value, null, 2));
const stamp = () => ({ wall: new Date().toISOString(), monotonicMs: performance.now() });
const lock = `${path.dirname(out)}/w5-owner-lazy-review.lock`, fd = fs.openSync(lock, 'wx'); fs.writeFileSync(fd, String(process.pid));
const results = []; let capture, before, after, failure;
async function run(name, args, expectedPass) {
  const directory = `${out}/${name}`; fs.mkdirSync(directory);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    PILOTDECK_TELEMETRY_DISABLED: '1', HOME: `${directory}/home`, PILOT_HOME: `${directory}/pilot-home`, TMPDIR: `${directory}/tmp`, W5_ARTIFACT_ROOT: `${directory}/scenes` };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  const start = stamp(), available = free();
  const child = spawn(node, args, { cwd: candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', timedOut = false;
  child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, 90000);
  const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal })); }); clearTimeout(timer);
  const counts = Object.fromEntries(['pass', 'fail', 'cancelled', 'skipped'].map(key => [key, Number(stdout.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
  const result = { name, args, cwd: candidate, env, available, before: start, after: stamp(), ...status, timedOut, counts,
    expectedOutcome: status.exit === 0 && !status.signal && !status.error && !timedOut && !counts.fail && !counts.cancelled && !counts.skipped && (expectedPass === null || counts.pass === expectedPass) };
  fs.writeFileSync(`${directory}/stdout.log`, stdout); fs.writeFileSync(`${directory}/stderr.log`, stderr); save(`${name}/result.json`, result);
  results.push(result); save('progress.json', results); console.log(JSON.stringify({ name, ...status, counts, expectedOutcome: result.expectedOutcome }));
}
try {
  assert.equal(command('git', ['rev-parse', `refs/candidate-archive/${sourceId}`]).trim(), b);
  save('restore.json', archive('restore', sourceId, candidate));
  const testBytes = command('git', ['cat-file', 'blob', originalEntry.blob], null);
  assert.ok(command('git', ['show', `${history.commit}:${original}`], null).equals(testBytes));
  fs.writeFileSync(`${candidate}/${original}`, testBytes);
  for (const name of ['W5-b-deeper-resource-inventory-20261026.spec.ts', 'W5-b-local-gap-followup-20261026.mjs']) fs.copyFileSync(`${repo}/tests/nonfrontend-conformance/${name}`, `${candidate}/tests/nonfrontend-conformance/${name}`);
  free(); capture = archive('capture', id, candidate); save('capture.json', capture);
  const changes = command('git', ['diff', '--name-status', b, capture.commit]).trim().split('\n');
  assert.equal(changes.length, 3); assert.ok(changes.every(line => line.startsWith('A\ttests/nonfrontend-conformance/W5-')));
  save('provenance.json', { b, historyId, historyCommit: history.commit, originalEntry, changes, productionEqualsB: true, captureFree });
  before = archive('verify', id, candidate);
  const manifest = JSON.parse(fs.readFileSync(`${art}/W6/remediation/final-integration-successor-k-20261026/inputs.json`));
  for (const [file, target] of Object.entries(manifest.dependencies)) { assert.ok(fs.statSync(target).isDirectory()); fs.mkdirSync(path.dirname(`${candidate}/${file}`), { recursive: true }); fs.symlinkSync(target, `${candidate}/${file}`); }
  save('dependencies.json', { node, nodeVersion: command(node, ['--version']).trim(), paths: manifest.dependencies });
  const test = file => ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000', `tests/nonfrontend-conformance/${file}`];
  await run('original-standalone-apply-drain', test(path.basename(original)), 2);
  await run('deeper-resource-enumeration', test('W5-b-deeper-resource-inventory-20261026.spec.ts'), 1);
  const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(['${original}','tests/nonfrontend-conformance/W5-b-deeper-resource-inventory-20261026.spec.ts'],{...o.options,noEmit:true,incremental:false});const d=[...o.errors,...ts.getPreEmitDiagnostics(p)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
  await run('focused-types', ['--input-type=module', '-e', types], null);
  after = archive('verify', id, candidate);
} catch (error) { failure = error.stack; }
finally {
  save('receipt.json', { b, capture, before, after, results, failure: failure ?? null, productionEdits: false,
    ownershipAccepted: false, originalCGraphRedRetained: true, successorNotReviewed: true,
    globalCounts: '67/1096 unchanged', parentAcceptance: 0, wholeClausePass: false });
  if (after) fs.rmSync(candidate, { recursive: true });
  save('retirement.json', { sourceRetired: !fs.existsSync(candidate), rawEvidenceRetained: true });
  fs.closeSync(fd); fs.unlinkSync(lock); process.exitCode = failure || results.some(row => !row.expectedOutcome) ? 1 : 0;
}
