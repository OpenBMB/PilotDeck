import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';

test('legacy opt-in and queued events do not restart analytics', async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-telemetry-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const config = path.join(home, 'pilotdeck.yaml');
  fs.writeFileSync(config, `schemaVersion: 1
agent: { model: test/model }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1/v1
      apiKey: fixture
      models: { model: {} }
telemetry: { enabled: true }
`);
  const dir = path.join(home, 'telemetry');
  fs.mkdirSync(dir);
  const file = path.join(dir, 'queue.jsonl');
  const queued = '{"event":{"eventId":"old"},"attempts":0}\n';
  fs.writeFileSync(file, queued);
  let requests = 0;
  const collector = createServer((_, res) => { requests++; res.end(); });
  await new Promise<void>(resolve => collector.listen(0, '127.0.0.1', resolve));
  t.after(() => { collector.close(); });
  const port = (collector.address() as { port: number }).port;
  const local = createLocalGateway({
    pilotHome: home, projectRoot: home,
    env: {
      ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: config,
      ANALYTICS_ENABLED: 'true', ANALYTICS_BASE_URL: `http://127.0.0.1:${port}`,
      ANALYTICS_FLUSH_INTERVAL_MS: '5', ANALYTICS_BATCH_SIZE: '1',
    },
  });
  try {
    await local.gateway.modelCatalogList!({ includeAuto: true });
    await new Promise(resolve => setTimeout(resolve, 50));
  } finally {
    local.dispose();
  }
  assert.equal(requests, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), queued);
  assert.deepEqual(fs.readdirSync(dir), ['queue.jsonl']);
  assert.equal(fs.existsSync(path.join(home, 'request-identity')), false);
});
