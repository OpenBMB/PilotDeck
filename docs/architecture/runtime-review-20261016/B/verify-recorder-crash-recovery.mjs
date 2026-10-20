import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const consumed = process.argv.includes('--consumed');
const resubmit = process.argv.includes('--resubmit');
const postResumeQuery = process.argv.includes('--post-resume-query');
const gatewayStart = process.argv.includes('--gateway-start');
if (gatewayStart) assert.ok(postResumeQuery, '--gateway-start requires --post-resume-query');
if (postResumeQuery) assert.ok(resubmit, '--post-resume-query requires --resubmit');
if (resubmit) assert.ok(consumed, '--resubmit requires --consumed');
const projected = consumed || process.argv.includes('--projected');
const report = {pid: process.pid, children: [], cleanup: [],
  boundary: 'supervisor SIGKILL isolated host after two real Bash effects and first native result save, before second save; original-path public Session resume in independent process; surviving stdio/SSH cleanup by supervisor is not product drain; no physical disk failure or owner reconciliation'};
if (projected) report.boundary = report.boundary.replace('first native result save, before second save',
  'both native results and projected receipt saved, next prepare input received before second HTTP');
if (consumed) report.boundary = report.boundary.replace('next prepare input received before second HTTP',
  'second real provider HTTP consumed both successful results and completed; audit buffers its canonical events before sidecar delivery/turn terminal');
if (resubmit) report.boundary += '; explicitly resubmit original task as new turn with exact-command native Bash enabled; not automatic retry of old run';
const root = await mkdtemp(join(tmpdir(), 'b-recorder-crash-supervisor-')); report.root = root;
const children = [];
function start(script, args = [], env = {}, ipc = false) {
  const child = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(new URL(script, import.meta.url)), ...args],
    {stdio: ['ignore', 'ignore', 'pipe', ...(ipc ? ['ipc'] : [])], env: {...process.env, ...env}});
  const row = {child, stderr: ''};
  row.exit = new Promise((resolve, reject) => {
    child.once('error', reject); child.once('exit', (code, signal) => {row.done = {code, signal}; resolve(row.done);});
  });
  child.stderr.on('data', chunk => {row.stderr += chunk;}); children.push(row); return row;
}
function alive(pid) {try {process.kill(pid, 0); return true;} catch (error) {if (error.code === 'ESRCH') return false; throw error;}}
async function stop(row) {
  if (row.done) return;
  row.child.kill('SIGTERM'); const timer = setTimeout(() => row.child.kill('SIGKILL'), 3000);
  try {await row.exit;} finally {clearTimeout(timer);}
}
async function cleanupPid(pid) {
  const wasAlive = alive(pid); const actions = [];
  if (wasAlive) {
    process.kill(pid, 'SIGTERM'); actions.push('SIGTERM');
    for (let attempt = 0; attempt < 30 && alive(pid); attempt++) await new Promise(resolve => setTimeout(resolve, 100));
    if (alive(pid)) {process.kill(pid, 'SIGKILL'); actions.push('SIGKILL');}
    for (let attempt = 0; attempt < 30 && alive(pid); attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  }
  report.cleanup.push({pid, aliveBeforeManualCleanup: wasAlive, actions, aliveAfter: alive(pid)});
}
let failure;
try {
  const worker = start('./verify-recorder-real-stdio.mjs', ['--gateway', '--double-result', '--before-second-save'],
    {B_RECORDER_CRASH_WORKER: '1', B_RECORDER_CRASH_CUT: consumed ? 'consumed' : projected ? 'projected' : 'partial',
      B_RECORDER_ARTIFACT: `recorder-crash-worker-${process.pid}.json`}, true);
  let timer;
  const checkpoint = await new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('crash checkpoint timeout')), 60000);
    worker.child.once('message', resolve); worker.exit.then(() => reject(Error('worker exited before checkpoint')));
  }).finally(() => clearTimeout(timer));
  assert.equal(checkpoint.type, consumed ? 'second-provider-complete-before-stream-delivery' : projected ? 'projected-results-before-next-prepare' : 'second-result-before-save');
  report.cut = checkpoint.type;
  report.checkpoint = JSON.parse(await readFile(checkpoint.checkpointPath, 'utf8'));
  assert.equal(report.checkpoint.pid, worker.child.pid);
  worker.child.kill('SIGKILL'); await worker.exit;
  assert.deepEqual(worker.done, {code: null, signal: 'SIGKILL'});
  const original = report.checkpoint.item;
  report.rawAfterKill = await readFile(original.transcriptPath, 'utf8');
  assert.equal(report.rawAfterKill, original.rawTranscript);
  report.effectsAfterKill = await readFile(join(original.storageConfig.projectRoot, 'effects.log'), 'utf8');
  report.registryAfterKill = await readFile(join(original.storageConfig.projectRoot, 'registry.json'), 'utf8');
  for (const pid of [...original.sidecars.map(row => row.pid), ...report.checkpoint.children.map(row => row.pid)]) await cleanupPid(pid);
  const readerOutput = join(root, 'crash-reader.json');
  const reader = start('./verify-recorder-real-stdio.mjs', ['--reader'], {
    B_RECORDER_STORAGE: JSON.stringify(original.storageConfig), B_RECORDER_GATEWAY_INPUT: JSON.stringify(original.gatewayInput),
    B_RECORDER_LOGS: original.logsRoot, B_RECORDER_READER_OUTPUT: readerOutput});
  await reader.exit; assert.equal(reader.done.code, 0, reader.stderr);
  original.disk = JSON.parse(await readFile(readerOutput, 'utf8'));
  report.rawAfterColdQuery = await readFile(original.transcriptPath, 'utf8');
  report.registryAfterColdQuery = await readFile(join(original.storageConfig.projectRoot, 'registry.json'), 'utf8');
  const sourcePath = join(root, 'source.json'), outputPath = join(root, 'resume.json'), inputPath = join(root, 'input.json');
  await writeFile(sourcePath, JSON.stringify({passed: true, cases: [original]}), {flag: 'wx'});
  await writeFile(inputPath, JSON.stringify({sourcePath, outputPath, storageConfig: original.storageConfig}), {flag: 'wx'});
  const resume = start('./verify-recorder-resume.mjs', ['--same-path', ...(resubmit ? ['--resubmit'] : []), ...(gatewayStart ? ['--gateway-start'] : [])], {B_RECORDER_RESUME_SAME_PATH: inputPath});
  await resume.exit; report.resume = JSON.parse(await readFile(outputPath, 'utf8'));
  assert.equal(resume.done.code, 0, resume.stderr); assert.equal(report.resume.passed, true);
  if (postResumeQuery) {
    const final = report.resume.cases[0];
    const afterOutput = join(root, 'after-resume-reader.json');
    const afterReader = start('./verify-recorder-real-stdio.mjs', ['--reader'], {
      B_RECORDER_STORAGE: JSON.stringify(original.storageConfig), B_RECORDER_GATEWAY_INPUT: JSON.stringify(original.gatewayInput),
      B_RECORDER_LOGS: original.logsRoot, B_RECORDER_READER_OUTPUT: afterOutput});
    await afterReader.exit; assert.equal(afterReader.done.code, 0, afterReader.stderr);
    report.afterResumeQuery = JSON.parse(await readFile(afterOutput, 'utf8'));
    report.rawAfterResumeQuery = await readFile(original.transcriptPath, 'utf8');
    report.effectsAfterResumeQuery = await readFile(join(original.storageConfig.projectRoot, 'effects.log'), 'utf8');
    report.registryAfterResumeQuery = await readFile(join(original.storageConfig.projectRoot, 'registry.json'), 'utf8');
    assert.equal(report.rawAfterResumeQuery, final.finalRaw);
    assert.equal(report.effectsAfterResumeQuery, final.effectsAfter);
    assert.equal(report.registryAfterResumeQuery, gatewayStart ? final.registryAfter : report.registryAfterColdQuery);
    assert.deepEqual(report.afterResumeQuery.cold, original.disk.cold);
    if (gatewayStart) {
      const newOutput = join(root, 'new-run-reader.json');
      const newReader = start('./verify-recorder-real-stdio.mjs', ['--reader'], {
        B_RECORDER_STORAGE: JSON.stringify(original.storageConfig), B_RECORDER_GATEWAY_INPUT: JSON.stringify(final.gatewayInput),
        B_RECORDER_LOGS: join(original.storageConfig.projectRoot, 'resume-logs'), B_RECORDER_READER_OUTPUT: newOutput});
      await newReader.exit; assert.equal(newReader.done.code, 0, newReader.stderr);
      report.newRunColdQuery = JSON.parse(await readFile(newOutput, 'utf8'));
      assert.equal(await readFile(original.transcriptPath, 'utf8'), final.finalRaw);
      assert.equal(await readFile(join(original.storageConfig.projectRoot, 'effects.log'), 'utf8'), final.effectsAfter);
      assert.equal(await readFile(join(original.storageConfig.projectRoot, 'registry.json'), 'utf8'), final.registryAfter);
    }
  }
  report.passed = true;
} catch (error) {failure = error; report.error = {name: error.name, message: error.message, stack: error.stack};}
finally {
  for (const child of children.reverse()) {await stop(child); report.children.push({pid: child.child.pid, ...child.done, stderr: child.stderr});}
  if (report.checkpoint) {
    for (const pid of [...report.checkpoint.item.sidecars.map(row => row.pid), ...report.checkpoint.children.map(row => row.pid)]) {
      if (alive(pid)) await cleanupPid(pid);
    }
    await rm(report.checkpoint.root, {recursive: true, force: true});
  }
  await rm(root, {recursive: true, force: true}); report.cleaned = true;
  await writeFile(new URL('./artifacts/' + (process.env.B_RECORDER_CRASH_ARTIFACT ?? (consumed ? 'recorder-consumed-host-crash.json' : projected ? 'recorder-projected-host-crash.json' : 'recorder-partial-host-crash.json')), import.meta.url), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
}
console.log(JSON.stringify({pid: report.pid, passed: report.passed, worker: report.checkpoint?.pid,
  oldEntries: report.checkpoint?.item.disk?.entries.length, finalEntries: report.resume?.cases[0]?.disk?.entries.length, error: report.error}));
if (failure) throw failure;
