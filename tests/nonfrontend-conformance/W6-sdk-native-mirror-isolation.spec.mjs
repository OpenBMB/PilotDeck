import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { FileSessionStore } from '../../packages/sdk/src/session-store.ts';
import { createEmbeddedPilotDeckClient } from '../../packages/sdk/src/embedded.ts';
import { createEmbeddedGatewayEndpoint } from '../../src/gateway/server/EmbeddedGatewayEndpoint.ts';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';

test('SDK mirror replace append delete cannot rewrite actual saved Session facts or Gateway query receipts', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'project');
  const pilotHome = root, sessionId = 'selected-native-turn-session';
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models: { test: {} }\n');
  const local = createLocalGateway({ projectRoot: root, pilotHome,
    env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_TELEMETRY_DISABLED: '1' } });
  let client;
  try {
    await local.ready;
    const storage = local.registry.createPersistentSessionStorage(root, sessionId);
    mkdirSync(storage.transcriptPath.slice(0, storage.transcriptPath.lastIndexOf('/')), { recursive: true });
    const sourceBytes = readFileSync(process.env.W6_NATIVE_HISTORY);
    writeFileSync(storage.transcriptPath, sourceBytes);
    const native = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId });
    assert.equal(native.entries.length, 47);
    const tool = native.entries.filter(row => row.type === 'tool_result');
    const turns = native.entries.filter(row => row.type === 'turn_result');
    assert.equal(tool.length, 1); assert.equal(turns.length, 2);
    assert.ok(tool[0].runtimeCommit?.receiptId);
    assert.ok(turns.every(row => row.runtimeCommit?.receiptId && row.result.type === 'success'));
    const mirrorRoot = join(process.env.W6_ARTIFACT_ROOT, 'mirror');
    const mirror = new FileSessionStore({ rootDir: mirrorRoot });
    const key = { projectKey: root, sessionId };
    const token = 'w6-local-mirror-isolation';
    client = createEmbeddedPilotDeckClient({ projectKey: root, sessionStore: mirror,
      connection: { endpoint: createEmbeddedGatewayEndpoint({ gateway: local.gateway, token }), token } });
    const messages = await client.sessions.messages(sessionId);
    const archive = await client.sessions.exportTranscript(sessionId);
    const entityInput = { projectId: root, sessionId, entityType: 'session.entry', limit: 100 };
    const entities = await local.gateway.entitiesQuery(entityInput);
    assert.equal(entities.completeness, 'complete'); assert.equal(entities.durability, 'durable');
    assert.ok(messages.length > 0); assert.ok(archive.messages.length > 0);
    assert.doesNotMatch(JSON.stringify([messages, archive]), /mirror-forged/);
    const snapshots = [];
    const unchanged = async phase => {
      assert.deepEqual(await client.sessions.messages(sessionId), messages);
      assert.deepEqual(await client.sessions.exportTranscript(sessionId), archive);
      const after = await local.gateway.entitiesQuery(entityInput);
      assert.deepEqual(after.records, entities.records);
      assert.equal(after.completeness, 'complete');
      const saved = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId });
      assert.deepEqual(saved.entries, native.entries);
      assert.deepEqual(readFileSync(storage.transcriptPath), sourceBytes);
      assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), false);
      snapshots.push({ phase, entries: saved.entries.length, messages: messages.length,
        originalNativeBytesAndReceiptsRetained: true, queryRecordsUnchanged: true });
    };
    const forged = { schemaVersion: 1, key, mtime: 1,
      entries: [{ type: 'sdk_event', uuid: tool[0].entryId, text: 'mirror-forged-tool-success',
        runtimeCommit: { receiptId: 'mirror-forged-receipt' } }] };
    await mirror.importSession(forged, { mode: 'replace' });
    assert.equal((await mirror.load(key))[0].text, 'mirror-forged-tool-success');
    forged.entries[0].text = 'caller-late-forged';
    await unchanged('replace');
    await mirror.append(key, [{ type: 'sdk_event', uuid: 'mirror-added', text: 'mirror-forged-later' }]);
    assert.equal((await mirror.load(key)).length, 2);
    const exported = await mirror.exportSession(key);
    exported.entries[0].text = 'export-late-forged';
    assert.equal((await mirror.load(key))[0].text, 'mirror-forged-tool-success');
    await unchanged('append-and-export-mutation');
    await mirror.delete(key); assert.equal(await mirror.load(key), null);
    await unchanged('delete');
    await client.close(); client = undefined;
    await unchangedAfterClose();
    async function unchangedAfterClose() {
      assert.deepEqual(readFileSync(storage.transcriptPath), sourceBytes);
      assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId })).entries, native.entries);
      assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), false);
    }
    const evidence = { snapshots, entries: native.entries.length, toolResults: tool.length, turnResults: turns.length,
      originalToolReceipt: tool[0].runtimeCommit.receiptId, originalTurnReceipts: turns.map(row => row.runtimeCommit.receiptId),
      mirroredForgedReceiptNeverAdmitted: true, originalBytesPreserved: true, readsAcquireNoWriter: true,
      boundary: 'Reuses byte-exact closed history of prior actual default-sidecar/selected-HTTP Session turn and separate-process followup. Current native Gateway/embedded SDK read-only query;no new turn/provider dispatch,installed package,remote effect or crash guarantee.' };
    writeFileSync(join(process.env.W6_ARTIFACT_ROOT, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_SDK_NATIVE_MIRROR_ISOLATION ' + JSON.stringify(evidence));
  } finally { await client?.close(); await local.dispose(); }
});
