import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import test from 'node:test';

const modes = process.env.W8_SPLIT_UNIFIED === '1'
  ? ['held-success', 'cancelled', 'cancelled-rebuild-failure', 'config-failure']
  : process.env.W8_SPLIT_C5 === '1'
  ? ['success', 'held-success', 'root-mismatch', 'stale-participant', 'config-failure', 'stop-rejection', 'lost-finish-ack', 'cancelled', 'cancelled-rebuild-failure']
  : process.env.W8_SPLIT_ALL === '1'
  ? ['success', 'held-success', 'root-mismatch', 'stale-participant', 'config-failure', 'stop-rejection', 'lost-finish-ack']
  : process.env.W8_SPLIT_FAILURES === '1' ? ['stale-participant', 'config-failure', 'stop-rejection']
  : process.env.W8_SPLIT_NEGATIVE === '1' ? ['root-mismatch', 'lost-finish-ack'] : ['success', 'held-success'];
for (const mode of modes) test(`separate Gateway OS process ${mode}`, async () => {
  const root = path.join(process.env.W8_NATIVE_ARTIFACT, mode); fs.mkdirSync(root, { recursive: true });
  const env = { ...process.env, HOME: path.join(root, 'home'), PILOT_HOME: path.join(root, 'pilot-home'), W8_NATIVE_SCENE: root };
  delete env.NODE_OPTIONS;
  const argv = ['--import', 'tsx', new URL('./W8-native-delete-split-worker.mjs', import.meta.url).pathname, mode];
  const startedAt = new Date().toISOString();
  const child = fork(argv[2], [mode], { env, execArgv: argv.slice(0, 2), stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let stdout = '', stderr = '', timedOut = false;
  child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => {
    timedOut = true;
    if (child.connected) child.send({ command: 'cancel-scene', reason: 'Original 60000ms scene bound exceeded' });
  }, 60000);
  const run = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (status, signal) => resolve({ status, signal }));
  }).finally(() => clearTimeout(timer));
  fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(root, 'result.json'), JSON.stringify({ executable: process.execPath, argv,
    env: { HOME: env.HOME, PILOT_HOME: env.PILOT_HOME }, startedAt, endedAt: new Date().toISOString(),
    exit: run.status, signal: run.signal, timedOut, error: timedOut ? 'Original scene bound exceeded' : null }, null, 2));
  assert.equal(timedOut, false, stdout + stderr); assert.equal(run.status, 0, stdout + stderr); assert.equal(run.signal, null);
});
