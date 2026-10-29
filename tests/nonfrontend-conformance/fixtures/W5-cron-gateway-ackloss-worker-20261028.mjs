import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { createLocalGateway } from '../../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../../src/cron/config/parseCronConfig.js';
import { startGatewayServer } from '../../../src/gateway/server/GatewayServer.js';
import { TextWebSocketConnection } from '../../../src/gateway/server/websocket.js';

const [home, mode] = process.argv.slice(2);
const projectKey = join(home, 'project');
let dispatches = 0;
let armed = false;
const automation = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() },
  cronLogger: { info() {}, warn() {} } });
const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
  ...automation.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
  env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
  sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) });
automation.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
  async *submitTurn() { dispatches++; assert.fail('Future task must not execute'); },
  async abortTurn() { assert.fail('No run to abort'); }, async closeSession() {},
} });
const sendText = TextWebSocketConnection.prototype.sendText;
TextWebSocketConnection.prototype.sendText = function(message) {
  const frame = JSON.parse(message);
  // Suppress only the successful native update response after normal dispatch returns.
  if (mode === 'owner' && armed && frame.type === 'response' && frame.ok && frame.result?.updated === true) {
    armed = false;
    process.send({ phase: 'response-suppressed', pid: process.pid, frame, dispatches });
    return;
  }
  sendText.call(this, message);
};
let server;
try {
  await local.ready;
  await automation.start();
  const before = await local.gateway.cronList({ projectKey, includeHistory: true });
  assert.equal(before.tasks[0].revision, 0);
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-local-fixture-token' });
  const stop = once(process, 'message');
  armed = true;
  process.send({ phase: 'ready', pid: process.pid, revision: before.tasks[0].revision, wsUrl: server.wsUrl,
    token: server.token });
  await stop;
  assert.equal(mode, 'stale');
  const final = await local.gateway.cronList({ projectKey, includeHistory: true });
  assert.equal(dispatches, 0);
  assert.deepEqual(final.recentRuns, []);
  await server.close();
  server = undefined;
  await automation.stop();
  await local.dispose();
  process.send({ phase: 'done', pid: process.pid, dispatches, final });
} finally {
  TextWebSocketConnection.prototype.sendText = sendText;
  await server?.close();
  await automation.stop();
  await local.dispose();
  process.disconnect();
}
