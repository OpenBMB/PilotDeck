import assert from 'node:assert/strict';
import express from '../../ui/node_modules/express/index.js';

vi.mock('../../ui/server/pilotdeck-bridge.js', () => ({
  getPilotDeckGateway: vi.fn(),
  gatewayEventToFrames: vi.fn(() => []),
  isGatewayUnavailableError: () => false,
  withPilotDeckGatewayReadRetry: vi.fn(),
}));

import { createMessagesRouter } from '../../ui/server/routes/messages.js';

afterEach(() => vi.restoreAllMocks());

async function withRoute(read, action) {
  const app = express();
  app.use('/api/sessions', createMessagesRouter({
    withGatewayReadRetry: read,
    isGatewayUnavailable: error => error.code === 'gateway_unavailable',
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    await action(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

test('subagent history retains original read failure instead of certifying empty history', async () => {
  let reads = 0;
  await withRoute(async operation => operation({
    async readSubagentMessages(input) {
      reads++;
      assert.equal(input.sessionKey, 'parent');
      assert.equal(input.subagentId, 'child');
      assert.equal(input.projectKey, '/selected-project');
      throw new Error('controlled transcript read failure');
    },
  }), async base => {
    const response = await fetch(`${base}/api/sessions/parent/subagent/child/messages?projectPath=/selected-project`);
    const body = await response.json();
    assert.equal(reads, 1);
    assert.equal(response.status, 500, JSON.stringify(body));
    assert.ok(body.error);
  });
});

test('subagent history distinguishes original unavailable Gateway from empty history', async () => {
  await withRoute(async () => { throw Object.assign(new Error('controlled unavailable'), { code: 'gateway_unavailable' }); }, async base => {
    const response = await fetch(`${base}/api/sessions/parent/subagent/child/messages`);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'gateway_unavailable');
  });
});
