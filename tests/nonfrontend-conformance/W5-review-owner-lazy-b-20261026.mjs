import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const attempt = process.argv.find(value => value.startsWith('--attempt='))?.slice(10) ?? 'a';
assert.match(attempt, /^[a-z]$/);
const out = `${art}/W5/remediation/owner-lazy-b-independent-20261026-${attempt}`;
const sourceId = 'w6-owner-database-lazy-20261026-b', id = `w5-owner-lazy-b-independent-20261026-${attempt}`;
const b = 'efbbc16a89e8538d08b10c474fba1ed7f3cc3757', k = '08befb2ef825ffb82890b74d021a611d829c2ef9';
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const manifest = JSON.parse(fs.readFileSync(`${art}/W6/remediation/final-integration-successor-k-20261026/inputs.json`));
const candidate = `${out}/PilotDeck`, red = `${out}/original-red-source`;
const command = (exe, args) => { const r = spawnSync(exe, args, { cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const archive = (op, archiveId, root) => JSON.parse(command('python3', [`${store}/candidate_store.py`, op, '--id', archiveId, '--root', root]));
const gate = () => { const s = fs.statfsSync(path.dirname(out)), free = Number(s.bavail) * Number(s.bsize); assert.ok(free >= 10 * 1024 ** 3); return free; };
assert.equal(fs.existsSync(out), false); gate(); fs.mkdirSync(out);
const save = (name, value) => fs.writeFileSync(`${out}/${name}`, JSON.stringify(value, null, 2));
const stamp = () => ({ wall: new Date().toISOString(), monotonicMs: performance.now() });
const lock = `${path.dirname(out)}/w5-owner-lazy-review.lock`, fd = fs.openSync(lock, 'wx'); fs.writeFileSync(fd, String(process.pid));
const results = []; let capture, verifiedBefore, verifiedAfter, redAfter, failure;
async function run(name, root, args, expectedPass, expectedFail = 0, extra = {}) {
  const directory = `${out}/${name}`; fs.mkdirSync(directory);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    PILOTDECK_TELEMETRY_DISABLED: '1', HOME: `${directory}/home`, PILOT_HOME: `${directory}/pilot-home`, TMPDIR: `${directory}/tmp`,
    W5_ARTIFACT_ROOT: `${directory}/scenes`, W6_ARTIFACT_ROOT: `${directory}/scenes`, W8_NATIVE_ARTIFACT: `${directory}/scenes`, ...extra };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT']) fs.mkdirSync(env[key], { recursive: true });
  const before = stamp(), available = gate(), child = spawn(node, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', timedOut = false;
  child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, 90000);
  const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal })); }); clearTimeout(timer);
  const counts = Object.fromEntries(['pass', 'fail', 'cancelled', 'skipped'].map(key => [key, Number(stdout.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
  const result = { name, args, env, cwd: root, available, before, after: stamp(), ...status, timedOut, counts,
    expectedPass, expectedFail, expectedOutcome: status.exit === (expectedFail ? 1 : 0) && !status.signal && !status.error && !timedOut
      && !counts.cancelled && !counts.skipped && (expectedPass === null || counts.pass === expectedPass && counts.fail === expectedFail) };
  fs.writeFileSync(`${directory}/stdout.log`, stdout); fs.writeFileSync(`${directory}/stderr.log`, stderr); save(`${name}/result.json`, result);
  results.push(result); save('progress.json', results); console.log(JSON.stringify({ name, ...status, ...counts, expectedOutcome: result.expectedOutcome }));
  return result;
}
function deps(root) { for (const [file, target] of Object.entries(manifest.dependencies)) { assert.ok(fs.statSync(target).isDirectory()); fs.mkdirSync(path.dirname(`${root}/${file}`), { recursive: true }); fs.symlinkSync(target, `${root}/${file}`); } }
const test = (file, pattern) => ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000', ...(pattern ? [`--test-name-pattern=${pattern}`] : []), `tests/nonfrontend-conformance/${file}`];
try {
  assert.equal(command('git', ['rev-parse', `refs/candidate-archive/${sourceId}`]).trim(), b);
  const productionDelta = command('git', ['diff', '--name-only', k, b, '--', 'src']).trim().split('\n'); assert.deepEqual(productionDelta, ['src/cli/createLocalGateway.ts']);
  save('source-diff.json', { k, b, productionDelta, diff: command('git', ['diff', k, b, '--', 'src/cli/createLocalGateway.ts']) });
  if (attempt !== 'd') {
    archive('restore', 'w6-owner-database-lazy-20261026-red', red); deps(red);
    await run('original-red', red, test('W6-owner-database-lazy-20261026.spec.ts'), 1, 1);
    redAfter = archive('verify', 'w6-owner-database-lazy-20261026-red', red);
  }
  save('source-restore.json', archive('restore', sourceId, candidate));
  for (const file of ['W5-owner-database-lazy-independent-20261026.spec.ts', 'W5-b-project-resource-inventory-20261026.spec.ts', 'W5-k-observed-root-inventory-20261026.spec.ts', 'W5-review-owner-lazy-b-20261026.mjs']) {
    fs.copyFileSync(`${repo}/tests/nonfrontend-conformance/${file}`, `${candidate}/tests/nonfrontend-conformance/${file}`);
  }
  gate(); capture = archive('capture', id, candidate); save('capture.json', capture); verifiedBefore = archive('verify', id, candidate); deps(candidate);
  const jobs = attempt === 'd' ? [
    ['actual-approval-access', 'W5-owner-database-lazy-independent-20261026.spec.ts', 1],
    ['native-three-producers', 'W5-native-producer-gaps-20261026.spec.ts', 3],
    ['preacquisition-refusal', 'W5-producer-preacquisition-refusal-20261026.spec.ts', 1],
  ] : [
    ['original-owner-regressions', 'W6-owner-database-lazy-20261026.spec.ts', 2],
    ['actual-approval-access', 'W5-owner-database-lazy-independent-20261026.spec.ts', 1],
    ['root-owner', 'W6-root-ownership-successor-20261026.spec.ts', 2],
    ['original-inventory', 'W5-i-root-owner-independent-1447-20261026.spec.ts', 1],
    ['observed-inventory', 'W5-k-observed-root-inventory-20261026.spec.ts', 1],
    ['native-lazy', 'W6-producer-owner-generation-20261026.spec.ts', 1],
    ['native-drain', 'W6-native-owner-drain-gates-20261026.spec.ts', 2],
    ['project-authority', 'W5-standalone-project-authority-20261026.spec.ts', 2],
    ['session-backend', 'W3-review-W4-session-producer-1417.spec.ts', 3],
    ['session-cleanup', 'W4-frozen-session-cleanup-1447.spec.ts', 2],
    ['plan-todo-cold', 'W5-plan-todo-native-cold-wire-20261026.spec.ts', 1],
    ['plugin-enrollment', 'W5-plugin-runtime-authority-repaired-20261026.spec.ts', 5],
  ];
  for (const [name, file, count] of jobs) { const r = await run(name, candidate, test(file), count); if (!r.expectedOutcome) break; }
  if (attempt !== 'd' && results.every(row => row.expectedOutcome)) {
    for (const mode of ['held-success', 'cancelled', 'cancelled-rebuild-failure', 'config-failure']) {
      const r = await run(`web-${mode}`, candidate, test('W8-native-delete-split.spec.mjs', `OS process ${mode}$`), 1, 0, { W8_SPLIT_UNIFIED: '1' }); if (!r.expectedOutcome) break;
    }
  }
  if (attempt === 'd') {
    const directory = `${out}/ao-cases`; fs.mkdirSync(directory);
    const seed = `${art}/W5/ao-all-phase-session-repair-20261026/fixed`;
    const cases = JSON.parse(fs.readFileSync(`${seed}/cases.json`));
    cases.forEach((entry, index) => { const home = `${directory}/native-${index}`; fs.cpSync(entry.home, home, { recursive: true }); entry.home = home; });
    fs.writeFileSync(`${directory}/cases.json`, JSON.stringify(cases));
    await run('ao-all-five', candidate, test('W5-ao-all-phase-session-repair-20261026.spec.ts'), 2, 0, {
      W5_AO_ALL_PHASE_CASES: `${directory}/cases.json`, W5_AO_QUERY_CONFIG: `${seed}/query-config.json`,
      W5_AO_ALL_PHASE_OBSERVATIONS: `${directory}/observations.json`,
    });
  }
  const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);if(c.error)throw c.error;const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(['tests/nonfrontend-conformance/W5-owner-database-lazy-independent-20261026.spec.ts','tests/nonfrontend-conformance/W5-b-project-resource-inventory-20261026.spec.ts'],{...o.options,noEmit:true,incremental:false});const d=[...o.errors,...ts.getPreEmitDiagnostics(p)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
  await run('independent-types', candidate, ['--input-type=module', '-e', types], null);
  if (attempt !== 'd') await run('system-project-resource-inventory', candidate, test('W5-b-project-resource-inventory-20261026.spec.ts'), 1);
  verifiedAfter = archive('verify', id, candidate);
} catch (error) { failure = error.stack; }
finally {
  save('receipt.json', { b, k, capture, verifiedBefore, verifiedAfter, redAfter, results, failure: failure ?? null,
    allExpectedOutcomes: !failure && results.every(row => row.expectedOutcome), productionEdits: false, nonauthorReview: true,
    fullGraphAccepted: false, parentAcceptance: 0, wholeClausePass: false, goalObserved: null, goalMutated: false,
    counts: '67/1096 unchanged', windows: 'USER_EXCLUDED_NOT_TESTED' });
  if (verifiedAfter) fs.rmSync(candidate, { recursive: true }); if (redAfter) fs.rmSync(red, { recursive: true });
  save('retirement.json', { candidateRetired: !fs.existsSync(candidate), redRetired: !fs.existsSync(red), rawEvidenceRetained: true });
  fs.closeSync(fd); fs.unlinkSync(lock); process.exitCode = failure || results.some(row => !row.expectedOutcome) ? 1 : 0;
}
