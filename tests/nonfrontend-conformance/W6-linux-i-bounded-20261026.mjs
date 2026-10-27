import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const frozen = path.join(artifacts, 'final-integration-successor-i-20261026');
const manifest = JSON.parse(fs.readFileSync(path.join(frozen, 'inputs.json')));
const id = 'linux-i-bounded-20261026';
const output = path.join(artifacts, id);
const remote = `/data2/liyishan/pilotdeck-nonfrontend-20261022/W6/${id}`;
const remoteNode = '/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node';
const dependencies = '/data2/liyishan/PilotDeck-OpenBMB/node_modules';
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'jinan40'];
function ssh(command, input, timeout = 60000) {
  const result = spawnSync('ssh', [...sshArgs, command], { input, encoding: 'utf8', timeout, maxBuffer: 8 * 1024 ** 2 });
  assert.equal(result.error, undefined); assert.equal(result.signal, null);
  return result;
}
function requireSuccess(result) { assert.equal(result.status, 0, result.stderr); return result.stdout; }
const jobs = [
  { id: 'repair686-original-six', files: ['tests/nonfrontend-conformance/W6-remediation-automation-reentry.spec.ts'],
    pattern: '^(synchronous provider (start|stop) callback|startup rollback refusal survives|original server bootstrap observes)', expected: 6 },
  { id: 'receiver', files: ['tests/nonfrontend-conformance/W6-producer-metadata-receiver-20261026.spec.ts'], expected: 6 },
  { id: 'native-owner-drain', files: ['tests/nonfrontend-conformance/W6-native-owner-drain-gates-20261026.spec.ts'], expected: 2 },
  { id: 'native-lazy-owner', files: ['tests/nonfrontend-conformance/W6-producer-owner-generation-20261026.spec.ts'], expected: 1 },
  { id: 'root-association', files: ['tests/nonfrontend-conformance/W6-root-ownership-successor-20261026.spec.ts',
    'tests/nonfrontend-conformance/W6-remediation-gateway-assembly.spec.ts', 'tests/cli/session-plan-todo-bundle.spec.ts'], expected: 6 },
];
assert.equal(fs.existsSync(output), false);
for (const job of jobs) for (const file of job.files) assert.ok(manifest.inputs.some(entry => entry.file === file));
const bytes = manifest.inputs.map(entry => ({ file: entry.file, bytes: fs.readFileSync(entry.copy).toString('base64') }));
const sourceDrift = manifest.inputs.filter(entry => !fs.readFileSync(entry.copy).equals(fs.readFileSync(entry.original))).map(entry => entry.file);
fs.mkdirSync(output);
const started = { wall: new Date().toISOString(), monotonic: performance.now() };
const setup = `const fs=require('node:fs');const root=${JSON.stringify(remote)};const d=fs.statfsSync('/data2/liyishan');const availableGiB=Number(d.bavail)*Number(d.bsize)/1024**3;if(availableGiB<10)throw Error('10GiB gate');fs.mkdirSync(root);fs.mkdirSync(root+'/PilotDeck');console.log(JSON.stringify({availableGiB,node:process.version,platform:process.platform,arch:process.arch}));`;
const profile = JSON.parse(requireSuccess(ssh(`${quote(remoteNode)} -e ${quote(setup)}`)));
fs.writeFileSync(path.join(output, 'profile.json'), JSON.stringify(profile, null, 2));
const tar = spawn('tar', ['-cf', '-', ...manifest.inputs.map(entry => entry.file)], { cwd: manifest.candidate, stdio: ['ignore', 'pipe', 'pipe'] });
const upload = spawn('ssh', [...sshArgs, `tar -xf - -C ${quote(remote + '/PilotDeck')}`], { stdio: ['pipe', 'pipe', 'pipe'] });
tar.stdout.pipe(upload.stdin);
let transferError = '';
tar.stderr.on('data', data => { transferError += data; }); upload.stderr.on('data', data => { transferError += data; });
const exits = await Promise.all([tar, upload].map(child => new Promise((resolve, reject) => {
  child.on('error', reject); child.on('close', (code, signal) => resolve({ code, signal }));
})));
assert.ok(exits.every(exit => exit.code === 0 && !exit.signal), transferError);
const compare = `const fs=require('node:fs');const path=require('node:path');const rows=JSON.parse(fs.readFileSync(0,'utf8'));const drift=rows.filter(x=>!fs.readFileSync(path.join(${JSON.stringify(remote + '/PilotDeck')},x.file)).equals(Buffer.from(x.bytes,'base64'))).map(x=>x.file);console.log(JSON.stringify({files:rows.length,drift}));process.exitCode=drift.length?1:0;`;
function correspondence() { return JSON.parse(requireSuccess(ssh(`${quote(remoteNode)} -e ${quote(compare)}`, JSON.stringify(bytes)))); }
const before = correspondence();
const link = `require('node:fs').symlinkSync(${JSON.stringify(dependencies)},${JSON.stringify(remote + '/PilotDeck/node_modules')});console.log(JSON.stringify({tsx:require(${JSON.stringify(dependencies + '/tsx/package.json')}).version,typescript:require(${JSON.stringify(dependencies + '/typescript/package.json')}).version}));`;
const dependencyProfile = JSON.parse(requireSuccess(ssh(`${quote(remoteNode)} -e ${quote(link)}`)));
fs.writeFileSync(path.join(output, 'inputs.json'), JSON.stringify({ frozen, candidate: manifest.candidate, remote,
  inputs: manifest.inputs.map(({ file, copy, original, bytes }) => ({ file, copy, original, bytes })),
  sourceDrift, before, dependencies, dependencyProfile, jobs, newOwnerRepairsIncluded: false,
  knownUnresolved: 'I excludes later W1 wrapper/W4 frozen-backend/W5 direct AO readside repairs; original G AO failure retained.',
  goalMutated: false, parentAcceptance: 0 }, null, 2));
const results = [];
for (const job of jobs) {
  const directory = `${remote}/data/${job.id}`;
  const env = { PATH: `${path.dirname(remoteNode)}:/usr/bin:/bin`, HOME: `${directory}/home`, PILOT_HOME: `${directory}/pilot-home`,
    TMPDIR: `${directory}/tmp`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1',
    W6_ARTIFACT_ROOT: directory, W6_OWNER_ARTIFACT: `${directory}/scenes`, W5_ARTIFACT_ROOT: `${directory}/scenes` };
  const argv = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000',
    ...(job.pattern ? [`--test-name-pattern=${job.pattern}`] : []), ...job.files];
  const code = `const fs=require('node:fs'),cp=require('node:child_process');const root=${JSON.stringify(directory)};fs.mkdirSync(root,{recursive:true});const env=${JSON.stringify(env)};for(const key of ['HOME','PILOT_HOME','TMPDIR','W6_OWNER_ARTIFACT'])fs.mkdirSync(env[key],{recursive:true});const r=cp.spawnSync(${JSON.stringify(remoteNode)},${JSON.stringify(argv)},{cwd:${JSON.stringify(remote + '/PilotDeck')},env,encoding:'utf8',timeout:140000,maxBuffer:8*1024**2});fs.writeFileSync(root+'/stdout.log',r.stdout??'');fs.writeFileSync(root+'/stderr.log',r.stderr??'');console.log(JSON.stringify({exit:r.status,signal:r.signal,error:r.error?.code,stdout:r.stdout,stderr:r.stderr}));`;
  const start = performance.now();
  const result = JSON.parse(requireSuccess(ssh(`${quote(remoteNode)} -e ${quote(code)}`, undefined, 150000)));
  const pass = Number(result.stdout?.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(result.stdout?.match(/^# fail (\d+)$/m)?.[1] ?? 0);
  fs.writeFileSync(path.join(output, job.id + '.stdout.log'), result.stdout ?? '');
  fs.writeFileSync(path.join(output, job.id + '.stderr.log'), result.stderr ?? '');
  const row = { id: job.id, exit: result.exit, signal: result.signal, error: result.error, pass, fail,
    expected: job.expected, monotonicMs: performance.now() - start, ok: result.exit === 0 && !result.signal && !result.error && pass === job.expected && fail === 0 };
  results.push(row); fs.writeFileSync(path.join(output, 'progress.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(row));
  if (!row.ok) break;
}
const after = correspondence();
const receipt = { started, ended: new Date().toISOString(), durationMs: performance.now() - started.monotonic,
  remote, profile, dependencyProfile, sourceDrift, before, after, results,
  selectedJobsPass: results.length === jobs.length && results.every(row => row.ok),
  singleRunner: true, newOwnerRepairsIncluded: false, goalMutated: false, wholeClausePass: false, parentAcceptance: 0 };
fs.writeFileSync(path.join(output, 'receipt.json'), JSON.stringify(receipt, null, 2));
process.exitCode = receipt.selectedJobsPass ? 0 : 1;
