import assert from 'node:assert/strict';
import test from 'node:test';
import { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.ts';

class ControlledSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances = [];
  readyState = 0;
  listeners = new Map();
  sent = [];
  constructor() { ControlledSocket.instances.push(this); }
  addEventListener(type, callback, options) {
    const rows = this.listeners.get(type) ?? [];
    rows.push({ callback, once: options?.once }); this.listeners.set(type, rows);
  }
  removeEventListener(type, callback) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter(row => row.callback !== callback));
  }
  emit(type, value = {}) {
    for (const row of [...(this.listeners.get(type) ?? [])]) {
      if (row.once) this.removeEventListener(type, row.callback);
      row.callback(value);
    }
  }
  send(value) { this.sent.push(JSON.parse(value)); }
  close() { this.readyState = 3; this.emit('close', { code: 1000, reason: 'controlled close' }); }
  count(type) { return (this.listeners.get(type) ?? []).length; }
}

function fixture(t) {
  const original = globalThis.WebSocket;
  globalThis.WebSocket = ControlledSocket; ControlledSocket.instances = [];
  t.after(() => { globalThis.WebSocket = original; });
  return new GatewayWsClient({ url: 'ws://controlled.invalid', token: 'W6-only' });
}
const turn = () => new Promise(resolve => setImmediate(resolve));
async function accept(client) {
  const pending = client.connect(), socket = ControlledSocket.instances.at(-1);
  socket.readyState = 1; socket.emit('open'); await turn();
  assert.equal(socket.sent[0].type, 'hello');
  socket.emit('message', { data: JSON.stringify({ type: 'hello_ok', protocolVersion: '1.2', serverVersion: 'controlled', serverInfo: {} }) });
  await pending; return socket;
}

test('Socket close before open rejects connection and releases handshake admission', async t => {
  const client = fixture(t); let outcome = { pending: true };
  void client.connect().then(value => { outcome = { value }; }, error => { outcome = { error }; });
  const socket = ControlledSocket.instances[0]; socket.close(); await turn();
  assert.equal(outcome.pending, undefined, 'pre-open close must settle connect');
  assert.match(outcome.error?.message, /closed.*open.*controlled close/i);
  assert.equal(socket.count('open') + socket.count('error') + socket.count('close'), 0);
  const next = await accept(client); assert.equal(ControlledSocket.instances.length, 2); next.close();
});

test('Successful open retires temporary open error and close listeners', async t => {
  const client = fixture(t), socket = await accept(client);
  assert.equal(socket.count('open'), 0);
  assert.equal(socket.count('error'), 0, 'open-phase error listener must retire after open');
  assert.equal(socket.count('close'), 1, 'only original lifetime close observer remains');
  assert.equal(socket.count('message'), 1, 'only original frame observer remains');
  socket.close();
});

test('Failed open retires every temporary listener and permits fresh handshake', async t => {
  const client = fixture(t), pending = client.connect();
  const rejected = assert.rejects(pending, /Failed to connect/);
  const socket = ControlledSocket.instances[0]; socket.emit('error'); await rejected;
  assert.equal(socket.readyState, 3);
  assert.equal(socket.count('open') + socket.count('error') + socket.count('close'), 0);
  const next = await accept(client); assert.equal(ControlledSocket.instances.length, 2); next.close();
});
