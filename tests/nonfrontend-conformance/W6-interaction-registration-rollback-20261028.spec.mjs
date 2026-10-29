import assert from 'node:assert/strict';
import test from 'node:test';
import {SessionInteractionBundle} from '../../src/cli/SessionInteractionBundle.ts';

const options = () => ({sessionKey: 'w6-rollback', canPrompt: true,
  profile: {permissionProvider: 'gateway', questionProvider: 'gateway', policyMode: 'default'},
  permissionRules: [], hookSettings: {}, shell: {}, projectRoot: process.cwd()});
const validGateway = () => ({
  emit() { return true; },
  permissionBus: {register() {}, hasPending() { return false; }},
  elicitationBus: {register() {}, hasPending() { return false; }},
  interactionReconnect: Object.fromEntries(['reconnect', 'register', 'snapshot', 'isCurrent',
    'disconnect', 'currentBinding', 'disposeOwner', 'dispose'].map(name => [name, () => {}])),
});

test('W6 selected reconnect missing method rejects before session registration with otherwise callable providers', () => {
  let registrations = 0;
  const gateway = validGateway();
  delete gateway.interactionReconnect.currentBinding;
  gateway.registerSessionHookHandler = () => { registrations++; return () => {}; };
  assert.throws(() => new SessionInteractionBundle({...options(), gateway}),
    /Selected interaction dependency interaction-reconnect is missing currentBinding/);
  assert.equal(registrations, 0);
});

test('W6 interaction attach rolls original registrations back on registration and scope ownership failures', async () => {
  for (const failurePoint of ['session-registration', 'scope-ownership']) {
    const failure = new Error(failurePoint);
    const order = [];
    let activeConfig = 0;
    let activeSession = 0;
    let cleanup;
    const gateway = validGateway();
    gateway.registerConfigChangeHandler = () => {
      order.push('config-register');
      activeConfig++;
      return () => { order.push('config-unregister'); activeConfig--; };
    };
    gateway.registerSessionHookHandler = () => {
      order.push('session-register');
      if (failurePoint === 'session-registration') throw failure;
      activeSession++;
      return () => { order.push('session-unregister'); activeSession--; };
    };
    const bundle = new SessionInteractionBundle({...options(), gateway,
      sdkHooks: {url: 'http://127.0.0.1:1/never-requested', events: {ConfigChange: [{}]}}});
    let mainDrain;
    let mainDrainCalls = 0;
    const originalDispose = bundle.lifecycle.dispose.bind(bundle.lifecycle);
    bundle.lifecycle.dispose = () => { mainDrainCalls++; return mainDrain = originalDispose(); };
    assert.throws(() => bundle.attach({own(dispose) {
      order.push('scope-own');
      cleanup = dispose;
      throw failure;
    }}), error => error === failure);
    assert.equal(activeConfig, 0);
    assert.equal(activeSession, 0);
    assert.equal(mainDrainCalls, 1);
    assert.ok(mainDrain instanceof Promise);
    await mainDrain;
    if (failurePoint === 'scope-ownership') {
      const first = cleanup();
      assert.equal(cleanup(), first);
      await first;
      assert.deepEqual(order, ['config-register', 'session-register', 'scope-own',
        'session-unregister', 'config-unregister']);
    } else {
      assert.equal(cleanup, undefined);
      assert.deepEqual(order, ['config-register', 'session-register', 'config-unregister']);
    }
    assert.equal(mainDrainCalls, 1);
  }
});
