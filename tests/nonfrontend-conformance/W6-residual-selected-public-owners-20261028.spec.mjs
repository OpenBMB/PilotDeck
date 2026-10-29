import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.ts';
import { forkSession, prepareLastTurnReplacement, queryForkOperation } from '../../packages/sdk/src/client.ts';

test('W6 public Gateway and SDK retain selected fork and replacement owner refusals', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'public-owner');
  await mkdir(root, { recursive: true });
  await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n');
  const forkError = new Error('W6_SELECTED_FORK_REFUSED');
  const replacementError = new Error('W6_SELECTED_REPLACEMENT_REFUSED');
  const calls = [];
  const fork = {
    async fork(input) {
      assert.equal(this, fork);
      calls.push({ operation: 'fork', source: input.sourceSessionId, target: input.targetSessionId });
      throw forkError;
    },
    async queryOperation(input) {
      assert.equal(this, fork);
      calls.push({ operation: 'query', id: input.operationId });
      return { operationId: input.operationId, status: 'result_unknown' };
    },
  };
  const replacement = {
    recover() { return { committed: 0, rolledBack: 0, cleaned: 0, failures: [] }; },
    async prepare(input) {
      assert.equal(this, replacement);
      calls.push({ operation: 'prepare', source: input.sessionId });
      throw replacementError;
    },
    async finalize() { throw new Error('Unexpected selected finalize'); },
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    sessionForkPort: fork, sessionReplacementPort: replacement,
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  let server;
  try {
    await local.ready;
    const source = local.registry.createPersistentSessionStorage(root, 'selected-source');
    await source.restore();
    await source.transcript.recordAcceptedInput('selected-source', 'original-turn',
      [{ role: 'user', content: [{ type: 'text', text: 'original input' }] }]);
    await source.transcript.recordDurableMessage('selected-source', 'original-turn',
      { role: 'assistant', content: [{ type: 'text', text: 'original answer' }] });
    const entries = (await source.persistence.load()).entries;
    await source.dispose();
    const before = await readFile(source.transcriptPath);
    const cut = entries.find(entry => entry.type === 'assistant_message').entryId;
    await assert.rejects(local.gateway.forkSession({ projectKey: root, sessionKey: 'selected-source', fromEntryId: cut }),
      error => error === forkError);
    await assert.rejects(local.gateway.replaceLastTurn({ projectKey: root, sessionKey: 'selected-source',
      expectedTurnId: 'original-turn', replacementTurnId: '99999999-9999-4999-8999-999999999999' }),
    error => error === replacementError);
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w6-selected-owner' });
    const options = { gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root, timeoutMs: 5000 };
    await assert.rejects(forkSession('selected-source', { ...options, fromEntryId: cut }), /W6_SELECTED_FORK_REFUSED/);
    await assert.rejects(prepareLastTurnReplacement('selected-source', { ...options, expectedTurnId: 'original-turn' }),
      /W6_SELECTED_REPLACEMENT_REFUSED/);
    assert.deepEqual(await queryForkOperation('selected-source', 'selected-query', options),
      { operationId: 'selected-query', status: 'result_unknown' });
    assert.deepEqual(calls.map(call => call.operation), ['fork', 'prepare', 'fork', 'prepare', 'query']);
    assert.ok(before.equals(await readFile(source.transcriptPath)));
    console.log('W6_PUBLIC_OWNER ' + JSON.stringify({ calls, sourceUnchanged: true, directErrorIdentity: true,
      sdkWireRefusal: true, selectedUnknownPreserved: true, modelRequests: 0 }));
  } finally { await server?.close(); await local.dispose(); }
});
