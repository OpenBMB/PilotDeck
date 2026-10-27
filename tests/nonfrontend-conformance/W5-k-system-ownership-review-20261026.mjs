import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const attempt = process.argv.includes('--resume-b') ? 'b' : 'a';
const id = `w5-k-system-ownership-independent-20261026-${attempt}`;
const out = `${artifacts}/W5/remediation/k-system-ownership-independent-20261026-${attempt}`;
const candidate = `${out}/PilotDeck`;
const k = '08befb2ef825ffb82890b74d021a611d829c2ef9';
const manifest = JSON.parse(fs.readFileSync(`${artifacts}/W6/remediation/final-integration-successor-k-20261026/inputs.json`));
const read = file => JSON.parse(fs.readFileSync(file));
const command = (bin, argv, cwd = repo) => {
  const result = spawnSync(bin, argv, { cwd, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' }, maxBuffer: 32 * 1024 ** 2 });
  assert.equal(result.status, 0, result.stderr || result.stdout); return result.stdout;
};
const tree = commit => new Map(command('git', ['ls-tree', '-r', commit]).trim().split('\n').map(line => {
  const [metadata, file] = line.split('\t'); return [file, metadata];
}));
const stamp = () => ({ wall: new Date().toISOString(), monotonicMs: performance.now() });
const gate = () => { const stat = fs.statfsSync(path.dirname(out)), free = Number(stat.bavail) * Number(stat.bsize);
  assert.ok(free >= 10 * 1024 ** 3); return free; };
assert.equal(fs.existsSync(out), false);
gate(); fs.mkdirSync(out);
const save = (name, value) => fs.writeFileSync(`${out}/${name}`, JSON.stringify(value, null, 2));
const lock = `${path.dirname(out)}/w5-k-review-runner.lock`;
const fd = fs.openSync(lock, 'wx'); fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, id, k }));
const archive = (operation, archiveId) => JSON.parse(command('python3', [`${store}/candidate_store.py`, operation, '--id', archiveId, '--root', candidate]));
const results = [], started = stamp();
let captured, verifiedBefore, verifiedAfter, failure;
try {
  assert.equal(command('git', ['rev-parse', 'refs/candidate-archive/w6-final-integration-k-20261026']).trim(), k);
  assert.equal(manifest.sourceCapture.commit, k);
  const trees = new Map([...new Set([k, ...manifest.inputs.map(row => row.commit)])].map(commit => [commit, tree(commit)]));
  for (const row of manifest.inputs) assert.equal(trees.get(k).get(row.file), trees.get(row.commit).get(row.archivedPath), row.file);
  for (const overlay of manifest.productionOverlays) for (const file of overlay.files) {
    assert.equal(trees.get(k).get(file), trees.get(overlay.commit).get(file), file);
  }
  const w8 = read(`${artifacts}/W8/remediation/review-W1-observed-retention-1820/receipt.json`);
  const w4a = read(`${artifacts}/W4/remediation/R87-w5-ao-receiver-resume-20261026-a/receipt.json`);
  const w4b = read(`${artifacts}/W4/remediation/R87-w5-ao-receiver-resume-20261026-b/receipt.json`);
  assert.equal(w8.sourceCommit, manifest.productionOverlays.find(row => row.owner === 'W1').commit);
  assert.equal(w8.allExpectedOutcomesObserved, true); assert.deepEqual(w8.inputDrift, []);
  for (const receipt of [w4a, w4b]) {
    assert.equal(receipt.author_commit, manifest.productionOverlays.find(row => row.owner === 'W5').commit);
    assert.equal(receipt.nonauthor_review, true); assert.deepEqual(receipt.source_drift, []);
  }
  assert.equal(w4b.passed, true);
  save('preflight.json', { k, verifiedProvenanceRows: manifest.inputs.length, overlays: manifest.productionOverlays,
    dependencies: manifest.dependencies, w8ExpectedOutcomes: true, w4BPassed: true,
    w4ATypeFailureRetained: !w4a.passed, available: gate() });
  save('k-restore.json', archive('restore', manifest.id));
  const testFile = 'tests/nonfrontend-conformance/W5-k-observed-root-inventory-20261026.spec.ts';
  const runnerFile = 'tests/nonfrontend-conformance/W5-k-system-ownership-review-20261026.mjs';
  fs.copyFileSync(`${repo}/${testFile}`, `${candidate}/${testFile}`);
  fs.copyFileSync(fileURLToPath(import.meta.url), `${candidate}/${runnerFile}`);
  gate(); captured = archive('capture', id); save('capture.json', captured);
  const reviewTree = tree(captured.commit);
  for (const [file, metadata] of trees.get(k)) assert.equal(reviewTree.get(file), metadata, file);
  assert.equal(reviewTree.size, trees.get(k).size + 2);
  verifiedBefore = archive('verify', id);
  for (const [file, target] of Object.entries(manifest.dependencies)) {
    assert.ok(fs.statSync(target).isDirectory()); fs.mkdirSync(path.dirname(`${candidate}/${file}`), { recursive: true });
    fs.symlinkSync(target, `${candidate}/${file}`);
  }
  const jobs = [
    ...(attempt === 'a' ? [
      ['original-three-producers', 'W5-native-producer-gaps-20261026.spec.ts', 3],
      ['root-ownership', 'W6-root-ownership-successor-20261026.spec.ts', 2],
      ['original-actual-inventory', 'W5-i-root-owner-independent-1447-20261026.spec.ts', 1],
    ] : []),
    ['observed-original-inventory', path.basename(testFile), 1],
    ['native-lazy-owner', 'W6-producer-owner-generation-20261026.spec.ts', 1],
    ['native-drain', 'W6-native-owner-drain-gates-20261026.spec.ts', 2],
    ['supplement-types', null, null],
  ];
  for (const [name, file, expected] of jobs) {
    const directory = `${out}/${name}`; fs.mkdirSync(directory);
    const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
      PILOTDECK_TELEMETRY_DISABLED: '1', HOME: `${directory}/home`, PILOT_HOME: `${directory}/pilot-home`, TMPDIR: `${directory}/tmp`,
      W5_ARTIFACT_ROOT: `${directory}/scenes`, W6_ARTIFACT_ROOT: `${directory}/scenes` };
    for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key], { recursive: true });
    const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);if(c.error)throw c.error;const p=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const program=ts.createProgram([${JSON.stringify(testFile)}],{...p.options,noEmit:true,incremental:false});const d=[...p.errors,...ts.getPreEmitDiagnostics(program)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:program.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
    const argv = file ? ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=45000', `tests/nonfrontend-conformance/${file}`]
      : ['--input-type=module', '-e', types];
    const available = gate(), before = stamp();
    const child = spawn(node, argv, { cwd: candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', timedOut = false;
    child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, 60000);
    const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, error: error.message }));
      child.once('close', (exit, signal) => resolve({ exit, signal })); }); clearTimeout(timer);
    const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(key => [key, Number(stdout.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
    const result = { name, argv, env, cwd: candidate, sourceCommit: captured.commit, productionCommit: k, available, before, after: stamp(), ...status,
      timedOut, counts, ok: status.exit === 0 && !status.signal && !timedOut && !counts.fail && !counts.cancelled && !counts.skipped && (expected === null || counts.pass === expected) };
    fs.writeFileSync(`${directory}/stdout.log`, stdout); fs.writeFileSync(`${directory}/stderr.log`, stderr);
    fs.writeFileSync(`${directory}/result.json`, JSON.stringify(result, null, 2)); results.push(result); save('progress.json', results);
    console.log(JSON.stringify({ name, ...counts, exit: status.exit, ok: result.ok }));
    if (!result.ok) break;
  }
  verifiedAfter = archive('verify', id);
  assert.equal(results.length, jobs.length); assert.ok(results.every(row => row.ok));
} catch (error) { failure = error.stack; }
finally {
  save('receipt.json', { k, captured, verifiedBefore, verifiedAfter, results, failure: failure ?? null, started, ended: stamp(),
    passed: !failure, nonauthorReview: true, productionEdits: false, parentAcceptance: 0, wholeClausePass: false,
    fullGraphAccepted: false, originalCounts: '67/1096 unchanged', windows: 'USER_EXCLUDED_NOT_TESTED', goalMutated: false });
  if (captured && verifiedAfter) {
    fs.rmSync(candidate, { recursive: true });
    save('retirement.json', { candidate, commit: captured.commit, retired: !fs.existsSync(candidate),
      references: ['capture.json', 'receipt.json', 'preflight.json'], evidenceRetained: true });
  }
  fs.closeSync(fd); fs.unlinkSync(lock);
  process.exitCode = failure ? 1 : 0;
}
