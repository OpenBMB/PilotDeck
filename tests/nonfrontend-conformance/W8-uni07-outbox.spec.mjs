import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.ts';
import { resolveProjectStorageId, sanitizeSessionIdForPath } from '../../ui/server/utils/pilotPaths.js';

const root = process.env.W8_UNI_ARTIFACT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
test('original bridge outbox keeps uncertain identity until authoritative delivery evidence', { timeout: 20000 }, async () => {
  const receipts = [], calls = [];
  let mode = 'partial';
  const wire = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  wire.on('connection', socket => new GatewayWsConnection({
    onMessage: handler => socket.on('message', data => handler(data.toString())),
    onClose: handler => socket.on('close', handler), sendText: text => socket.send(text),
    close: (code, reason) => socket.close(code, reason),
  }, { token: 'private-w8-uni07', serverVersion: 'source', gateway: {
    describeServer: async () => ({ serverVersion: 'controlled-history', capabilities: [] }),
    getActiveTurnSnapshot: async () => ({ active: mode === 'active', runId: mode === 'active' ? 'original-run' : undefined,
      events: mode === 'steer-applied' ? [{ type: 'steer_applied', itemId: 'original-item' }]
        : mode === 'steer-unapplied' ? [{ type: 'steer_unapplied', itemId: 'original-item' }] : [] }),
    readSessionMessages: async input => {
      calls.push({ method: 'history', ...input, mode });
      if (mode === 'unavailable') throw Error('Controlled missing source');
      return { messages: mode === 'accepted' ? [{ role: 'user', turnId: 'original-run', content: 'accepted' }] : [],
        ...(mode === 'partial' ? { nextCursor: 'original-next-page' } : {}) };
    },
    async *submitTurn() { calls.push({ method: 'submit' }); assert.fail('Uncertain delivery must not dispatch'); },
  } }));
  await new Promise(resolve => wire.once('listening', resolve));
  process.env.PILOTDECK_GATEWAY_URL = `ws://127.0.0.1:${wire.address().port}`;
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = path.join(root, 'token');
  fs.writeFileSync(process.env.PILOTDECK_GATEWAY_TOKEN_PATH, 'private-w8-uni07');
  fs.copyFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), path.join(root, 'bridge-input.js'));
  let failure;
  try {
    const bridge = await import('../../ui/server/pilotdeck-bridge.js');
    const projectPath = path.join(root, 'project'); fs.mkdirSync(projectPath, { recursive: true });
    const directory = path.join(process.env.PILOT_HOME, 'projects', resolveProjectStorageId(projectPath, process.env.PILOT_HOME), 'pending-inputs');
    fs.mkdirSync(directory, { recursive: true });
    for (mode of ['partial', 'unavailable', 'active', 'accepted', 'absent', 'steer-applied', 'steer-unapplied']) {
      const sid = `web:s_uni07_${mode}`;
      const file = path.join(directory, `${sanitizeSessionIdForPath(sid)}.json`);
      fs.writeFileSync(file, JSON.stringify({ version: 2, revision: 7, paused: true,
        acceptedInputIds: ['original-item'], items: [{ id: 'original-item', runId: 'original-run', command: 'receipt only',
          status: 'delivery_uncertain', deliveryKind: mode.startsWith('steer') ? 'steer' : 'dispatch',
          deliveryRunId: 'original-run', options: { projectPath } }] }));
      const snapshot = await bridge.getInputQueueStateViaGateway(sid, { projectPath });
      const uncertain = ['partial', 'unavailable', 'active'].includes(mode);
      assert.equal(snapshot.items.length, ['accepted', 'steer-applied'].includes(mode) ? 0 : 1);
      if (uncertain) {
        const before = fs.readFileSync(file, 'utf8');
        const result = await bridge.resumeInputQueueViaGateway(sid, { send() {} });
        assert.equal(result.ok, false, `${mode}: Resume must refuse unresolved delivery`);
        assert.equal(fs.readFileSync(file, 'utf8'), before, 'refusal preserves original outbox bytes/revision');
        const item = JSON.parse(before).items[0];
        assert.equal(item.deliveryRunId, 'original-run'); assert.equal(item.deliveryKind, 'dispatch');
        assert.equal(result.state.items[0].status, 'delivery_uncertain');
      } else {
        const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
        assert.ok(stored.revision > 7);
        if (snapshot.items.length) {
          assert.equal(stored.items[0].status, 'queued');
          assert.equal(stored.items[0].deliveryRunId, undefined);
        }
        const duplicate = await bridge.enqueueInputViaGateway(sid,
          { id: 'original-item', command: 'duplicate', options: { projectPath } }, { send() {} });
        assert.equal(duplicate.state.items.length, snapshot.items.length, 'original item ID deduplicates retry');
      }
      receipts.push({ mode, snapshot, file });
    }
    assert.equal(calls.filter(call => call.method === 'submit').length, 0);
  } catch (error) { failure = error; throw error; }
  finally {
    for (const socket of wire.clients) socket.terminate();
    await new Promise(resolve => wire.close(resolve));
    fs.writeFileSync(path.join(root, 'outbox-receipt.json'), JSON.stringify({ receipts, calls,
      failure: failure?.stack, sessionsCreated: 0, modelRequests: 0, controlledHistory: true, wholeFacetPass: false }, null, 2));
  }
});
