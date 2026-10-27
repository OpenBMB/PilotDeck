import assert from 'node:assert/strict';
import test from 'node:test';
import { TerminalSessionRegistry } from '../../ui/server/services/terminalSessionRegistry.js';

function pty(onKill = () => {}) { return { kills: 0, writes: [], sizes: [], kill() { this.kills++; onKill(); }, write(data) { this.writes.push(data); }, resize(...args) { this.sizes.push(args); } }; }

test('Terminal replacement reentrant disposal cannot publish acquired PTY after shutdown', () => {
  const registry = new TerminalSessionRegistry(); const next = pty();
  const old = pty(() => registry.dispose()); registry.register('key', { pty: old });
  assert.equal(registry.register('key', { pty: next }), null);
  assert.equal(registry.size, 0); assert.equal(old.kills, 1); assert.equal(next.kills, 1);
});

test('Terminal replacement reentrant newer registration retains newest owner and releases candidate', () => {
  const registry = new TerminalSessionRegistry(); const next = pty(), newest = pty(); const ws = {};
  const old = pty(() => registry.register('key', { pty: newest, ws })); registry.register('key', { pty: old });
  assert.equal(registry.register('key', { pty: next }), null);
  assert.equal(registry.get('key').pty, newest); assert.equal(next.kills, 1); assert.equal(old.kills, 1);
  assert.equal(newest.kills, 0); registry.dispose(); assert.equal(newest.kills, 1);
});

test('Terminal replacement old exit callback cannot remove candidate', () => {
  const registry = new TerminalSessionRegistry(); const next = pty();
  let completed;
  const old = pty(() => { completed = registry.complete('key', old); }); registry.register('key', { pty: old });
  assert.equal(registry.register('key', { pty: next }).pty, next);
  assert.equal(completed, null);
  assert.equal(registry.get('key').pty, next); registry.dispose(); assert.equal(next.kills, 1);
});

test('Terminal nested registration that completes still invalidates older pending admission', () => {
  const registry = new TerminalSessionRegistry(); const next = pty(), nested = pty();
  const old = pty(() => { registry.register('key', { pty: nested }); registry.complete('key', nested); });
  registry.register('key', { pty: old });
  assert.equal(registry.register('key', { pty: next }), null);
  assert.equal(registry.size, 0); assert.equal(next.kills, 1); assert.equal(nested.kills, 0);
  registry.dispose();
});

test('Terminal stale socket and retired timeout cannot affect replacement binding', () => {
  let timeout; const registry = new TerminalSessionRegistry({ setTimeoutFn(callback) { timeout = callback; return 1; }, clearTimeoutFn() {} });
  const old = pty(), next = pty(), oldSocket = {}, socket = {};
  registry.register('key', { pty: old, ws: oldSocket }); registry.detach('key', old, oldSocket);
  registry.register('key', { pty: next, ws: socket }); timeout();
  assert.equal(registry.complete('key', old), null); assert.equal(registry.detach('key', next, oldSocket), null);
  assert.equal(registry.write('key', next, oldSocket, 'stale'), false);
  assert.equal(registry.resize('key', next, oldSocket, 80, 24), false);
  assert.equal(registry.write('key', next, socket, 'current'), true);
  assert.deepEqual(next.writes, ['current']); assert.equal(next.kills, 0); registry.dispose();
});

test('Terminal bounded copied buffer, completion and disposed admission preserve original behavior', () => {
  const registry = new TerminalSessionRegistry({ maxBufferEntries: 2 }); const current = pty();
  registry.register('key', { pty: current });
  for (const text of ['old', 'middle', 'new']) registry.appendOutput('key', current, text);
  const snapshot = registry.get('key'); snapshot.buffer.push('mutated');
  assert.deepEqual(registry.complete('key', current).buffer, ['middle', 'new']);
  assert.equal(current.kills, 0); registry.dispose(); const late = pty();
  assert.equal(registry.register('late', { pty: late }), null); assert.equal(late.kills, 1);
});

test('Terminal queued timeout from previous detach cannot expire later detach of same PTY', () => {
  const callbacks = [], cleared = [];
  const registry = new TerminalSessionRegistry({ setTimeoutFn(callback) { callbacks.push(callback); return callbacks.length; }, clearTimeoutFn(id) { cleared.push(id); } });
  const current = pty(), firstSocket = {}, secondSocket = {};
  registry.register('key', { pty: current, ws: firstSocket }); registry.detach('key', current, firstSocket);
  registry.reconnect('key', current, secondSocket); assert.deepEqual(cleared, [1]);
  registry.detach('key', current, secondSocket); assert.equal(callbacks.length, 2);
  callbacks[0](); assert.equal(current.kills, 0); assert.equal(registry.get('key').pty, current);
  callbacks[1](); assert.equal(current.kills, 1); assert.equal(registry.size, 0); registry.dispose();
});
