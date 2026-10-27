import './W5-archive-inputs-20261026.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen617-a';
const { GatewayUserDialogBus } = await import(pathToFileURL(root + '/src/gateway/user-dialog/GatewayUserDialogBus.ts'));
const { GatewayUserDialogChannel } = await import(pathToFileURL(root + '/src/gateway/user-dialog/GatewayUserDialogChannel.ts'));

test('W5 cancelled event failure waits admitted dialog cleanup before rejecting', async () => {
  const bus = new GatewayUserDialogBus();
  const controller = new AbortController();
  const failure = new Error('controlled cancelled event emission failed');
  let publish, enter, release;
  const published = new Promise(resolve => { publish = resolve; });
  const entered = new Promise(resolve => { enter = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  let completed = false, pending = false, removes = 0;
  const channel = new GatewayUserDialogChannel({ sessionKey: 'session', bus,
    storeKey: { projectRoot: '/controlled', pilotHome: '/controlled/home', sessionId: 'session' },
    store: { put() { pending = true; }, list: () => [], async remove() {
      removes++; enter(); await held; pending = false;
    } },
    emit(event) {
      if (event.type === 'user_dialog_request') publish();
      if (event.type === 'user_dialog_cancelled') throw failure;
    },
  });
  const result = channel.requestInput({ toolCallId: 'tool', toolName: 'ask', prompt: 'Value?', signal: controller.signal })
    .then(value => { completed = true; return { value }; }, error => { completed = true; return { error }; });
  try {
    await published; controller.abort(); await entered;
    await new Promise(resolve => setImmediate(resolve));
    const early = completed;
    assert.equal(pending, true); assert.equal(bus.pendingCount('session'), 0);
    release(); const observed = await result;
    assert.equal(observed.error, failure);
    assert.equal(removes, 1); assert.equal(pending, false);
    assert.equal(early, false, 'tool rejected while its admitted original store.remove was still pending');
  } finally { release(); await result; bus.dispose('closed'); }
});
