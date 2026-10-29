import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';

test('W5 actual session factory publishes the selected tool catalogue and dependencies', async () => {
  const root = await mkdtemp(join(process.env.TMPDIR, 'w5-tools-publication-'));
  await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models: { test: {} }\n');
  const captures = [];
  let loopCreates = 0;
  let modelCalls = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { ...process.env, PILOT_HOME: root, HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' },
    __testObserveModuleAssemblyRecords: records => captures.push(records),
    __testModelFactory: () => ({
      async *stream() { modelCalls++; assert.fail('Publication must not call model'); },
      async complete() { modelCalls++; assert.fail('Publication must not call model'); },
      getCapabilities: () => ({ maxContextTokens: 128000, maxOutputTokens: 8192,
        supportsToolUse: true, supportsPromptCaching: false }),
      getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai',
      getProviderBaseUrl: () => undefined,
    }),
    __testAgentLoopFactory: () => {
      loopCreates++;
      return { snapshotFileState: () => ({}), async *run() { assert.fail('Publication must not execute turn'); } };
    },
  });
  let handle;
  try {
    await local.ready;
    handle = await local.registry.createSession({ sessionKey: 'tools-publication-session', projectKey: root, channelKey: 'test' });
    assert.equal(handle.state, 'active');
    assert.equal(loopCreates, 1);
    assert.equal(modelCalls, 0);
    const records = captures.at(-1) ?? [];
    const catalogue = records.find(record => record.instanceId === 'session-tool-catalogue');
    assert.ok(catalogue, 'Missing published session-tool-catalogue');
    assert.equal(catalogue.scope.kind, 'session');
    assert.equal(catalogue.scope.id, 'tools-publication-session');
    assert.deepEqual(catalogue.requires.slice(0, 2).map(item => item.providerId),
      ['session-mcp-composer', 'session-extension-resolver']);
    for (const id of ['session-tool-catalogue', 'session-mcp-composer', 'session-extension-resolver']) {
      assert.equal(records.filter(record => record.instanceId === id).length, 1);
    }
    console.log('W5_TOOLS_PUBLICATION ' + JSON.stringify({ loopCreates, modelCalls, sessionState: handle.state,
      catalogue, dependencies: records.filter(record => ['session-mcp-composer', 'session-extension-resolver'].includes(record.instanceId)) }));
  } finally {
    await handle?.dispose('publication_review');
    await local.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
