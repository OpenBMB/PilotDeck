import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const worker = new URL('./W5-plugin-disk-reopen-20261029-worker.mjs', import.meta.url);
function start(mode, root) {
  const child = fork(worker, [mode, root], {execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
  let stdout = '', stderr = '';
  const messages = [];
  const waiting = [];
  child.stdout.on('data', value => { stdout += value; });
  child.stderr.on('data', value => { stderr += value; });
  child.on('message', value => {
    const index = waiting.findIndex(entry => entry.type === value.type);
    if (index < 0) messages.push(value);
    else waiting.splice(index, 1)[0].resolve(value);
  });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (waiting.length) waiting.splice(0).forEach(entry => entry.reject(new Error(stderr || 'Worker ended before response')));
      resolve({code, signal, pid: child.pid, stdout, stderr});
    });
  });
  return {child, exit, message(type) {
    const index = messages.findIndex(entry => entry.type === type);
    if (index >= 0) return Promise.resolve(messages.splice(index, 1)[0]);
    return new Promise((resolve, reject) => waiting.push({type, resolve, reject}));
  }};
}

async function disk(file) {
  return {bytes: (await fs.readFile(file)).toString('base64'),
    mtimeNs: String((await fs.stat(file, {bigint: true})).mtimeNs)};
}

test('W5 native PluginRuntime cold disk reopen reloads current inputs without restoring old generation or leases', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, 'plugin-disk-reopen-'));
  const plugin = path.join(root, 'project', '.pilotdeck', 'plugins', 'native');
  const manifest = path.join(plugin, 'plugin.json');
  const command = path.join(plugin, 'commands', 'local.md');
  await fs.mkdir(path.dirname(command), {recursive: true});
  await fs.writeFile(manifest, JSON.stringify({name: 'native', version: 'package-v1'}));
  await fs.writeFile(command, '---\ndescription: Original command\n---\nOriginal command body');
  const children = [];
  const observations = {parentPid: process.pid, workers: []};
  try {
    const old = start('old', root);
    children.push(old);
    const held = await old.message('held');
    assert.equal(held.observation.held.drained, false);
    assert.equal(held.observation.held.generation, 2);
    old.child.send({type: 'release'});
    const oldDone = await old.message('complete');
    const oldExit = await old.exit;
    assert.deepEqual([oldExit.code, oldExit.signal], [0, null], oldExit.stderr);
    observations.workers.push({mode: 'old', exit: oldExit, observation: oldDone.observation});
    const invalidBefore = {manifest: await disk(manifest), command: await disk(command)};
    const malformed = start('malformed', root);
    children.push(malformed);
    const invalidDone = await malformed.message('complete');
    const invalidExit = await malformed.exit;
    assert.deepEqual([invalidExit.code, invalidExit.signal], [0, null], invalidExit.stderr);
    assert.deepEqual({manifest: await disk(manifest), command: await disk(command)}, invalidBefore);
    observations.workers.push({mode: 'malformed', exit: invalidExit, observation: invalidDone.observation,
      sourceBytesAndNsMtimePreserved: true});
    await fs.writeFile(manifest, JSON.stringify({name: 'native', version: 'package-v3'}));
    await fs.writeFile(command, '---\ndescription: Cold corrected\n---\nCold corrected body');
    const correctedBefore = {manifest: await disk(manifest), command: await disk(command)};
    const corrected = start('corrected', root);
    children.push(corrected);
    const correctedDone = await corrected.message('complete');
    const correctedExit = await corrected.exit;
    assert.deepEqual([correctedExit.code, correctedExit.signal], [0, null], correctedExit.stderr);
    assert.deepEqual({manifest: await disk(manifest), command: await disk(command)}, correctedBefore);
    observations.workers.push({mode: 'corrected', exit: correctedExit, observation: correctedDone.observation,
      sourceBytesAndNsMtimePreserved: true});
    assert.equal(new Set([process.pid, ...observations.workers.map(entry => entry.exit.pid)]).size, 4);
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
  } finally {
    for (const {child} of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await Promise.allSettled(children.map(child => child.exit));
  }
});
