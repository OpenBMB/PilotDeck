import assert from 'node:assert/strict';
import express from '../../ui/node_modules/express/index.js';
import http from 'node:http';
import test from 'node:test';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.ts';
import { createModuleRuntimeRouter } from '../../ui/server/routes/modules.js';
import { createRemoteHostCapabilities } from '../../ui/server/pilotdeck-host-remote-transport.mjs';
import fs from 'node:fs';
import path from 'node:path';

test('W8 Web HTTP callback preserves an unsupported original request version error', async () => {
  const calls = [];
  const runtime = await startGatewayServer({
    gateway: {},
    host: '127.0.0.1',
    port: 0,
    token: 'w8-http-version-case',
    publicHostCapabilities: principal => ({
      operations: ['model_prepare'],
      async call(operation, input) {
        calls.push({operation, input, principal});
        if (input?.request?.version !== 1) {
          return {
            status: 409,
            headers: {'content-type': 'application/json', 'x-request-id': 'original-version-error'},
            body: {code: 'MODEL_REQUEST_VERSION_UNSUPPORTED', version: input?.request?.version ?? null},
          };
        }
        return {status: 200, body: {data: {prepared: true}}};
      },
    }),
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = {id: 'local'}; next(); });
  app.use('/api/modules', createModuleRuntimeRouter({
    loadConfig: () => ({webui: {staffdeckCopy: {
      enabled: true,
      contract: 'staffdeck.enterprise-copy/v1',
      pilotDeckUserId: 'local',
      tenantId: 'tenant',
      actorUserId: 'actor',
      targetAgentId: 'target',
    }}}),
    getGateway: async () => ({}),
    getHostCapabilities: ({principal, signal}) => createRemoteHostCapabilities({
      url: runtime.wsUrl,
      token: runtime.token,
      principal,
      signal,
    }),
  }));
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const artifactRoot = process.env.W8_ARTIFACT_ROOT;
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/modules/host-capabilities/callback`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({operation: 'model_prepare', input: {request: {version: 2}}}),
    });
    const body = await response.json();
    assert.equal(response.status, 409);
    assert.equal(response.headers.get('x-request-id'), 'original-version-error');
    assert.deepEqual(body, {code: 'MODEL_REQUEST_VERSION_UNSUPPORTED', version: 2});
    assert.deepEqual(calls.map(call => ({operation: call.operation, input: call.input})), [{
      operation: 'model_prepare',
      input: {request: {version: 2}},
    }]);
    assert.equal(body.data, undefined, 'a rejected version must not become a success frame');
    if (artifactRoot) {
      fs.mkdirSync(artifactRoot, {recursive: true});
      fs.writeFileSync(path.join(artifactRoot, 'http-error-version-case.json'), JSON.stringify({
        status: response.status,
        body,
        calls,
        limits: 'One local callback version refusal only; no complete host schema/version matrix or remote producer completion claim.',
      }, null, 2));
    }
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await runtime.close();
  }
});
