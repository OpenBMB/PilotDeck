import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function fixture({ connected = true, send } = {}) {
  const processLike = Object.assign(new EventEmitter(), { connected });
  const sent = [], callbacks = [], errors = [], logged = [];
  processLike.on('error', error => errors.push(error));
  processLike.send = (message, callback) => { sent.push(message); callbacks.push(callback); return send?.(message, callback) ?? true; };
  const source = readFileSync('ui/server/services/runtimeCoordination.js', 'utf8')
    .replace(/^import .*?;\n/gms, '').replace('export function ', 'function ')
    .replace('export const runtimeCoordination = createRuntimeCoordination();', '');
  const create = vm.runInNewContext(source + '\ncreateRuntimeCoordination', { logUiServerCatch: (...args) => logged.push(args) });
  const configuration = { state: 'ready', modelRef: 'fixture/model' };
  const api = create({ processLike, env: { PILOTDECK_RUNTIME_SUPERVISED: '1' }, readConfigurationState: () => configuration });
  return { api, processLike, sent, callbacks, errors, logged, configuration,
    fail(index, error) { if (typeof callbacks[index] === 'function') callbacks[index](error); else processLike.emit('error', error); } };
}

for (const operation of ['retry', 'configuration']) test(`Runtime coordination observes asynchronous IPC ${operation} failure`, async () => {
  const f = fixture(); const error = new Error('original IPC failure');
  if (operation === 'retry') assert.equal(f.api.requestGatewayRetry(), true);
  else assert.equal(f.api.publishConfigurationState(), f.configuration);
  await Promise.resolve(); f.fail(0, error);
  assert.deepEqual(f.errors, []);
  assert.equal(f.logged.length, 1); assert.equal(f.logged[0][1], error);
  assert.equal(f.sent.length, 1);
  f.api.dispose();
});

test('Runtime coordination retains send backpressure as accepted local admission', () => {
  const f = fixture({ send: () => false });
  assert.equal(f.api.requestGatewayRetry(), true);
  assert.equal(f.api.getGatewayState().state, 'starting');
  assert.equal(typeof f.callbacks[0], 'function'); f.callbacks[0](null);
  assert.deepEqual(f.logged, []); f.api.dispose();
});

test('Runtime coordination synchronous IPC refusal retains original error without retry admission', () => {
  const error = new Error('original synchronous IPC refusal');
  const f = fixture({ send() { throw error; } });
  f.processLike.emit('message', { type: 'pilotdeck:gateway-state', state: 'error', error: 'original gateway error' });
  assert.equal(f.api.requestGatewayRetry(), false);
  assert.equal(f.api.getGatewayState().error, 'original gateway error');
  assert.equal(f.logged[0][1], error); assert.equal(f.sent.length, 1); f.api.dispose();
});

test('Runtime coordination disconnected IPC acquires no send and preserves configuration observation', () => {
  const f = fixture({ connected: false });
  assert.equal(f.api.requestGatewayRetry(), false);
  assert.equal(f.api.publishConfigurationState(), f.configuration);
  assert.equal(f.sent.length, 0); assert.equal(f.api.getGatewayState().state, 'stopped'); f.api.dispose();
});

test('Runtime coordination late send failure cannot replace newer supervisor state or reattach disposed listener', () => {
  const f = fixture(); f.api.requestGatewayRetry();
  f.processLike.emit('message', { type: 'pilotdeck:gateway-state', state: 'ready' });
  f.api.dispose(); assert.equal(f.processLike.listenerCount('message'), 0);
  f.fail(0, new Error('late IPC failure'));
  assert.equal(f.api.getGatewayState().state, 'ready'); assert.deepEqual(f.errors, []);
  assert.equal(f.processLike.listenerCount('message'), 0); assert.equal(f.sent.length, 1);
});

test('Runtime coordination handles actual native IPC closed-channel callback without process error event', async () => {
  const child = spawn(process.execPath, ['-e', 'process.send("ready");setTimeout(()=>{},10000)'], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  const exited = once(child, 'exit'); const errors = []; child.on('error', error => errors.push(error));
  try {
    await once(child, 'message');
    const disconnected = once(child, 'disconnect'); child.disconnect(); await disconnected;
    let complete;
    const settled = new Promise(resolve => { complete = resolve; });
    const f = fixture({ send(message, callback) {
      return child.send(message, typeof callback === 'function' ? error => { callback(error); complete(); } : undefined);
    } });
    assert.equal(f.api.requestGatewayRetry(), true);
    await Promise.race([settled, new Promise((_, reject) => { const timeout = setTimeout(() => reject(new Error('IPC callback not observed')), 1000); timeout.unref(); })]);
    assert.deepEqual(errors, []); assert.equal(f.logged.length, 1);
    assert.equal(f.logged[0][1].code, 'ERR_IPC_CHANNEL_CLOSED'); assert.equal(f.sent.length, 1); f.api.dispose();
  } finally { child.kill(); await exited; }
});
