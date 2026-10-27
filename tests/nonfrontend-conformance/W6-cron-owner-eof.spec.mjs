import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import net from 'node:net';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { sendCronDaemonRequest } from '../../ui/server/services/cron-daemon-owner.js';

test('cron request settles within its timeout when local peer closes before a complete response', async () => {
  const root = process.env.W6_ARTIFACT_ROOT;
  assert.ok(root, 'W6 artifact root required');
  const config = await mkdtemp(join(root, 'ipc-'));
  const socketPath = join(config, 'cron-daemon.sock');
  const previous = process.env.PILOTDECK_CONFIG_DIR;
  process.env.PILOTDECK_CONFIG_DIR = config;
  const sockets = new Set();
  let closed;
  const peerClosed = new Promise(resolve => { closed = resolve; });
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.once('close', () => { sockets.delete(socket); closed(); });
    socket.once('data', () => socket.end());
  });
  server.listen(socketPath);
  await once(server, 'listening');
  try {
    let outcome = 'pending';
    void sendCronDaemonRequest({ type: 'ping' }).then(
      () => { outcome = 'resolved'; },
      () => { outcome = 'rejected'; },
    );
    await peerClosed;
    await delay(1100);
    assert.equal(outcome, 'rejected', 'EOF must settle the request; socket timeout cannot fire after destruction');
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    if (previous === undefined) delete process.env.PILOTDECK_CONFIG_DIR;
    else process.env.PILOTDECK_CONFIG_DIR = previous;
  }
});
