import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { getPilotProjectChatDir } from '../../src/pilot/index.js';

const root = process.env.W6_ARTIFACT_ROOT; assert.ok(root);
for (const operation of ['rename', 'delete', 'export', 'artifact', 'restore', 'entity', 'rewind', 'clear-recovered', 'subagent-history', 'archive-entries']) {
  test(`W5 0905 actual migrated ${operation} waits original invalid storage rollback`, async () => {
    const home = await mkdtemp(join(root, 'host-' + operation + '-'));
    await writeFile(join(home, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        test: {}\nextension:\n  builtinPluginsEnabled:\n    funasr: false\n');
    let entered!: () => void, release!: () => void, acquired = 0, disposed = 0;
    const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
    const local = createLocalGateway({ projectRoot: home, pilotHome: home, nativeSessionStorage: {
      getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
      createSessionStorage(value) {
        acquired++; const selected = createAgentProjectSessionStorage({ ...value, storageProvider: { create: () => ({
          persistence: { load: async () => ({ entries: [], diagnostics: [] }), append: async () => {}, flush: async () => {} },
          projectionCheckpointStore: { load: async () => undefined, save: async () => {} },
        }) } });
        const invalid = { ...selected, chatDir: 'relative', async dispose() { assert.equal(this, invalid); disposed++; entered(); await gate; await selected.dispose(); } };
        return invalid;
      },
    } });
    const input = { projectKey: home, sessionKey: 'original' };
    const run = async () => {
      if (operation === 'rename') return local.gateway.renameSession!({ ...input, value: 'Original' });
      if (operation === 'delete') return local.gateway.deleteSession!(input);
      if (operation === 'export') return local.gateway.exportSessionTranscript!(input);
      if (operation === 'artifact') return local.gateway.nativeArchiveArtifact!({ ...input, artifactName: 'original.txt' });
      if (operation === 'restore') return local.gateway.restoreSessionTranscript!({ ...input, archive: { schemaVersion: 1, format: 'portable_text_messages', messages: [{ role: 'user', text: 'Original' }] } });
      if (operation === 'entity') return local.gateway.entitiesQueryV2!({ projectId: home, sessionId: 'original', entityType: 'session.entry', limit: 1 });
      if (operation === 'rewind') return local.registry.rewindFilesForSdk({ ...input, messageId: 'original' } as never);
      if (operation === 'clear-recovered') return local.registry.clearRecoveredUserDialogsForSdk(home, 'original');
      if (operation === 'subagent-history') return local.gateway.readSubagentMessages!({ ...input, subagentId: 'original' } as never);
      return local.gateway.nativeArchiveEntries!({ ...input, limit: 1 });
    };
    let settled = false; const pending = run().then(value => ({ value }), error => ({ error })); void pending.then(() => { settled = true; });
    try {
      await Promise.race([began, pending.then(result => { throw new Error('Host settled before original rollback: ' + String('error' in result ? result.error : result.value)); })]);
      await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); assert.equal(acquired, 1); assert.equal(disposed, 1);
      release(); const result = await pending; assert.ok('error' in result); assert.equal(disposed, 1);
      const error = result.error as Error & { cause?: unknown };
      assert.match(String(error.cause ?? error), /non-absolute chatDir/);
    } finally { release(); await pending; await local.dispose(); }
  });
}
