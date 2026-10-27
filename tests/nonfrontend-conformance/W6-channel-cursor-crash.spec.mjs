import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';

const workerUrl = new URL('./W6-channel-cursor-crash-worker.mjs', import.meta.url);

function startWorker(mode, path) {
  const child = fork(workerUrl, [mode, path], { execArgv: ['--import', 'tsx'],
    env: { ...process.env, NODE_OPTIONS: '' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const exit = once(child, 'exit').then(([code, signal]) => ({ code, signal, stderr }));
  const message = new Promise((resolve, reject) => {
    child.once('message', resolve);
    child.once('error', reject);
    child.once('exit', (code, signal) => reject(new Error(`Worker exited before message: ${code}/${signal}; ${stderr}`)));
  });
  return { child, exit, message };
}

test('W6 SIGKILL preserves Weixin poll progress before admission and a separate process restores it', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'channel-cursor-crash-'));
  const credentialsPath = join(root, 'credentials.json');
  const requests = [];
  let secondEntered;
  const secondPoll = new Promise(resolve => { secondEntered = resolve; });
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    assert.equal(request.url, '/ilink/bot/getupdates');
    requests.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if (requests.length === 1) {
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ret: 0,
        get_updates_buf: 'after-process-polled-message', msgs: [{ message_type: 1, from_user_id: 'original-user',
          context_token: 'original-context', message_id: 'original-message' }] }));
    } else if (requests.length === 2) {
      secondEntered();
    } else {
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ret: 0,
        get_updates_buf: 'after-process-polled-message', msgs: [] }));
    }
  });
  const workers = [];
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  try {
    await writeFile(credentialsPath, JSON.stringify({ baseUrl: `http://127.0.0.1:${receiver.address().port}`,
      botToken: 'local-fixture-only', accountId: 'local-account', cursor: 'before-process-polled-message' }));
    const first = startWorker('hold', credentialsPath); workers.push(first);
    assert.deepEqual(await first.message, { type: 'extraction-held', submissions: 0 });
    await secondPoll;
    const beforeKill = await readFile(credentialsPath, 'utf8');
    assert.equal(JSON.parse(beforeKill).cursor, 'after-process-polled-message');
    assert.equal(first.child.kill('SIGKILL'), true);
    const killed = await first.exit;
    assert.deepEqual({ code: killed.code, signal: killed.signal }, { code: null, signal: 'SIGKILL' });
    assert.equal(await readFile(credentialsPath, 'utf8'), beforeKill);
    const restarted = startWorker('restore', credentialsPath); workers.push(restarted);
    assert.notEqual(restarted.child.pid, first.child.pid);
    assert.deepEqual(await restarted.message, { type: 'restored', cursor: 'after-process-polled-message' });
    const restored = await restarted.exit;
    assert.deepEqual({ code: restored.code, signal: restored.signal }, { code: 0, signal: null });
    assert.deepEqual(requests.map(row => row.get_updates_buf),
      ['before-process-polled-message', 'after-process-polled-message', 'after-process-polled-message']);
    console.log('W6_CHANNEL_CURSOR_CRASH ' + JSON.stringify({ exitSignal: killed.signal,
      requestCursors: requests.map(row => row.get_updates_buf), beforeKillSubmissions: 0,
      extractionHeldAtKill: true, persistedAcrossKill: true, separateProcess: true,
      boundary: 'Native channel polling and installed ILinkClient over controlled HTTP. Actual process SIGKILL, not OS crash/fsync. Original extraction seam is held; no Session commit or actual platform replay/retention/dedup contract exercised.' }));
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
