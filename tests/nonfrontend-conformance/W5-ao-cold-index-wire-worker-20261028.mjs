import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {experimentalEntities} from '../../packages/sdk/src/entities.ts';
import {GatewayTransport} from '../../packages/sdk/src/transport.ts';

const input = JSON.parse(fs.readFileSync(process.env.W5_AO_WIRE_INPUT, 'utf8'));
const files = [input.paths.eventsFile, input.paths.planIndexFile, input.paths.cycleIndexFile];
const snapshot = () => files.map(file => ({file, bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)}));
let modelAcquisitions = 0, modelRequests = 0;
const local = createLocalGateway({pilotHome: input.home, projectRoot: input.projectKey, fallbackProjectRoot: input.projectKey,
  env: {...process.env, PILOT_HOME: input.home, PILOTDECK_CONFIG_PATH: input.configPath, PILOTDECK_TELEMETRY_ENABLED: '0'},
  __testModelFactory: () => { modelAcquisitions++; return {
    async *stream() { modelRequests++; assert.fail('Query must not dispatch model'); },
    async complete() { modelRequests++; assert.fail('No completion'); },
    getCapabilities() { return {supportsToolUse: true, maxContextTokens: 32768, maxOutputTokens: 4096}; },
    getMultimodal() { return {input: ['text']}; }, getProviderProtocol() { return 'openai'; }, getProviderBaseUrl() { return undefined; }}; },
  sessionTitleProviderFactory: () => ({providerId: 'local', async generate() { assert.fail('No title'); }})});
let server, transport, result;
const beforeBoot = snapshot();
try {
  await local.ready;
  const bootAcquisitions = modelAcquisitions;
  assert.deepEqual(snapshot(), beforeBoot);
  server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'w5-index-cold-wire'});
  transport = new GatewayTransport({url: server.wsUrl, token: server.token, clientName: 'test'});
  await transport.connect();
  const entities = experimentalEntities(transport);
  const query = {projectId: input.projectKey, sessionId: input.scope.sessionId, sourceId: 'always-on.store',
    entityType: 'always-on.phase', operationId: input.runId, limit: 100};
  if (input.mode === 'damaged') {
    const refusals = [];
    for (let n = 0; n < 2; n++) {
      await assert.rejects(entities.query(query), error => {
        assert.equal(error.code, 'entity_source_unavailable');
        refusals.push({code: error.code, message: error.message});
        return true;
      });
    }
    result = {refusals};
  } else {
    const page = await entities.query(query);
    assert.equal(page.sourceId, 'always-on.store');
    assert.equal(page.durability, 'durable');
    assert.equal(page.completeness, 'incomplete');
    assert.deepEqual(page.reasons, ['always_on_phase_observed_records_only']);
    assert.deepEqual(await entities.query(query), page);
    assert.equal(page.records.length, 2);
    for (const native of input.events) {
      const record = page.records.find(value => value.eventId.endsWith(`:phase:${native.eventId}`));
      assert.ok(record);
      assert.equal(record.timestamp, native.timestamp);
      assert.equal(record.correlation.operationId, input.runId);
      assert.equal(record.data.entityChange.action, native.phase);
    }
    result = {page};
  }
  assert.deepEqual(snapshot(), beforeBoot);
  assert.equal(modelAcquisitions, bootAcquisitions);
  assert.equal(modelRequests, 0);
} finally {
  transport?.close();
  try { await server?.close(); } finally { await local.dispose(); }
}
assert.deepEqual(snapshot(), beforeBoot);
fs.writeFileSync(process.env.W5_AO_WIRE_OUTPUT, JSON.stringify({pid: process.pid, mode: input.mode, ...result,
  originalBytesAndMtimePreserved: true, modelAcquisitions, modelRequests, serverClosed: true, localDisposed: true}, null, 2));
