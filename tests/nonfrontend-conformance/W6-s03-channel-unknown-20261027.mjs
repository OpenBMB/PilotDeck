import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { startPilotDeckServer } from '../../src/cli/pilotdeckServer.js';

const base = process.env.W6_ARTIFACT_ROOT ?? process.env.W5_ARTIFACT_ROOT;
assert(base, 'W6_ARTIFACT_ROOT or W5_ARTIFACT_ROOT is required');

test('W6 S03 channel registered selected delivery unknown is retained after one attempted send', async () => {
  const home = await mkdtemp(join(base, 'channel-unknown-'));
  const server = await startPilotDeckServer({
    gateway: {},
    host: '127.0.0.1',
    port: 0,
    pilotHome: home,
    sessionSearch: { async search(input) { return { query: input.query, matches: [], truncated: false, sessionsScanned: 0 }; } },
  });
  let sends = 0;
  let starts = 0;
  let stops = 0;
  const receipt = { outcome: 'result_unknown', error: 'Original platform ACK lost' };
  try {
    await server.hotStartChannel({
      channelKey: 'telegram',
      registration: {
        id: 'telegram',
        configKey: 'telegram',
        capabilities: ['cron-text'],
        delivery: 'structured',
        deduplication: { key: 'fixture', retention: 'fixture', restart: 'none', gaps: 'local control only' },
      },
      async start() {
        starts++;
        return { async stop() { stops++; } };
      },
      async deliverCronResultWithResult() {
        sends++;
        return receipt;
      },
    });
    const result = await server.deliverCronResultWithResult({ channelKey: 'telegram', runId: 'original', taskId: 'task' });
    assert.deepEqual(result, receipt);
    assert.equal(sends, 1);
    assert.equal(starts, 1);
  } finally {
    await server.close();
  }
  assert.equal(stops, 1);
  assert.equal(sends, 1);
});
