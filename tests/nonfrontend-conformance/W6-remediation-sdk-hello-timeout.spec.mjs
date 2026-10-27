import assert from 'node:assert/strict';
import test from 'node:test';
import { GatewayTransport } from '../../packages/sdk/dist/transport.js';
import { PilotDeckEmbeddedTransport } from '../../packages/sdk/dist/embedded.js';

for (const kind of ['remote', 'embedded']) {
  test(`W6 ${kind} handshake timeout stops its polling timer`, async t => {
    const timers = new Map();
    let nextId = 0;
    t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
      const id = ++nextId;
      timers.set(id, { callback, delay });
      return id;
    });
    t.mock.method(globalThis, 'clearTimeout', id => { timers.delete(id); });
    const executeTimer = delay => {
      const entry = [...timers.entries()].find(([, timer]) => timer.delay === delay);
      assert.ok(entry, `expected a timer with delay ${delay}`);
      timers.delete(entry[0]);
      entry[1].callback();
    };
    let transport;
    if (kind === 'remote') {
      t.mock.property(globalThis, 'WebSocket', class {
        readyState = 1;
        send() {}
        addEventListener() {}
        close() { this.readyState = 3; }
      });
      transport = new GatewayTransport({ url: 'ws://127.0.0.1', token: 'local', connectTimeoutMs: 50 });
    } else {
      transport = new PilotDeckEmbeddedTransport({ token: 'local', connectTimeoutMs: 50, endpoint: {
        sendToGateway() {}, onGatewayMessage() { return () => {}; },
        onGatewayClose() { return () => {}; }, close() {},
      } });
    }
    try {
      const connecting = transport.connect().then(() => undefined, error => error);
      await Promise.resolve();
      executeTimer(50);
      assert.equal((await connecting).code, 'timeout');
      const leftover = [...timers.values()].find(timer => timer.delay === (kind === 'remote' ? 10 : 0));
      leftover?.callback();
      assert.equal(timers.size, 0, 'a rejected handshake must not schedule another polling timer');
    } finally {
      transport.close();
      for (const [id, timer] of [...timers]) {
        timers.delete(id);
        timer.callback();
      }
    }
  });
}

