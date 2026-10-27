import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

for (const mode of ['success', 'held-success', 'root-mismatch', 'stale-participant', 'config-failure', 'stop-rejection', 'lost-finish-ack']) {
  test(`actual HTTP/Gateway/PluginRuntime/subprocess ${mode}`, () => {
    const root = path.join(process.env.W8_NATIVE_ARTIFACT, mode); fs.mkdirSync(root, { recursive: true });
    const env = { ...process.env, HOME: path.join(root, 'home'), PILOT_HOME: path.join(root, 'pilot-home'), W8_NATIVE_SCENE: root };
    delete env.NODE_OPTIONS;
    const argv = ['--import', 'tsx', new URL('./W8-native-delete-worker.mjs', import.meta.url).pathname, mode];
    const startedAt = new Date().toISOString();
    const run = spawnSync(process.execPath, argv, { env, encoding: 'utf8', timeout: 40000, maxBuffer: 4 * 1024 ** 2 });
    fs.writeFileSync(path.join(root, 'stdout.log'), run.stdout || ''); fs.writeFileSync(path.join(root, 'stderr.log'), run.stderr || '');
    fs.writeFileSync(path.join(root, 'result.json'), JSON.stringify({ executable: process.execPath, argv,
      env: { HOME: env.HOME, PILOT_HOME: env.PILOT_HOME, W8_NATIVE_SCENE: root }, startedAt,
      endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null }, null, 2));
    assert.equal(run.status, 0, run.stdout + run.stderr); assert.equal(run.signal, null); assert.equal(run.error, undefined);
  });
}
