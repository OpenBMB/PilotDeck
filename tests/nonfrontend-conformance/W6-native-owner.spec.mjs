import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import test from 'node:test';

const artifact = process.env.W6_OWNER_ARTIFACT;
function worker(root, mode) {
  fs.mkdirSync(root, { recursive: true });
  const child = fork(new URL('./W6-native-owner-worker.mjs', import.meta.url), [mode], {
    execArgv: ['--import', 'tsx'], env: { ...process.env, HOME: path.join(root, 'home'), W6_OWNER_SCENE: root },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  child.stdout.pipe(fs.createWriteStream(path.join(root, `${child.pid}.stdout.log`)));
  child.stderr.pipe(fs.createWriteStream(path.join(root, `${child.pid}.stderr.log`)));
  const messages = [];
  child.on('message', value => messages.push(value));
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  return { child, messages, exited, async event(name) {
    for (let i = 0; i < 2000; i++) {
      const found = messages.find(value => value.event === name);
      if (found) return found;
      assert.equal(child.exitCode, null, `Worker exited before ${name}; logs in ${root}`);
      await new Promise(done => setTimeout(done, 10));
    }
    throw Error(`No ${name}; logs in ${root}`);
  } };
}

test('W6 C1 actual second Gateway refuses until original Gateway release', { timeout: 60000, skip: process.env.W6_OWNER_SDK_ONLY === '1' }, async () => {
  const root = path.join(artifact, 'authority');
  const first = worker(root, 'authority');
  const admitted = await first.event('admitted');
  const second = worker(root, 'authority');
  try {
    const refused = await second.event('refused');
    assert.equal(refused.code, 'result_unknown');
    assert.deepEqual(await second.exited, { code: 0, signal: null });
    assert.equal(first.child.exitCode, null);
    first.child.send({ command: 'release' }); await first.event('released');
    assert.deepEqual(await first.exited, { code: 0, signal: null });
    const third = worker(root, 'authority');
    const successor = await third.event('admitted'); assert.notEqual(successor.pid, admitted.pid);
    third.child.send({ command: 'release' }); await third.event('released');
    assert.deepEqual(await third.exited, { code: 0, signal: null });
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({ first: first.messages, second: second.messages, third: third.messages }, null, 2));
  } finally { if (first.child.connected) first.child.send({ command: 'release' }); }
});

for (const mode of ['sdk-held', 'sdk-inflight', 'sdk-conflict', 'sdk-cleanup-failure', 'sdk-rebuild-clear', 'activation', 'sdk-client', 'custom-entry', 'project-refresh',
  'catalog', 'active-tool', 'active-mcp', 'active-router', 'mcp-cleanup-failure']) {
  test(`W6 C2 actual SDK preparation/load owner ${mode}`, { timeout: 60000,
    skip: process.env.W6_OWNER_CASE ? mode !== process.env.W6_OWNER_CASE
      : process.env.W6_OWNER_SDK_ONLY === '1' && !['sdk-held', 'sdk-cleanup-failure'].includes(mode) }, async () => {
    const root = path.join(artifact, mode);
    const run = worker(root, mode);
    const verified = await run.event('verified');
    assert.deepEqual(await run.exited, { code: 0, signal: null });
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(verified, null, 2));
  });
}
