import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const root = `${artifacts}/W6/remediation/final-integration-successor-k-20261026`;
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const archive = JSON.parse(fs.readFileSync(`${store}/candidates/${manifest.id}.json`));
assert.equal(archive.commit, manifest.sourceCapture.commit);
const argument = key => process.argv.find(value => value.startsWith(`--${key}=`))?.slice(key.length + 3);
const attempt = argument('attempt');
assert.match(attempt ?? '', /^[a-z0-9-]+$/);
const reviewFile = argument('reviews');
assert.ok(reviewFile, 'Supply exact W8/W1 and W4/W5 independent review bindings before integration');
const reviews = JSON.parse(fs.readFileSync(reviewFile));
for (const [reviewer, owner] of [['W8', 'W1'], ['W4', 'W5']]) {
  const delivery = manifest.productionOverlays.find(row => row.owner === owner);
  const review = reviews.find(row => row.reviewer === reviewer && row.owner === owner);
  assert.ok(review && review.status === 'REVIEW_PASS_BOUNDED' && review.commit === delivery.commit,
    `Exact ${reviewer} review of ${owner} delivery is pending`);
  const raw = JSON.parse(fs.readFileSync(review.receipt));
  assert.equal(raw.reviewer, reviewer);
  assert.equal(raw.sourceCommit, delivery.commit);
  assert.equal(raw.status, 'REVIEW_PASS_BOUNDED');
}
const selectedNames = argument('only')?.split(',');
const jobs = selectedNames ? manifest.jobs.filter(job => selectedNames.includes(job.id)) : manifest.jobs;
assert.ok(jobs.length);
if (selectedNames) assert.equal(jobs.length, new Set(selectedNames).size);
function diskGate() {
  const info = fs.statfsSync(root), free = Number(info.bavail) * Number(info.bsize);
  assert.ok(free >= 10 * 1024 ** 3, '10 GiB disk gate'); return free;
}
diskGate();
const lock = path.join(path.dirname(root), 'w6-unified-runner.lock');
const fd = fs.openSync(lock, 'wx');
fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, attempt, commit: archive.commit }));
const runRoot = path.join(root, `verification-${attempt}`);
assert.equal(fs.existsSync(runRoot), false);
fs.mkdirSync(runRoot);
const candidate = path.join(runRoot, 'PilotDeck');
const archiveCommand = command => {
  const result = spawnSync('python3', [`${store}/candidate_store.py`, command, '--id', manifest.id, '--root', candidate], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); return JSON.parse(result.stdout);
};
const save = (file, value) => fs.writeFileSync(path.join(runRoot, file), JSON.stringify(value, null, 2));
const results = [];
const stamp = () => ({ wall: new Date().toISOString(), monotonicMs: performance.now() });
const power = () => spawnSync('/usr/bin/pmset', ['-g', 'batt'], { encoding: 'utf8' }).stdout;
const start = stamp(), batteryBefore = power();
let verifiedBefore, verifiedAfter, failure;
try {
  verifiedBefore = archiveCommand('restore');
  for (const [file, target] of Object.entries(manifest.dependencies)) {
    assert.ok(fs.statSync(target).isDirectory());
    const link = path.join(candidate, file); fs.mkdirSync(path.dirname(link), { recursive: true }); fs.symlinkSync(target, link);
  }
  const executionManifest = { ...manifest, candidate };
  save('execution-inputs.json', executionManifest); save('review-bindings.json', reviews);
  for (const job of jobs) {
    const availableBytes = diskGate(), directory = path.join(runRoot, job.id);
    fs.mkdirSync(directory);
    const data = path.join(directory, 'data');
    const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
      PILOTDECK_TELEMETRY_DISABLED: '1', HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
      W6_ARTIFACT_ROOT: data, W6_OWNER_ARTIFACT: path.join(data, 'scenes'), W5_ARTIFACT_ROOT: path.join(data, 'scenes'),
      W8_SESSION_CANDIDATE: candidate, W1_SESSION_CANDIDATE: candidate, W8_NATIVE_ARTIFACT: path.join(data, 'scenes'), W8_UNION_ENTRY_ARTIFACT: data,
      W6_UNION_CANDIDATE: candidate, W6_UNION_MANIFEST: path.join(runRoot, 'execution-inputs.json'), W6_DESKTOP_RECEIPT: data, ...job.env };
    for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W6_OWNER_ARTIFACT']) fs.mkdirSync(env[key], { recursive: true });
    if (job.id === 'ao-all-five') {
      const ao = `${artifacts}/W5/ao-all-phase-session-repair-20261026/fixed`;
      const cases = JSON.parse(fs.readFileSync(path.join(ao, 'cases.json')));
      cases.forEach((entry, index) => { const home = path.join(data, `native-${index}`); fs.cpSync(entry.home, home, { recursive: true }); entry.home = home; });
      env.W5_AO_ALL_PHASE_CASES = path.join(data, 'cases.json'); fs.writeFileSync(env.W5_AO_ALL_PHASE_CASES, JSON.stringify(cases));
      env.W5_AO_QUERY_CONFIG = path.join(ao, 'query-config.json'); env.W5_AO_ALL_PHASE_OBSERVATIONS = path.join(data, 'observations.json');
    }
    const roots = [...manifest.productionOverlays.flatMap(row => row.files),
      ...['ModuleAssemblyAssociation', 'ProjectAutomationBundle', 'ProjectSessionRuntimeBundle', 'SessionPlanTodoBundle', 'createLocalGateway', 'pilotdeck'].map(name => `src/cli/${name}.ts`),
      'tests/nonfrontend-conformance/W6-root-ownership-successor-20261026.spec.ts'];
    const types = `import ts from 'typescript';const cfg=ts.readConfigFile('tsconfig.json',ts.sys.readFile);if(cfg.error)throw cfg.error;const parsed=ts.parseJsonConfigFileContent(cfg.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(roots)},{...parsed.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=> '\\n'}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length,noEmit:true}));process.exitCode=d.length?1:0;`;
    const argv = job.types ? ['--input-type=module', '-e', types] : job.script ? ['--import', 'tsx', job.script]
      : ['--import', 'tsx', '--test', '--test-concurrency=1', `--test-timeout=${job.testMs ?? 60000}`, ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), ...job.files];
    const before = stamp();
    const child = spawn(node, argv, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', timedOut = false, force;
    child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
    const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGTERM'); } catch {} force = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000); }, job.parentMs ?? 140000);
    const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, signal: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal, error: null })); });
    clearTimeout(timer); clearTimeout(force);
    const after = stamp(), pass = Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
    const result = { ...job, ...status, argv, env, cwd: candidate, candidateCommit: archive.commit, availableBytes, before, after, timedOut, pass, fail,
      ok: status.exit === 0 && !status.signal && !status.error && !timedOut && !fail && (job.expected === null || pass === job.expected) };
    fs.writeFileSync(path.join(directory, 'stdout.log'), stdout); fs.writeFileSync(path.join(directory, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(directory, 'result.json'), JSON.stringify(result, null, 2)); results.push(result);
    save('progress.json', results); console.log(JSON.stringify({ id: job.id, pass, fail, exit: status.exit, ok: result.ok }));
    if (!result.ok) break;
  }
  verifiedAfter = archiveCommand('verify');
} catch (error) {
  failure = error.stack;
} finally {
  const selectedJobsPass = !failure && results.length === jobs.length && results.every(row => row.ok) && !!verifiedAfter;
  save('receipt.json', { candidateCommit: archive.commit, results, selectedJobsPass, failure: failure ?? null,
    verifiedBefore, verifiedAfter, start, end: stamp(), batteryBefore, batteryAfter: power(), singleRunner: true,
    temporaryCheckoutRetired: false, fullSystemAccepted: false, wholeClausePass: false, parentAcceptance: 0,
    globalCounts: '67/1096 unchanged', windows: 'USER_EXCLUDED_NOT_TESTED', goalMutated: false });
  // Preserve raw job outputs and generated derivative files before retiring only this new source checkout.
  if (fs.existsSync(candidate)) {
    const derivative = path.join(candidate, 'apps/desktop/dist');
    if (fs.existsSync(derivative)) fs.cpSync(derivative, path.join(runRoot, 'desktop-generated-dist'), { recursive: true });
    fs.rmSync(candidate, { recursive: true });
  }
  save('checkout-retirement.json', { candidate, candidateCommit: archive.commit, retired: !fs.existsSync(candidate), evidence: runRoot });
  fs.closeSync(fd); fs.unlinkSync(lock);
  process.exitCode = selectedJobsPass ? 0 : 1;
}
