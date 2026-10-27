import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const id = 'w6-final-integration-j-20261026';
const root = `${artifacts}/W6/remediation/final-integration-successor-j-20261026`;
const candidate = path.join(root, 'PilotDeck');
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const runner = fileURLToPath(import.meta.url);
const prefix = 'tests/nonfrontend-conformance/';
const base = JSON.parse(fs.readFileSync(`${artifacts}/W6/remediation/final-integration-successor-i-20261026/inputs.json`));
const w1 = `${artifacts}/W1/remediation/observed-producer-retention-1447/candidate`;
const w4 = `${artifacts}/W4/remediation/session-producer-frozen-backend-1447/fixed/PilotDeck`;
const w3 = `${artifacts}/W3/remediation/review-W4-frozen-backend-resume-20261026/source`;
const w5 = `${artifacts}/W5/ao-read-side-receiver-1447-20261026-a/PilotDeck`;
const w8 = `${artifacts}/W8/remediation/review-W1-native-session-1417-r3`;
const w1Files = ['ProjectSessionDataPlane', 'ProjectSessionStorage', 'ProjectSessionStorageProvider', 'SessionModuleAssembly'].map(name => `src/session/storage/${name}.ts`);
const w4Files = ['src/session/history/ProjectSessionTranscriptReader.ts', 'src/session/history/ProjectSessionReadSideBundle.ts', 'src/session/catalog/NodeSessionCatalog.ts'];
const w5Files = ['NativeAutomationStorageAssembly', 'AlwaysOnRuntime', 'createApplyHandler'].map(name => `src/always-on/runtime/${name}.ts`);
const composition = ['ModuleAssemblyAssociation', 'ProjectAutomationBundle', 'ProjectSessionRuntimeBundle', 'SessionPlanTodoBundle', 'createLocalGateway', 'pilotdeck'].map(name => `src/cli/${name}.ts`);
const extra = [
  { id: 'repair686-original-six', files: [prefix + 'W6-remediation-automation-reentry.spec.ts'], pattern: '^(synchronous provider (start|stop) callback|startup rollback refusal survives|original server bootstrap observes)', expected: 6 },
  { id: 'w8-original-wrapper', files: [prefix + 'W8-review-W1-native-session-1417.spec.mjs'], pattern: '^W8 observed fork retains', expected: 1 },
  { id: 'w1-wrapper-controls', files: [prefix + 'W1-observed-producer-retention-1447.spec.mjs'], expected: 3 },
  { id: 'w3-original-frozen', files: [prefix + 'W3-review-W4-session-producer-1417.spec.ts'], expected: 3 },
  { id: 'w4-frozen-cleanup', files: [prefix + 'W4-frozen-session-cleanup-1447.spec.ts'], expected: 2 },
  { id: 'w5-readside-controls', files: [prefix + 'W5-ao-selected-read-side-1447-20261026.spec.ts'], expected: 3 },
];
const jobs = [...extra, ...base.jobs];
function diskGate() {
  const info = fs.statfsSync(path.dirname(root));
  const availableGiB = Number(info.bavail) * Number(info.bsize) / 1024 ** 3;
  assert.ok(availableGiB >= 10, `10 GiB disk gate: ${availableGiB}`);
  return availableGiB;
}
function archive(command) {
  const value = spawnSync('python3', [path.join(store, 'candidate_store.py'), command, '--id', id, '--root', candidate], { encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 });
  assert.equal(value.status, 0, value.stderr); return JSON.parse(value.stdout);
}
if (!process.argv.includes('--run')) {
  const availableGiB = diskGate();
  assert.equal(fs.existsSync(root), false); fs.mkdirSync(candidate, { recursive: true });
  const inputs = new Map();
  function copy(file, original, owner) {
    const target = path.join(candidate, file), previous = inputs.get(file);
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(original, target);
    assert.ok(fs.readFileSync(original).equals(fs.readFileSync(target)));
    inputs.set(file, { file, original, copy: target, owner, bytes: fs.statSync(target).size, replaced: previous?.original ?? null });
  }
  for (const entry of base.inputs) {
    if (entry.file.startsWith('docs/') || /(?:freeze-|final-integration-successor-[a-z]-)/.test(entry.file)) continue;
    copy(entry.file, path.join(base.candidate, entry.file), 'exact-I');
  }
  for (const [owner, directory, files] of [['W1-four', w1, w1Files], ['W4-three', w4, w4Files], ['W5-three', w5, w5Files]]) {
    for (const file of files) copy(file, path.join(directory, file), owner);
  }
  for (const [directory, names] of [[w1, ['W1-observed-producer-retention-1447.spec.mjs']],
    [w3, ['W3-review-W4-session-producer-1417.spec.ts', 'W4-frozen-session-cleanup-1447.spec.ts']],
    [w5, ['W5-ao-selected-read-side-1447-20261026.spec.ts']]]) {
    for (const name of names) copy(prefix + name, path.join(directory, prefix, name), 'frozen-owner-test');
  }
  const w8Test = path.join(w8, 'W8-review-W1-native-session-1417.spec.mjs');
  copy(prefix + 'W8-review-W1-native-session-1417.spec.mjs', w8Test, 'unchanged-W8-r3');
  copy(prefix + path.basename(runner), runner, 'J-runner');
  for (const [file, target] of Object.entries(base.dependencies)) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true }); fs.symlinkSync(target, path.join(candidate, file));
  }
  const capture = archive('capture');
  const manifest = { candidate, inputs: [...inputs.values()], jobs, dependencies: base.dependencies,
    desktopDependencies: base.desktopDependencies, availableGiB, gateGiB: 10, sourceCapture: capture,
    archiveManifest: `${store}/candidates/${id}.json`, deliveries: { base: base.candidate, w1, w4, w5, w3, w8 },
    productionOverlays: [...w1Files, ...w4Files, ...w5Files], dependenciesImmutable: false, goalMutated: false, wholeClausePass: false };
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ candidate, inputs: inputs.size, jobs: jobs.length, capture })); process.exit(0);
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const attempt = process.argv.find(arg => arg.startsWith('--attempt='))?.slice(10) ?? 'initial';
assert.match(attempt, /^[a-z0-9-]+$/);
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
const selected = only ? jobs.filter(job => only.split(',').includes(job.id)) : jobs;
assert.ok(selected.length);
const runRoot = path.join(root, `verification-${attempt}`);
assert.equal(fs.existsSync(runRoot), false); fs.mkdirSync(runRoot);
const verifiedBefore = archive('verify');
const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.copy).equals(fs.readFileSync(entry.original))).map(entry => entry.file);
assert.deepEqual(drift(), []);
function power() { const r = spawnSync('/usr/bin/pmset', ['-g', 'batt'], { encoding: 'utf8' }); return r.stdout; }
function sample(event, fields = {}) { const row = { event, wall: new Date().toISOString(), wallMs: Date.now(), monotonicMs: performance.now(), ...fields }; fs.appendFileSync(path.join(runRoot, 'monotonic.jsonl'), JSON.stringify(row) + '\n'); return row; }
const start = sample('start'), batteryBefore = power(), results = [];
for (const job of selected) {
  const availableGiB = diskGate(), directory = path.join(runRoot, job.id);
  fs.mkdirSync(directory);
  const data = `/private/tmp/pd-fij-${attempt}/${job.id}`;
  assert.equal(fs.existsSync(data), false); fs.mkdirSync(data, { recursive: true });
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    PILOTDECK_TELEMETRY_DISABLED: '1', HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
    W6_ARTIFACT_ROOT: data, W6_OWNER_ARTIFACT: path.join(data, 'scenes'), W5_ARTIFACT_ROOT: path.join(data, 'scenes'),
    W8_SESSION_CANDIDATE: candidate, W8_NATIVE_ARTIFACT: path.join(data, 'scenes'), W8_UNION_ENTRY_ARTIFACT: data,
    W6_UNION_CANDIDATE: candidate, W6_UNION_MANIFEST: path.join(root, 'inputs.json'), W6_DESKTOP_RECEIPT: data, ...job.env };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W6_OWNER_ARTIFACT']) fs.mkdirSync(env[key], { recursive: true });
  if (job.id === 'ao-all-five') {
    const ao = `${artifacts}/W5/ao-all-phase-session-repair-20261026/fixed`;
    const cases = JSON.parse(fs.readFileSync(path.join(ao, 'cases.json')));
    cases.forEach((entry, index) => { const home = path.join(data, `native-${index}`); fs.cpSync(entry.home, home, { recursive: true }); entry.home = home; });
    env.W5_AO_ALL_PHASE_CASES = path.join(data, 'cases.json'); fs.writeFileSync(env.W5_AO_ALL_PHASE_CASES, JSON.stringify(cases));
    env.W5_AO_QUERY_CONFIG = path.join(ao, 'query-config.json'); env.W5_AO_ALL_PHASE_OBSERVATIONS = path.join(data, 'observations.json');
  }
  const domain = JSON.parse(fs.readFileSync(`${artifacts}/W5/standalone-project-authority-20261026-d/inputs.json`));
  const roots = [...new Set([...composition, ...domain.production_delivery, ...w1Files, ...w4Files, prefix + 'W6-root-ownership-successor-20261026.spec.ts'])];
  const types = `import ts from 'typescript';const cfg=ts.readConfigFile('tsconfig.json',ts.sys.readFile);if(cfg.error)throw cfg.error;const parsed=ts.parseJsonConfigFileContent(cfg.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(roots)},{...parsed.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=> '\\n'}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length,noEmit:true}));process.exitCode=d.length?1:0;`;
  const argv = job.types ? ['--input-type=module', '-e', types] : job.script ? ['--import', 'tsx', job.script]
    : ['--import', 'tsx', '--test', '--test-concurrency=1', `--test-timeout=${job.testMs ?? 60000}`, ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), ...job.files];
  const before = sample('job-start', { id: job.id, availableGiB });
  const child = spawn(node, argv, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', timedOut = false, force;
  child.stdout.on('data', data => { stdout += data; }); child.stderr.on('data', data => { stderr += data; });
  const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGTERM'); } catch {} force = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000); }, job.parentMs ?? 140000);
  const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, signal: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal, error: null })); });
  clearTimeout(timer); clearTimeout(force);
  const after = sample('job-end', { id: job.id, ...status });
  const pass = Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
  const result = { ...job, ...status, argv, env, childPid: child.pid, timedOut, pass, fail, wallMs: after.wallMs - before.wallMs,
    monotonicMs: after.monotonicMs - before.monotonicMs, ok: status.exit === 0 && !status.signal && !status.error && !timedOut && !fail && (job.expected === null || pass === job.expected) };
  fs.writeFileSync(path.join(directory, 'stdout.log'), stdout); fs.writeFileSync(path.join(directory, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(directory, 'result.json'), JSON.stringify(result, null, 2)); results.push(result);
  fs.writeFileSync(path.join(runRoot, 'progress.json'), JSON.stringify(results, null, 2)); console.log(JSON.stringify({ id: job.id, pass, fail, exit: status.exit, ok: result.ok }));
  if (!result.ok) break;
}
const end = sample('end'), inputDrift = drift(), verifiedAfter = archive('verify');
const receipt = { candidate, sourceCapture: manifest.sourceCapture, selectedJobsPass: results.length === selected.length && results.every(row => row.ok) && !inputDrift.length,
  results, inputDrift, verifiedBefore, verifiedAfter, start, end, batteryBefore, batteryAfter: power(), singleRunner: true,
  goalMutated: false, parentAcceptance: 0, wholeClausePass: false, fullSystemAccepted: false };
fs.writeFileSync(path.join(runRoot, 'receipt.json'), JSON.stringify(receipt, null, 2)); process.exitCode = receipt.selectedJobsPass ? 0 : 1;
