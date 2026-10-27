import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';

const workerUrl = new URL('./W6-telemetry-crash-worker.mjs', import.meta.url);

function startWorker(mode, queueFilePath, baseUrl) {
  const child = fork(workerUrl, [mode, queueFilePath, baseUrl], {
    execArgv: ['--import', 'tsx'], env: { ...process.env, NODE_OPTIONS: '' },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const exit = once(child, 'exit').then(([code, signal]) => ({ code, signal, stderr }));
  const settled = new Promise((resolve, reject) => {
    child.once('message', message => {
      if (message?.type === 'settled') resolve(message);
      else reject(new Error('Unexpected worker message'));
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => { reject(new Error(`Worker exited before receipt: ${code}/${signal}`)); });
  });
  return { child, settled, exit };
}

async function finish(worker, crash) {
  if (crash) worker.child.kill('SIGKILL');
  else worker.child.send('shutdown');
  const result = await worker.exit;
  assert.deepEqual({ code: result.code, signal: result.signal }, crash
    ? { code: null, signal: 'SIGKILL' } : { code: 0, signal: null });
  return result;
}

test('W6 telemetry SIGKILL before shutdown loses a newly queued memory-only event', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'telemetry-crash-new-'));
  const path = join(root, 'queue.jsonl');
  const workers = [];
  try {
    const first = startWorker('enqueue', path, 'http://127.0.0.1:1'); workers.push(first);
    const queued = await first.settled;
    assert.equal(queued.after.queued, 1);
    assert.equal(queued.after.queueDepth, 1);
    assert.equal(queued.after.sent, 0);
    await assert.rejects(readFile(path), { code: 'ENOENT' });
    const killed = await finish(first, true);
    const restarted = startWorker('flush', path, 'http://127.0.0.1:1'); workers.push(restarted);
    const cold = await restarted.settled;
    assert.equal(cold.before.queueDepth, 0);
    assert.equal(cold.after.sent, 0);
    await finish(restarted, false);
    console.log('W6_TELEMETRY_CRASH ' + JSON.stringify({ scene: 'unsaved-enqueue', queuedBeforeKill: queued.after.queueDepth,
      exitSignal: killed.signal, coldQueueDepth: cold.before.queueDepth, coldSent: cold.after.sent,
      observed: 'New event is memory-only and absent after process SIGKILL before shutdown.' }));
  } finally {
    for (const worker of workers) {
      if (worker.child.exitCode === null && worker.child.signalCode === null) worker.child.kill('SIGKILL');
      await worker.exit;
    }
    await rm(root, { recursive: true, force: true });
  }
});

test('W6 telemetry SIGKILL after restored send repeats the same event on the next cold start', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'telemetry-crash-restored-'));
  const path = join(root, 'queue.jsonl');
  const event = { schemaVersion: 'analytics.v2', eventId: 'saved-before-crash', eventName: 'feature_used',
    occurredAt: '2026-10-24T00:00:00.000Z', installationId: 'fixture', instanceId: 'W6',
    deploymentMode: 'source', commitHash: 'fixture', appVersion: 'fixture', platform: process.platform,
    properties: { marker: 'restored-original' } };
  const saved = JSON.stringify({ event, attempts: 0 }) + '\n';
  const requests = [];
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    requests.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    response.writeHead(204).end();
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${receiver.address().port}`;
  const workers = [];
  try {
    await writeFile(path, saved);
    const first = startWorker('flush', path, baseUrl); workers.push(first);
    const sent = await first.settled;
    assert.equal(sent.before.queueDepth, 1);
    assert.equal(sent.after.sent, 1);
    assert.equal(sent.after.queueDepth, 0);
    assert.equal(await readFile(path, 'utf8'), saved);
    assert.deepEqual(requests, [[event]]);
    const killed = await finish(first, true);
    const restarted = startWorker('flush', path, baseUrl); workers.push(restarted);
    const cold = await restarted.settled;
    assert.equal(cold.before.queueDepth, 1);
    assert.equal(cold.after.sent, 1);
    assert.deepEqual(requests, [[event], [event]]);
    await finish(restarted, false);
    await assert.rejects(readFile(path), { code: 'ENOENT' });
    console.log('W6_TELEMETRY_CRASH ' + JSON.stringify({ scene: 'restored-send', exitSignal: killed.signal,
      sentBeforeKill: sent.after.sent, staleFileRetained: true, coldQueueDepth: cold.before.queueDepth,
      receiverRequests: requests.length, eventIds: requests.map(batch => batch[0].eventId),
      receiverDeduplication: false,
      observed: 'Successful restored send leaves the old file until shutdown; next process sends the exact event again.' }));
  } finally {
    for (const worker of workers) {
      if (worker.child.exitCode === null && worker.child.signalCode === null) worker.child.kill('SIGKILL');
      await worker.exit;
    }
    receiver.closeAllConnections();
    await new Promise(resolve => receiver.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
