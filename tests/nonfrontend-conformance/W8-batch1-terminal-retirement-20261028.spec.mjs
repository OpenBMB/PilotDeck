import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {TerminalSessionRegistry} from '../../ui/server/services/terminalSessionRegistry.js';

test('W8 batch1 terminal kill refusal remains owned and prevents successful disposal while other sessions retire', () => {
  const refusal = Error('original PTY kill refused');
  const calls = [];
  const socket = {};
  const failed = {kill: () => {calls.push('failed:kill'); throw refusal;}, write: () => assert.fail('disposed registry must reject writes'), resize: () => assert.fail('disposed registry must reject resize')};
  const released = {kill: () => calls.push('released:kill')};
  const registry = new TerminalSessionRegistry();
  registry.register('failed', {pty: failed, ws: socket});
  registry.register('released', {pty: released, ws: socket});
  assert.throws(() => registry.dispose(), error => error === refusal, 'kill refusal must propagate to Web owner cleanup');
  assert.deepEqual(calls, ['failed:kill', 'released:kill']);
  assert.equal(registry.get('failed').pty, failed);
  assert.equal(registry.get('released'), null);
  assert.equal(registry.size, 1);
  assert.equal(registry.write('failed', failed, socket, 'late'), false);
  assert.equal(registry.resize('failed', failed, socket, 80, 24), false);
  assert.equal(registry.reconnect('failed', failed, {}), null);
  assert.equal(registry.detach('failed', failed, socket), null);
  assert.equal(registry.replace('failed'), false);
  assert.throws(() => registry.dispose(), error => error === refusal);
  assert.deepEqual(calls, ['failed:kill', 'released:kill'], 'repeated shutdown must join original failure without a second kill');
  const late = {kill: () => calls.push('late:kill')};
  assert.equal(registry.register('late', {pty: late, ws: socket}), null);
  assert.deepEqual(calls, ['failed:kill', 'released:kill', 'late:kill']);
  assert.equal(registry.get('late'), null);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'terminal-retirement.json'), JSON.stringify({
    originalErrorIdentity: true, failedOwnerRetained: true, otherOwnerRemoved: true, repeatKillCount: 1,
    calls, remainingSize: registry.size,
    limits: 'Original registry with controlled PTY kill refusal; kill success is only a request, not physical process exit confirmation. No native PTY or full Web server.',
  }, null, 2));
});
