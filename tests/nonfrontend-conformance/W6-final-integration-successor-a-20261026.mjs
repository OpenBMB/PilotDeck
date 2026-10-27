import assert from 'node:assert/strict';
import fs from './W6-archive-inputs-20261026.mjs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const successorB = process.argv.includes('--successor-b');
const frozenRoot = `${artifacts}/W6/remediation/final-integration-successor-${successorB ? 'b' : 'a'}-20261026`;
const isolatedProfile = process.argv.includes('--isolated-profile');
const shortProfile = process.argv.includes('--short-profile');
const canonicalProfile = process.argv.includes('--canonical-profile');
const attempt = process.argv.find(arg => arg.startsWith('--attempt='))?.slice('--attempt='.length);
if (attempt) assert.match(attempt, /^[a-z0-9-]+$/);
const resumeFrom = process.argv.find(arg => arg.startsWith('--resume-from='))?.slice('--resume-from='.length);
const root = successorB ? (process.argv.includes('--run') ? path.join(frozenRoot, attempt ? `canonical-profile-${attempt}` : 'canonical-profile') : frozenRoot)
  : canonicalProfile ? path.join(frozenRoot, 'canonical-short-profile-v4') : shortProfile ? path.join(frozenRoot, 'short-profile-v3')
  : isolatedProfile ? path.join(frozenRoot, 'isolated-profile-v2') : frozenRoot;
const candidate = path.join(frozenRoot, 'PilotDeck');
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const roots = {
  c4: `${artifacts}/W6/remediation/c4-restoration-boundaries-20261026/PilotDeck`,
  cron: `${artifacts}/W5/cron-run-event-projection-repair-20261026-c/candidate`,
  ao: `${artifacts}/W5/ao-durable-phase-session-repair-20261026-c/candidate`,
  web: `${artifacts}/W8/remediation/discovery-owner-web-20261026-d/PilotDeck`,
  uni: `${artifacts}/W8/remediation/uni-successor-d/PilotDeck`,
  cache: `${artifacts}/W8/remediation/cache-fixed-c/PilotDeck`,
  supervisor: `${artifacts}/W8/remediation/u1-wait-f/PilotDeck`,
  reviewer: `${artifacts}/W5/c4-current-integration-independent-20261026/boundaries/PilotDeck`,
};
const base = JSON.parse(fs.readFileSync(successorB
  ? `${artifacts}/W6/remediation/final-integration-successor-a-20261026/inputs.json`
  : path.join(roots.c4, '../inputs.json')));
function diskGate() {
  const stat = fs.statfsSync(path.dirname(root));
  const availableGiB = Number(stat.bavail) * Number(stat.bsize) / 1024 ** 3;
  assert.ok(availableGiB >= 10, `10 GiB gate: ${availableGiB}`);
  return availableGiB;
}
const scene = 'tests/nonfrontend-conformance/';
const production = [
  ['cron', 'src/cron/storage/CronEntitySource.ts'],
  ['cron', 'src/cron/storage/CronTaskStore.ts'],
  ['cron', 'src/cron/storage/JsonlSource.ts'],
  ['cron', 'src/cli/createLocalGateway.ts'],
  ['ao', 'src/always-on/storage/AlwaysOnEntitySource.ts'],
  ['ao', 'src/always-on/protocol/phaseSessionKey.ts'],
  ['ao', 'src/always-on/runtime/DiscoveryFire.ts'],
  ['web', 'ui/server/discovery-plans.js'],
  ['uni', 'apps/desktop/src/main.ts'],
  ['cache', 'ui/server/pilotdeck-bridge.js'],
];
const testInputs = [
  ['reviewer', `${scene}W5-c4-current-integration-20261026.spec.mjs`],
  ['supervisor', `${scene}W8-native-delete-split.spec.mjs`],
  ['cron', `${scene}W5-cron-run-event-wire-repair-20261026.spec.ts`],
  ['cron', `${scene}W5-cron-producer-event-query-20261026.spec.ts`],
  ['cron', `${scene}W5-cron-run-event-projection-20261026.spec.ts`],
  ['ao', `${scene}W5-gateway-ao-phase-cold-identity-20261026.spec.ts`],
  ['ao', `${scene}W5-ao-phase-session-mapping-20261026.spec.ts`],
  ['web', `${scene}W8-discovery-owner-web-20261026.spec.ts`],
  ['uni', `${scene}W8-uni05-desktop.spec.mjs`],
  ['uni', `${scene}W8-uni05-ipc-worker.mjs`],
  ['uni', `${scene}W8-uni07-outbox.spec.mjs`],
  ['cache', `${scene}W8-uni07-transcript-cache.spec.mjs`],
];
const jobs = [
  { id: 'c4-boundaries', files: [`${scene}W6-c4-cancelled-restoration.spec.mjs`, `${scene}W5-c4-current-integration-20261026.spec.mjs`], expected: 4 },
  ...['authority', 'sdk-rebuild-clear', 'custom-entry', 'sdk-cleanup-failure', 'active-tool', 'active-mcp'].map(mode => ({
    id: `native-${mode}`, files: [`${scene}W6-native-owner.spec.mjs`], expected: 1,
    pattern: mode === 'authority' ? 'actual second Gateway' : `owner ${mode}$`,
  })),
  ...['held-success', 'cancelled', 'cancelled-rebuild-failure', 'config-failure'].map(mode => ({
    id: `web-${mode}`, files: [`${scene}W8-native-delete-split.spec.mjs`], expected: 1,
    pattern: `OS process ${mode}$`, env: { W8_SPLIT_UNIFIED: '1' }, sceneTimeoutMs: 60000,
  })),
  { id: 'cron-producer-wire', files: [`${scene}W5-cron-run-event-wire-repair-20261026.spec.ts`], expected: 2 },
  { id: 'cron-source-gaps', files: [`${scene}W5-cron-run-event-projection-20261026.spec.ts`], expected: 1 },
  { id: 'ao-producer-cold', files: [`${scene}W5-gateway-ao-phase-cold-identity-20261026.spec.ts`], expected: 1 },
  { id: 'ao-mapping', files: [`${scene}W5-ao-phase-session-mapping-20261026.spec.ts`], expected: 1 },
  { id: 'projects-http', files: [`${scene}W8-discovery-owner-web-20261026.spec.ts`], expected: 4,
    pattern: 'HTTP (success retains other|error retains target|throw retains none|archive retains other)' },
  { id: 'uni-desktop-outbox', files: [`${scene}W8-uni05-desktop.spec.mjs`, `${scene}W8-uni07-outbox.spec.mjs`], expected: 4 },
  { id: 'uni-transcript-cache', files: [`${scene}W8-uni07-transcript-cache.spec.mjs`], expected: 10 },
  { id: 'focused-types', script: `${scene}W6-plugin-deletion-types.mjs`, expected: null },
];

if (!process.argv.includes('--run')) {
  const availableGiB = diskGate();
  assert.equal(fs.existsSync(root), false, 'Never overwrite an existing candidate');
  fs.mkdirSync(candidate, { recursive: true });
  const inputs = new Map(), overlays = [];
  function copy(file, selectedRoot, owner, kind) {
    const original = path.join(selectedRoot, file), selected = path.join(candidate, file);
    assert.ok(fs.statSync(original).isFile(), original);
    const previous = inputs.get(file);
    fs.mkdirSync(path.dirname(selected), { recursive: true });
    fs.copyFileSync(original, selected);
    assert.ok(fs.readFileSync(original).equals(fs.readFileSync(selected)), file);
    const entry = { file, original, copy: selected, owner, kind, bytes: fs.statSync(selected).size,
      replacedOriginal: previous?.original ?? null,
      differsFromBase: previous ? !fs.readFileSync(previous.original).equals(fs.readFileSync(original)) : null };
    inputs.set(file, entry); if (previous || kind !== 'base') overlays.push(entry);
  }
  for (const entry of base.inputs) copy(entry.file, successorB ? base.candidate : roots.c4, successorB ? 'successor-a' : 'c4', 'base');
  if (successorB) {
    const source = fileURLToPath(new URL('../..', import.meta.url));
    for (const file of ['src/extension/plugins/runtime/PluginRuntime.ts', 'src/cli/ProjectRuntimeRegistry.ts']) {
      copy(file, source, 'W6-metadata-observation-repair', 'production');
    }
  } else {
    for (const [owner, file] of production) copy(file, roots[owner], owner, 'production');
    for (const [owner, file] of testInputs) copy(file, roots[owner], owner, 'test-only');
  }
  for (const [file, target] of Object.entries(base.dependencies)) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
    fs.symlinkSync(target, path.join(candidate, file));
  }
  const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, PILOTDECK_TELEMETRY_DISABLED: '1',
    NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
  fs.copyFileSync(fileURLToPath(import.meta.url), path.join(root, 'runner.mjs'));
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, roots, inputs: [...inputs.values()], overlays,
    production, testInputs, dependencies: base.dependencies, externalMutableDependencies: true, executable, env, jobs,
    availableGiB, gateGiB: 10, sceneTimeoutMs: 60000, parentTimeoutMs: 140000,
    profile: 'macOS same-host/user private-home native Gateway/auth WS/native stores;controlled providers;AST desktop',
    goalMutated: false, wholeFacetPass: false, parentAcceptance: 0 }, null, 2));
  console.log(JSON.stringify({ frozen: candidate, inputs: inputs.size, production: production.length, availableGiB }));
  process.exit(0);
}

const manifest = JSON.parse(fs.readFileSync(path.join(frozenRoot, 'inputs.json')));
if (isolatedProfile || shortProfile || canonicalProfile || successorB) {
  assert.equal(fs.existsSync(root), false, 'Never overwrite profile evidence');
  fs.mkdirSync(root);
  manifest.jobs = [
    { id: 'c4-boundaries', files: [`${scene}W6-c4-cancelled-restoration.spec.mjs`], expected: 2 },
    { id: 'c4-failure-supplement', files: [`${scene}W5-c4-current-integration-20261026.spec.mjs`], expected: 2 },
    ...manifest.jobs.slice(1),
  ];
  if (shortProfile || canonicalProfile) manifest.jobs = manifest.jobs.slice(manifest.jobs.findIndex(job => job.id === 'native-active-tool'));
  if (resumeFrom) {
    const index = manifest.jobs.findIndex(job => job.id === resumeFrom);
    assert.ok(index >= 0, 'Unknown resume job'); manifest.jobs = manifest.jobs.slice(index);
  }
  fs.copyFileSync(fileURLToPath(import.meta.url), path.join(root, 'runner.mjs'));
  fs.writeFileSync(path.join(root, 'execution-profile.json'), JSON.stringify({ candidate,
    inputManifest: path.join(frozenRoot, 'inputs.json'), jobs: manifest.jobs,
    correction: successorB ? 'Successor B adds metadata-only observation repair. All planned jobs execute on exact B with isolated files and canonical short scene paths.'
      : canonicalProfile ? 'Canonical /private/tmp/pd-fia4 scene paths replace macOS /tmp symlink alias refused by original participant. Continue remaining jobs; candidate bytes unchanged.'
      : shortProfile ? 'Continue only remaining jobs using short /tmp/pd-fia3 scene paths; prior active-tool setup failed with ENAMETOOLONG before intended effect. Candidate bytes unchanged.'
      : 'Separate C4 files use separate HOME because cleanup refusal intentionally retains durable authority fence. No candidate bytes changed.',
    historicalFailure: path.join(frozenRoot, 'results.json'), parentTimeoutMs: 140000, sceneTimeoutMs: 60000 }, null, 2));
}
assert.equal(fs.existsSync(path.join(root, 'results.json')), false, 'Do not overwrite run evidence');
const drift = () => manifest.inputs.filter(e => !fs.readFileSync(e.original).equals(fs.readFileSync(e.copy))).map(e => e.file);
assert.deepEqual(drift(), []);
const capture = (command, argv) => {
  const run = spawnSync(command, argv, { encoding: 'utf8', maxBuffer: 64 * 1024 ** 2,
    env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' } });
  return { command, argv, exit: run.status, signal: run.signal, error: run.error?.message ?? null, stdout: run.stdout, stderr: run.stderr };
};
const sample = (event, extra = {}) => {
  const row = { event, wall: new Date().toISOString(), wallMs: Date.now(), monotonicMs: performance.now(), pid: process.pid, ...extra };
  fs.appendFileSync(path.join(root, 'monotonic.jsonl'), JSON.stringify(row) + '\n');
  return row;
};
const started = sample('runner-start', { ppid: process.ppid });
fs.writeFileSync(path.join(root, 'power-before.json'), JSON.stringify({
  battery: capture('/usr/bin/pmset', ['-g', 'batt']), assertions: capture('/usr/bin/pmset', ['-g', 'assertions']),
  lid: capture('/usr/sbin/ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4']),
  processes: capture('/bin/ps', ['-axo', 'pid,ppid,command']),
}, null, 2));
const results = [];
for (const job of manifest.jobs) {
  const availableGiB = diskGate();
  const jobRoot = path.join(root, 'runs', job.id);
  fs.mkdirSync(jobRoot, { recursive: true });
  const dataRoot = successorB ? path.join(attempt ? `/private/tmp/pd-fib-${attempt}` : '/private/tmp/pd-fib', job.id)
    : canonicalProfile ? path.join('/private/tmp/pd-fia4', job.id) : shortProfile ? path.join('/tmp/pd-fia3', job.id) : jobRoot;
  if (shortProfile || canonicalProfile || successorB) assert.equal(fs.existsSync(dataRoot), false, 'Never reuse scene state');
  const env = { ...manifest.env, HOME: path.join(dataRoot, 'home'), PILOT_HOME: path.join(dataRoot, 'pilot-home'),
    TMPDIR: path.join(dataRoot, 'tmp'), W6_OWNER_ARTIFACT: path.join(dataRoot, 'scenes'),
    W5_ARTIFACT_ROOT: path.join(dataRoot, 'scenes'), W8_NATIVE_ARTIFACT: path.join(dataRoot, 'scenes'),
    W8_DISCOVERY_ARTIFACT: path.join(dataRoot, 'scenes'), W8_UNI_ARTIFACT: path.join(dataRoot, 'scenes'),
    W8_CACHE_ARTIFACT: path.join(dataRoot, 'scenes'), ...job.env };
  if (job.id === 'projects-http') env.W8_DISCOVERY_ARTIFACT = dataRoot;
  if (job.id === 'uni-desktop-outbox') env.W8_UNI_ARTIFACT = dataRoot;
  if (job.id === 'uni-transcript-cache') env.W8_CACHE_ARTIFACT = dataRoot;
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W6_OWNER_ARTIFACT']) fs.mkdirSync(env[key], { recursive: true });
  const argv = job.script ? ['--import', 'tsx', job.script] : ['--import', 'tsx', '--test', '--test-concurrency=1',
    '--test-timeout=120000', ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), ...job.files];
  const before = sample('job-start', { id: job.id, availableGiB });
  const child = spawn(executable, argv, { cwd: candidate, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  sample('child-start', { id: job.id, childPid: child.pid });
  let stdout = '', stderr = '', timedOut = false;
  const out = fs.createWriteStream(path.join(jobRoot, 'stdout.log')), err = fs.createWriteStream(path.join(jobRoot, 'stderr.log'));
  child.stdout.on('data', chunk => { stdout += chunk; out.write(chunk); });
  child.stderr.on('data', chunk => { stderr += chunk; err.write(chunk); });
  const heartbeat = setInterval(() => sample('job-running', { id: job.id, childPid: child.pid }), 1000);
  let force;
  const timer = setTimeout(() => {
    timedOut = true; sample('parent-timeout', { id: job.id, childPid: child.pid });
    try { process.kill(-child.pid, 'SIGTERM'); } catch {}
    force = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000);
  }, 140000);
  const run = await new Promise(resolve => {
    child.once('error', error => resolve({ exit: null, signal: null, error: error.message }));
    child.once('close', (exit, signal) => resolve({ exit, signal, error: null }));
  });
  clearTimeout(timer); clearTimeout(force); clearInterval(heartbeat);
  await Promise.all([new Promise(done => out.end(done)), new Promise(done => err.end(done))]);
  const after = sample('job-end', { id: job.id, childPid: child.pid, ...run, timedOut });
  const pass = job.expected === null ? null : Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0);
  const fail = Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0);
  const record = { ...job, executable, argv, cwd: candidate, env, childPid: child.pid, availableGiB,
    startedAt: before.wall, endedAt: after.wall, wallMs: after.wallMs - before.wallMs,
    monotonicMs: after.monotonicMs - before.monotonicMs, ...run, timedOut, pass, fail,
    ok: run.exit === 0 && run.signal === null && !run.error && !timedOut && (pass === job.expected) && fail === 0 };
  fs.writeFileSync(path.join(jobRoot, 'result.json'), JSON.stringify(record, null, 2));
  if (shortProfile || canonicalProfile || successorB) fs.cpSync(dataRoot, path.join(jobRoot, 'retained-data'), { recursive: true });
  results.push(record); console.log(JSON.stringify({ id: job.id, pass, fail, exit: run.exit, signal: run.signal, timedOut, ok: record.ok }));
  fs.writeFileSync(path.join(root, 'progress.json'), JSON.stringify(results, null, 2));
  if (!record.ok) break;
}
const ended = sample('runner-end');
fs.writeFileSync(path.join(root, 'power-after.json'), JSON.stringify({
  battery: capture('/usr/bin/pmset', ['-g', 'batt']), assertions: capture('/usr/bin/pmset', ['-g', 'assertions']),
  processes: capture('/bin/ps', ['-axo', 'pid,ppid,command']),
}, null, 2));
const powerLog = capture('/usr/bin/pmset', ['-g', 'log']);
const localStamp = date => new Date(date).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
const first = localStamp(started.wall), last = localStamp(ended.wall);
fs.writeFileSync(path.join(root, 'power-window.json'), JSON.stringify({ first, last, exit: powerLog.exit,
  lines: powerLog.stdout.split('\n').filter(line => line.slice(0, 19) >= first && line.slice(0, 19) <= last), stderr: powerLog.stderr }, null, 2));
const inputDrift = drift();
const result = { candidate, started, ended, results, inputDrift,
  completedJobs: results.length, plannedJobs: manifest.jobs.length,
  selectedJobsPass: results.length === manifest.jobs.length && results.every(row => row.ok) && inputDrift.length === 0,
  wholeFacetPass: false, parentAcceptance: 0, goalMutated: false, independentIntegratedReview: 'pending' };
fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));
process.exitCode = result.selectedJobsPass ? 0 : 1;
