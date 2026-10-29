import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createRequire} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {RuntimeEntityStore} from '../../src/agent/runtime/observation/EntityTracking.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {createRemoteGateway} from '../../src/gateway/client/RemoteGateway.ts';

test('W8 batch2 Web native caller binds selected owner instances and receiving type boundaries through original transports', async () => {
  const root = await fs.mkdtemp(path.join(process.env.TMPDIR, 'w8-b2-target-'));
  let local, runtime, web;
  const calls = [];
  const entityStore = new RuntimeEntityStore();
  const originalError = Object.assign(new Error('Original selected registry failure'), {code: 'W8_SELECTED_REGISTRY_FAILURE'});
  const registry = {
    async accept() { assert.fail('read-only binding must not accept a turn'); },
    async append() { assert.fail('read-only binding must not append an event'); },
    async get(input) {
      calls.push(structuredClone(input));
      if (input.runId === 'failed-run') throw originalError;
      return {sessionKey: input.sessionKey, projectKey: input.projectKey, runId: input.runId,
        state: 'completed', revision: 3, lastSeq: 2, requestMaterial: 'selected-owner',
        acceptedAt: '2026-10-28T00:00:00.000Z', updatedAt: '2026-10-28T00:00:01.000Z'};
    },
    async events() { return []; },
    async markOrphansInterrupted() {},
  };
  try {
    await fs.writeFile(path.join(root, 'pilotdeck.yaml'), [
      'schemaVersion: 1', 'agent: { model: test/test }', 'model:', '  providers:',
      '    test:', '      protocol: openai', '      url: http://127.0.0.1:1/v1',
      '      apiKey: w8-fixture', '      models:', '        test: {}', '',
    ].join('\n'));
    local = createLocalGateway({projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
      entityStore, runRegistry: registry, env: {PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1'}});
    await local.ready;
    const assembly = local.getRootModuleAssemblySnapshot();
    assert.equal(assembly.bindings.find(row => row.record.instanceId === 'gateway:entity-store').value, entityStore);
    assert.equal(assembly.bindings.find(row => row.record.instanceId === 'gateway:run-registry').value, registry);
    assert.equal(assembly.bindings.find(row => row.record.instanceId === 'gateway:client').value, local.gateway);
    const selected = assembly.records.find(row => row.instanceId === 'gateway:client');
    assert.deepEqual(selected.requires.map(row => row.providerId), ['gateway:entity-store', 'gateway:run-registry']);
    assert.equal(selected.owner, 'createLocalGateway');
    const principal = {pilotDeckUserId: 'local', tenantId: 'tenant', actorUserId: 'actor', agentId: 'target'};
    runtime = await startGatewayServer({gateway: local.gateway, host: '127.0.0.1', port: 0,
      token: 'w8-private-test-token', publicHostCapabilities: bound => local.getPublicHostCapabilities(bound)});
    const tokenPath = path.join(root, 'gateway.token');
    await fs.writeFile(tokenPath, 'w8-private-test-token');
    process.env.PILOTDECK_GATEWAY_URL = runtime.wsUrl;
    process.env.PILOTDECK_GATEWAY_TOKEN_PATH = tokenPath;
    const bridge = await import('../../ui/server/pilotdeck-bridge.js');
    const gateway = await bridge.getPilotDeckGateway();
    const input = {sessionKey: 'web:b2-selected', projectKey: root, runId: 'selected-run'};
    const run = await gateway.runGet(input);
    assert.deepEqual(calls, [input]);
    assert.equal(run.runId, 'selected-run');
    assert.equal(run.state, 'completed');
    assert.equal(run.requestMaterial, undefined, 'private registry request material is not a Gateway wire field');
    assert.equal(run.revision, 3);
    await assert.rejects(gateway.runGet({...input, runId: 'failed-run'}),
      error => error.code === originalError.code && error.message === originalError.message);
    const callsBeforeInvalidCursor = calls.length;
    await assert.rejects(gateway.runEvents({...input, afterSeq: -1}),
      error => error.code === 'INVALID_RUN_CURSOR');
    await assert.rejects(gateway.runEvents({...input, limit: 0}),
      error => error.code === 'INVALID_RUN_LIMIT');
    assert.equal(calls.length, callsBeforeInvalidCursor, 'invalid receiving payload must not reach registry');
    const callsBeforeVersionRefusal = calls.length;
    await assert.rejects(createRemoteGateway({url: runtime.wsUrl, token: 'w8-private-test-token',
      clientName: 'web', protocolVersion: 'w8-unsupported-version'}),
      /protocol_mismatch|closed during hello/);
    assert.equal(calls.length, callsBeforeVersionRefusal, 'incompatible peer must not invoke selected owner');
    const express = createRequire(new URL('../../ui/package.json', import.meta.url))('express');
    const {createModuleRuntimeRouter} = await import('../../ui/server/routes/modules.js');
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { req.user = {id: 'local'}; next(); });
    app.use('/api/modules', createModuleRuntimeRouter({
      loadConfig: () => ({webui: {staffdeckCopy: {enabled: true, contract: 'staffdeck.enterprise-copy/v1',
        ...principal, targetAgentId: principal.agentId}}}),
      getGateway: bridge.getPilotDeckGateway, getHostCapabilities: bridge.getPilotDeckHostCapabilities,
    }));
    web = http.createServer(app);
    await new Promise(resolve => web.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + web.address().port;
    const manifest = await (await fetch(base + '/api/modules/runtime')).json();
    assert.equal(manifest.runtime.gatewayState, 'ready');
    assert.deepEqual(manifest.runtime.unavailableSlots, []);
    const call = async operation => {
      const response = await fetch(base + '/api/modules/host-capabilities/call', {method: 'POST',
        headers: {'content-type': 'application/json'}, body: JSON.stringify({operation, input: {}})});
      return {status: response.status, body: await response.json()};
    };
    const catalog = await call('list_model_catalog');
    assert.equal(catalog.status, 200);
    assert.ok(catalog.body.data.some(item => item.provider === 'test' && item.model === 'test'));
    const unavailable = await call('create_tool');
    assert.equal(unavailable.status, 409);
    assert.equal(unavailable.body.error.code, 'PILOTDECK_HOST_CAPABILITY_UNAVAILABLE');
    const unknown = await call('w8_unknown_operation');
    assert.equal(unknown.status, 400);
    assert.equal(unknown.body.error.code, 'PILOTDECK_HOST_OPERATION_UNSUPPORTED');
    await fs.writeFile(path.join(process.env.W8_ARTIFACT_ROOT, 'target-binding.json'), JSON.stringify({
      selected, bindingIdentity: {entityStore: true, runRegistry: true, gateway: true},
      calls, run, originalError: {code: originalError.code, message: originalError.message},
      incompatiblePeerRefusedBeforeOwner: true, invalidCursorAndLimitRefusedBeforeOwner: true,
      manifest, catalog, unavailable, unknown,
      path: 'original Web bridge -> original WS/HTTP Gateway -> createLocalGateway selected owner',
      controlled: 'Injected RunRegistryPort and entity store; task-private local native config, real original model catalog; no provider call',
      limits: 'Selected method/error/version cases only; generic assembly pre-ready/rollback reused, not actual failure of all factories. No full schema/runtime handler matrix or installed/native acceptance.',
    }, null, 2));
  } finally {
    if (web) await new Promise(resolve => {web.close(resolve); web.closeAllConnections();});
    await runtime?.close();
    await local?.dispose();
    await fs.rm(root, {recursive: true, force: true});
  }
});
