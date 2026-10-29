import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {RuntimeEntityStore} from '../../src/agent/runtime/observation/EntityTracking.ts';

test('W8 batch2 actual factory rollback confirms only after the acquired provider cleanup settles', async () => {
  const root = await fs.mkdtemp(path.join(process.env.TMPDIR, 'w8-b2-rollback-'));
  let release, entered, finished;
  const held = new Promise(resolve => { release = resolve; });
  const disposing = new Promise(resolve => { entered = resolve; });
  const rolledBack = new Promise(resolve => { finished = resolve; });
  const records = [];
  const entityStore = new RuntimeEntityStore();
  const emit = entityStore.emit.bind(entityStore);
  entityStore.emit = record => {
    records.push(structuredClone(record));
    emit(record);
    if (record.name === 'gateway.boot' && record.data.entityChange?.action === 'rollback'
      && record.data.entityChange.phase === 'confirmed') finished();
  };
  const original = new Error('original actual factory failure after watchers');
  let acquired = 0, cleanupCalls = 0, cleanupSettled = false, modelCalls = 0;
  try {
    await fs.writeFile(path.join(root, 'pilotdeck.yaml'), [
      'schemaVersion: 1', 'agent: { model: test/test }', 'model:', '  providers:',
      '    test:', '      protocol: openai', '      url: http://127.0.0.1:1/v1',
      '      apiKey: w8-fixture', '      models:', '        test: {}', '',
    ].join('\n'));
    assert.throws(() => createLocalGateway({projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
      entityStore, env: {PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1'},
      modelInvocationProviderFactory: () => {
        acquired++;
        return [{providerId: 'test',
          async *stream() { modelCalls++; assert.fail('no model request'); },
          async complete() { modelCalls++; assert.fail('no model request'); },
          getCapabilities: () => ({supportsToolUse: true, supportsStreaming: true,
            supportsParallelToolCalls: false, supportsThinking: false, supportsJsonSchema: false,
            supportsSystemPrompt: true, supportsPromptCache: false,
            maxContextTokens: 8192, maxOutputTokens: 1024}),
          getMultimodal: () => ({input: ['text']}), getProviderProtocol: () => 'openai',
          getProviderBaseUrl: () => 'http://127.0.0.1:1/v1',
          async dispose() { cleanupCalls++; entered(); await held; cleanupSettled = true; },
        }];
      },
      __testFailAfterBootstrapWatchers: () => { throw original; },
    }), error => error === original);
    await disposing;
    assert.deepEqual([acquired, cleanupCalls, cleanupSettled, modelCalls], [1, 1, false, 0]);
    const rollback = () => records.filter(record => record.name === 'gateway.boot'
      && record.data.entityChange?.action === 'rollback');
    assert.deepEqual(rollback().map(record => record.data.entityChange.phase), ['started']);
    assert.equal(records.some(record => record.name === 'gateway.boot'
      && record.data.entityChange?.action === 'boot' && record.data.entityChange.phase === 'confirmed'), false);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual([cleanupCalls, cleanupSettled], [1, false]);
    release();
    await rolledBack;
    assert.deepEqual(rollback().map(record => record.data.entityChange.phase), ['started', 'confirmed']);
    assert.deepEqual([cleanupCalls, cleanupSettled, modelCalls], [1, true, 0]);
    await fs.writeFile(path.join(process.env.W8_ARTIFACT_ROOT, 'factory-rollback.json'), JSON.stringify({
      acquired, cleanupCalls, cleanupSettled, modelCalls, originalConstructionErrorIdentity: true,
      noBootConfirmed: true, rollback: rollback(),
      scope: 'Actual createLocalGateway after-watchers failure and original boot inventory with one injected held provider disposer',
      limits: 'No full physical watcher close/order or incompatible selected capability/version acceptance; observation is copied owner confirmation, not a returned rollback Promise',
    }, null, 2));
  } finally {
    release();
    await fs.rm(root, {recursive: true, force: true});
  }
});
