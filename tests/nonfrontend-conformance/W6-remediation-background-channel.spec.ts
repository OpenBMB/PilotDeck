import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { startPilotDeckServer } from '../../src/cli/pilotdeckServer.js';
import type { Gateway } from '../../src/gateway/index.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const rejected of [false, true]) {
  test(`background channel health precedes startup; close drains ${rejected ? 'rejected startup' : 'late handle and stop'}`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT, 'Run through W6 snapshot runner');
    const home = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'background-channel-'));
    const startGate = deferred(), entered = deferred(), stopGate = deferred(), stopping = deferred();
    const original = new Error('selected background startup failure');
    const stops: string[] = [];
    let server: Awaited<ReturnType<typeof startPilotDeckServer>> | undefined;
    let close: Promise<void> | undefined;
    let closeOutcome: Promise<unknown> | undefined;
    try {
      server = await startPilotDeckServer({
        gateway: {} as Gateway, pilotHome: home, port: 0,
        channels: [{ channelKey: 'test', async start() {
          entered.resolve();
          await startGate.promise;
          if (rejected) throw original;
          return { async stop(reason) { stops.push(reason!); stopping.resolve(); await stopGate.promise; } };
        } }],
      });
      await entered.promise;
      const response = await fetch(`${server.url}/health`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true });
      close = server.close();
      closeOutcome = close.then(() => undefined, error => error);
      assert.equal(server.close(), close, 'repeated close shares exact pending settlement');
      let finished = false;
      void closeOutcome.then(() => { finished = true; });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(finished, false, 'close cannot confirm before admitted startup settles');
      await assert.rejects(server.hotStartChannel({ channelKey: 'late', async start() { assert.fail('late start admitted'); } }), /closing/);
      startGate.resolve();
      if (!rejected) {
        await stopping.promise;
        assert.deepEqual(stops, ['server-shutdown']);
        assert.equal(finished, false, 'close waits physical late-handle stop');
        stopGate.resolve();
      }
      const error = await closeOutcome;
      if (rejected) {
        assert.ok(error instanceof AggregateError);
        assert.ok(error.errors.includes(original), 'shutdown retains exact admitted startup failure');
        assert.deepEqual(stops, []);
      } else assert.equal(error, undefined);
      assert.equal(server.close(), close, 'terminal close retains original result');
      await assert.rejects(fetch(`${server.url}/health`), 'listener physically closes after drain');
    } finally {
      startGate.resolve(); stopGate.resolve();
      if (closeOutcome) await closeOutcome;
      else if (server) await server.close().catch(() => undefined);
      await rm(home, { recursive: true, force: true });
    }
  });
}
