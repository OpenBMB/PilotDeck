import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const successor = process.argv.find(arg => arg.startsWith('--successor='))?.slice(12) ?? 'g';
assert.match(successor, /^[g-z]$/);
const root = `${artifacts}/W6/remediation/final-integration-successor-${successor}-20261026`;
const candidate = path.join(root, 'PilotDeck');
const source = fileURLToPath(new URL('../..', import.meta.url));
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const prefix = 'tests/nonfrontend-conformance/';
const baseRoot = `${artifacts}/W6/remediation/final-integration-successor-f-20261026`;
const base = JSON.parse(fs.readFileSync(path.join(baseRoot, 'inputs.json')));
const domain = JSON.parse(fs.readFileSync(`${artifacts}/W5/standalone-project-authority-20261026-d/inputs.json`));
const web = JSON.parse(fs.readFileSync(`${artifacts}/W8/remediation/union-inputs-1217-a/handoff.json`));
const ao = `${artifacts}/W5/ao-all-phase-session-repair-20261026/fixed`;
const w1 = `${artifacts}/W1/remediation/native-session-producer-1347-20261026/successor/candidate`;
const w4 = `${artifacts}/W4/remediation/session-producer-1347/fixed/PilotDeck`;
const w1Files = ['src/session/storage/ProjectSessionDataPlane.ts', 'src/session/storage/ProjectSessionStorage.ts',
  'src/session/storage/ProjectSessionStorageProvider.ts', 'src/session/storage/SessionModuleAssembly.ts'];
const w4Files = ['src/session/history/ProjectSessionTranscriptReader.ts', 'src/session/history/ProjectSessionReadSideBundle.ts',
  'src/session/catalog/NodeSessionCatalog.ts'];
const composition = ['src/cli/ModuleAssemblyAssociation.ts', 'src/cli/ProjectAutomationBundle.ts',
  'src/cli/ProjectSessionRuntimeBundle.ts', 'src/cli/SessionPlanTodoBundle.ts', 'src/cli/createLocalGateway.ts', 'src/cli/pilotdeck.ts'];
const localTests = ['W6-root-session-association-20261026.spec.ts', 'W6-remediation-gateway-assembly.spec.ts',
  'W6-remediation-knowledge-selection-identity.spec.ts', 'W6-final-integration-successor-c-20261026.mjs',
  'W6-union-desktop-derivative-20261026.mjs'];
const jobs = [
  { id: 'original-three-producers', files: [`${prefix}W5-native-producer-gaps-20261026.spec.ts`], expected: 3 },
  { id: 'fallback-repeat-concurrent', files: [`${prefix}W4-w5-native-repeat-1347.spec.ts`, `${prefix}W5-standalone-project-authority-20261026.spec.ts`], expected: 3 },
  { id: 'native-owner-drain', files: [`${prefix}W6-native-owner-drain-gates-20261026.spec.ts`], expected: 2 },
  { id: 'receiver', files: [`${prefix}W6-producer-metadata-receiver-20261026.spec.ts`], expected: 6 },
  { id: 'native-lazy-owner', files: [`${prefix}W6-producer-owner-generation-20261026.spec.ts`], expected: 1 },
  { id: 'w1-producers', files: [`${prefix}W1-native-session-producer-metadata-20261026.spec.ts`], expected: 5 },
  { id: 'w4-producers', files: [`${prefix}W4-session-read-side-producer-1347.spec.ts`], expected: 3 },
  { id: 'w5-interfaces', files: [`${prefix}W5-producer-metadata-interfaces-1317-20261026.spec.ts`, `${prefix}W5-producer-preacquisition-refusal-20261026.spec.ts`], expected: 6 },
  { id: 'root-association', files: [`${prefix}W6-root-ownership-successor-20261026.spec.ts`, `${prefix}W6-remediation-gateway-assembly.spec.ts`, 'tests/cli/session-plan-todo-bundle.spec.ts'], expected: 6 },
  { id: 'session-native-association', files: [`${prefix}W6-remediation-knowledge-selection-identity.spec.ts`], pattern: '^W6 Knowledge session caller', expected: 1 },
  { id: 'automation-lifecycle', files: ['tests/cli/project-automation-bundle.spec.ts', `${prefix}W6-remediation-automation-reentry.spec.ts`], expected: null },
  { id: 'plan-todo-original-cold', files: [`${prefix}W5-plan-todo-native-cold-wire-20261026.spec.ts`], expected: 1 },
  { id: 'plan-todo-source', files: [`${prefix}W1-plan-todo-session-source.spec.ts`], expected: 2 },
  { id: 'ao-all-five', files: [`${prefix}W5-ao-all-phase-session-repair-20261026.spec.ts`], expected: 2 },
  ...['held-success', 'cancelled', 'cancelled-rebuild-failure', 'config-failure'].map(mode => ({ id: `web-${mode}`,
    files: [`${prefix}W8-native-delete-split.spec.mjs`], pattern: `OS process ${mode}$`, expected: 1, env: { W8_SPLIT_UNIFIED: '1' } })),
  { id: 'dashboard-entry', files: [`${prefix}W8-union-web-dashboard-entry.spec.mjs`], expected: 1, testMs: 15000, parentMs: 30000 },
  { id: 'desktop-entry', script: `${prefix}W6-union-desktop-derivative-20261026.mjs`, expected: null, parentMs: 150000 },
  { id: 'focused-types', types: true, expected: null },
];
function diskGate() {
  const info = fs.statfsSync(path.dirname(root));
  const availableGiB = Number(info.bavail) * Number(info.bsize) / 1024 ** 3;
  assert.ok(availableGiB >= 10, `10 GiB disk gate: ${availableGiB}`);
  return availableGiB;
}
if (!process.argv.includes('--run')) {
  const availableGiB = diskGate();
  assert.equal(fs.existsSync(root), false);
  fs.mkdirSync(candidate, { recursive: true });
  const inputs = new Map();
  function copy(file, original, owner) {
    const target = path.join(candidate, file), previous = inputs.get(file);
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(original, target);
    assert.ok(fs.readFileSync(original).equals(fs.readFileSync(target)));
    inputs.set(file, { file, original, copy: target, owner, bytes: fs.statSync(target).size, replaced: previous?.original ?? null });
  }
  for (const entry of base.inputs) copy(entry.file, path.join(base.candidate, entry.file), 'immutable-B');
  for (const file of domain.production_delivery) copy(file, path.join(domain.candidate, file), 'W5-exact-final-D');
  for (const file of w4Files) copy(file, path.join(w4, file), 'W4-exact-three-roots');
  const overriddenW4Dependencies = w1Files.map(file => ({ file,
    differsFromFinalW1: !fs.readFileSync(path.join(w4, file)).equals(fs.readFileSync(path.join(w1, file))) }));
  for (const file of w1Files) copy(file, path.join(w1, file), 'W1-final-overrides-W4-captured-dependency');
  const w6Frozen = `${artifacts}/W6/remediation/producer-receiver-m-20261026/PilotDeck`;
  for (const file of composition) copy(file, path.join(successor === 'g' ? w6Frozen : source, file), successor === 'g' ? 'W6-exact-M-receiver' : 'W6-successor-scoped-receiver');
  const w6Tests = ['W6-native-owner-drain-gates-20261026.spec.ts', 'W6-producer-metadata-receiver-20261026.spec.ts',
    'W6-producer-owner-generation-20261026.spec.ts', 'W6-root-ownership-successor-20261026.spec.ts'];
  for (const name of w6Tests) copy(prefix + name, path.join(successor === 'g' ? w6Frozen : source, prefix, name), successor === 'g' ? 'W6-exact-M-gates' : 'W6-successor-scoped-gates');
  for (const name of ['W4-w5-native-repeat-1347.spec.ts', 'W5-standalone-project-authority-20261026.spec.ts',
    'W5-producer-metadata-interfaces-1317-20261026.spec.ts']) copy(prefix + name, path.join(domain.candidate, prefix, name), 'W5-D-frozen-test');
  copy(prefix + 'W5-producer-preacquisition-refusal-20261026.spec.ts', `${artifacts}/W5/producer-preacquisition-refusal-20261026/PilotDeck/${prefix}W5-producer-preacquisition-refusal-20261026.spec.ts`, 'W5-frozen-constructor-refusal');
  copy(prefix + 'W1-native-session-producer-metadata-20261026.spec.ts', path.join(w1, prefix, 'W1-native-session-producer-metadata-20261026.spec.ts'), 'W1-frozen-gates');
  copy(prefix + 'W4-session-read-side-producer-1347.spec.ts', path.join(w4, prefix, 'W4-session-read-side-producer-1347.spec.ts'), 'W4-frozen-gates');
  copy(prefix + 'W5-native-producer-gaps-20261026.spec.ts', `${artifacts}/W5/native-producer-gaps-20261026/PilotDeck/${prefix}W5-native-producer-gaps-20261026.spec.ts`, 'W5-unchanged-original-three-reds');
  copy(prefix + 'W6-final-integration-successor-g-20261026.mjs', fileURLToPath(import.meta.url), 'W6-G-runner');
  const dependencies = { ...base.dependencies, node_modules: web.desktop_dependencies.node_modules, 'ui/node_modules': web.desktop_dependencies['ui/node_modules'] };
  for (const [file, target] of Object.entries(dependencies)) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true }); fs.symlinkSync(target, path.join(candidate, file));
  }
  const manifest = { candidate, inputs: [...inputs.values()], jobs, dependencies, desktopDependencies: web.desktop_dependencies,
    availableGiB, gateGiB: 10, base: baseRoot, overriddenW4Dependencies, frozenDeliveries: { domain: domain.candidate, w1, w4, w6Frozen, ao, web: web.root },
    partial: 'Same-candidate original producer and graph gates pending execution;no full system acceptance.', goalMutated: false, parentAcceptance: 0 };
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify(manifest, null, 2));
  fs.copyFileSync(fileURLToPath(import.meta.url), path.join(root, 'runner.mjs'));
  console.log(JSON.stringify({ candidate, inputs: inputs.size, jobs: jobs.length, availableGiB }));
  process.exit(0);
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const attempt = process.argv.find(arg => arg.startsWith('--attempt='))?.slice(10) ?? 'initial';
assert.match(attempt, /^[a-z0-9-]+$/);
const runRoot = path.join(root, `verification-${attempt}`);
assert.equal(fs.existsSync(runRoot), false); fs.mkdirSync(runRoot);
const from = process.argv.find(arg => arg.startsWith('--from='))?.slice(7);
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
const selectedJobs = only ? jobs.filter(job => only.split(',').includes(job.id)) : from ? jobs.slice(jobs.findIndex(job => job.id === from)) : jobs;
assert.ok(selectedJobs.length && (!from || selectedJobs[0].id === from));
const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.copy).equals(fs.readFileSync(entry.original))).map(entry => entry.file);
assert.deepEqual(drift(), []);
function capture(cmd, args) { const value = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 ** 2 }); return { exit: value.status, stdout: value.stdout, stderr: value.stderr }; }
function power() { return { battery: capture('/usr/bin/pmset', ['-g', 'batt']), assertions: capture('/usr/bin/pmset', ['-g', 'assertions']), lid: capture('/usr/sbin/ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4']) }; }
function sample(event, fields = {}) { const row = { event, wall: new Date().toISOString(), wallMs: Date.now(), monotonicMs: performance.now(), pid: process.pid, ...fields }; fs.appendFileSync(path.join(runRoot, 'monotonic.jsonl'), JSON.stringify(row) + '\n'); return row; }
fs.writeFileSync(path.join(runRoot, 'power-before.json'), JSON.stringify(power(), null, 2));
const start = sample('runner-start'), results = [];
for (const job of selectedJobs) {
  const availableGiB = diskGate();
  const directory = path.join(runRoot, job.id); fs.mkdirSync(directory);
  const data = `/private/tmp/pd-fi${successor}-${attempt}/${job.id}`;
  assert.equal(fs.existsSync(data), false); fs.mkdirSync(data, { recursive: true });
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    PILOTDECK_TELEMETRY_DISABLED: '1', HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
    W6_ARTIFACT_ROOT: data, W6_OWNER_ARTIFACT: path.join(data, 'scenes'), W5_ARTIFACT_ROOT: path.join(data, 'scenes'),
    W8_NATIVE_ARTIFACT: path.join(data, 'scenes'), W8_UNION_ENTRY_ARTIFACT: data, W6_UNION_CANDIDATE: candidate,
    W6_UNION_MANIFEST: path.join(root, 'inputs.json'), W6_DESKTOP_RECEIPT: data, ...job.env };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W6_OWNER_ARTIFACT']) fs.mkdirSync(env[key], { recursive: true });
  if (job.id === 'ao-all-five') {
    const cases = JSON.parse(fs.readFileSync(path.join(ao, 'cases.json')));
    cases.forEach((entry, index) => { const home = path.join(data, `native-${index}`); fs.cpSync(entry.home, home, { recursive: true }); entry.home = home; });
    env.W5_AO_ALL_PHASE_CASES = path.join(data, 'cases.json'); fs.writeFileSync(env.W5_AO_ALL_PHASE_CASES, JSON.stringify(cases));
    env.W5_AO_QUERY_CONFIG = path.join(ao, 'query-config.json'); env.W5_AO_ALL_PHASE_OBSERVATIONS = path.join(data, 'observations.json');
  }
  const types = `import ts from 'typescript'; const cfg=ts.readConfigFile('tsconfig.json',ts.sys.readFile); if(cfg.error)throw cfg.error; const parsed=ts.parseJsonConfigFileContent(cfg.config,ts.sys,process.cwd()); const roots=${JSON.stringify([...composition, ...domain.production_delivery, ...w1Files, ...w4Files, `${prefix}W6-root-ownership-successor-20261026.spec.ts`])}; const p=ts.createProgram(roots,{...parsed.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=> '\\n'}));console.log(JSON.stringify({diagnostics:d.length,noEmit:true}));process.exitCode=d.length?1:0;`;
  const argv = job.types ? ['--input-type=module', '-e', types] : job.script ? ['--import', 'tsx', job.script]
    : ['--import', 'tsx', '--test', '--test-concurrency=1', `--test-timeout=${job.testMs ?? 60000}`, ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), ...job.files];
  const before = sample('job-start', { id: job.id, availableGiB });
  const child = spawn(node, argv, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  sample('child-start', { id: job.id, childPid: child.pid });
  let stdout = '', stderr = '', timedOut = false, force;
  child.stdout.on('data', data => { stdout += data; }); child.stderr.on('data', data => { stderr += data; });
  const heartbeat = setInterval(() => sample('job-running', { id: job.id, childPid: child.pid }), 1000);
  const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGTERM'); } catch {} force = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000); }, job.parentMs ?? 140000);
  const status = await new Promise(resolve => { child.once('error', error => resolve({ exit: null, signal: null, error: error.message })); child.once('close', (exit, signal) => resolve({ exit, signal, error: null })); });
  clearInterval(heartbeat); clearTimeout(timer); clearTimeout(force);
  const after = sample('job-end', { id: job.id, ...status });
  const pass = Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
  const result = { ...job, ...status, argv, env, candidate, childPid: child.pid, timedOut, pass, fail, wallMs: after.wallMs - before.wallMs,
    monotonicMs: after.monotonicMs - before.monotonicMs, ok: status.exit === 0 && !status.signal && !status.error && !timedOut && !fail && (job.expected === null || pass === job.expected) };
  fs.writeFileSync(path.join(directory, 'stdout.log'), stdout); fs.writeFileSync(path.join(directory, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(directory, 'result.json'), JSON.stringify(result, null, 2));
  results.push(result); fs.writeFileSync(path.join(runRoot, 'progress.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ id: job.id, pass, fail, exit: status.exit, ok: result.ok }));
  if (!result.ok) break;
}
const end = sample('runner-end');
fs.writeFileSync(path.join(runRoot, 'power-after.json'), JSON.stringify(power(), null, 2));
const powerLog = capture('/usr/bin/pmset', ['-g', 'log']);
const localStamp = value => new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
fs.writeFileSync(path.join(runRoot, 'power-window.json'), JSON.stringify({ start: start.wall, end: end.wall,
  lines: powerLog.stdout.split('\n').filter(line => line.slice(0, 19) >= localStamp(start.wall) && line.slice(0, 19) <= localStamp(end.wall)) }, null, 2));
const inputDrift = drift();
const result = { candidate, results, inputDrift, start, end, selectedJobsPass: results.length === selectedJobs.length && results.every(row => row.ok) && !inputDrift.length,
  goalMutated: false, parentAcceptance: 0, wholeClausePass: false };
fs.writeFileSync(path.join(runRoot, 'results.json'), JSON.stringify(result, null, 2));
process.exitCode = result.selectedJobsPass ? 0 : 1;
