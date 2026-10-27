import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';
import { AGENT_TRANSCRIPT_PROJECTION_NAMES } from '../../src/session/projection/AgentTranscriptProjections.ts';

function rootFor(name) {
  const root = join(process.env.W6_ARTIFACT_ROOT, name);
  mkdirSync(root, { recursive: true });
  return root;
}

test('W6 native storage rejects stale projection definition and source anchor without rewriting authority', async () => {
  const root = rootFor('projection');
  const options = { projectRoot: root, pilotHome: root, sessionId: 'projection-session' };
  const storage = createAgentProjectSessionStorage(options);
  await storage.restore();
  await storage.transcript.recordSessionMetadata(options.sessionId, 'first', { title: 'original-first' });
  await storage.flush();
  const oldCheckpoint = JSON.parse(readFileSync(storage.projectionCheckpointPath, 'utf8'));
  await storage.transcript.recordSessionMetadata(options.sessionId, 'second', { title: 'original-second' });
  await storage.dispose();
  const originalBytes = readFileSync(storage.transcriptPath, 'utf8');
  const latest = JSON.parse(readFileSync(storage.projectionCheckpointPath, 'utf8'));
  const metadataName = AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata;
  const cases = [
    { name: 'valid-prefix-plus-tail', checkpoint: oldCheckpoint },
    { name: 'stale-definition', checkpoint: { ...latest, projections: { ...latest.projections,
      [metadataName]: { ...latest.projections[metadataName], version: latest.projections[metadataName].version + 1,
        state: { title: 'wrong-cached-title' } } } } },
    { name: 'wrong-source-anchor', checkpoint: { ...latest, anchor: { ...latest.anchor, entryId: 'foreign-anchor' },
      projections: { ...latest.projections, [metadataName]: { ...latest.projections[metadataName], state: { title: 'wrong-cached-title' } } } } },
  ];
  const observations = [];
  for (const variant of cases) {
    writeFileSync(storage.projectionCheckpointPath, JSON.stringify(variant.checkpoint) + '\n');
    const inputCache = readFileSync(storage.projectionCheckpointPath, 'utf8');
    const restored = createAgentProjectSessionStorage(options);
    try {
      const history = await restored.restore();
      assert.equal(history.entries.length, 2);
      const metadata = restored.projections.snapshot([metadataName]).values[metadataName];
      assert.equal(metadata.title, 'original-second');
      assert.equal(readFileSync(storage.transcriptPath, 'utf8'), originalBytes);
      assert.equal(readFileSync(storage.projectionCheckpointPath, 'utf8'), inputCache, 'restore must not publish a repair write');
      observations.push({ name: variant.name, title: metadata.title, entries: history.entries.length, transcriptUnchanged: true });
    } finally { await restored.dispose(); }
    assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), false);
    const refreshed = JSON.parse(readFileSync(storage.projectionCheckpointPath, 'utf8'));
    assert.equal(refreshed.projections[metadataName].version, latest.projections[metadataName].version);
    assert.equal(refreshed.anchor.entryId, latest.anchor.entryId);
    assert.equal(readFileSync(storage.transcriptPath, 'utf8'), originalBytes);
  }
  const evidence = { observations, originalEntries: 2, originalBytesUnchanged: true,
    restoreDoesNotWriteCache: true, explicitDisposeRefreshesCache: true,
    boundary: 'Actual native storage/default projection registry with controlled on-disk cache variants. Same-process reopen,metadata projection only;no full turn,all projection versions,process crash or remote persistence.' };
  writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log('W6_NATIVE_PROJECTION_FORK ' + JSON.stringify(evidence));
});

test('W6 production Gateway fork preserves exact cut then parent and child write independently', { timeout: 20000 }, async () => {
  const root = rootFor('fork');
  writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models: { test: {} }\n');
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_TELEMETRY_DISABLED: '1' } });
  let parent, child;
  try {
    await local.ready;
    parent = local.registry.createPersistentSessionStorage(root, 'fork-parent');
    await parent.restore();
    await parent.transcript.recordAcceptedInput('fork-parent', 'source-turn',
      [{ role: 'user', content: [{ type: 'text', text: 'original-parent-input' }] }]);
    await parent.transcript.recordDurableMessage('fork-parent', 'source-turn',
      { role: 'assistant', content: [{ type: 'text', text: 'original-parent-answer' }] });
    await parent.transcript.recordAcceptedInput('fork-parent', 'later-source-turn',
      [{ role: 'user', content: [{ type: 'text', text: 'excluded-later-input' }] }]);
    await parent.transcript.recordDurableMessage('fork-parent', 'later-source-turn',
      { role: 'assistant', content: [{ type: 'text', text: 'excluded-later-answer' }] });
    const source = await parent.persistence.load();
    const cut = source.entries.find(row => row.type === 'assistant_message');
    assert.ok(cut?.entryId);
    await parent.dispose();
    const beforeFork = readFileSync(parent.transcriptPath, 'utf8');
    const result = await local.gateway.forkSession({ projectKey: root, sessionKey: 'fork-parent', fromEntryId: cut.entryId });
    assert.notEqual(result.newSessionKey, 'fork-parent');
    assert.equal(result.prefillText, '');
    assert.equal(readFileSync(parent.transcriptPath, 'utf8'), beforeFork);
    parent = local.registry.createPersistentSessionStorage(root, 'fork-parent');
    child = local.registry.createPersistentSessionStorage(root, result.newSessionKey);
    await parent.restore(); await child.restore();
    const childBefore = await child.persistence.load();
    const carried = childBefore.entries.filter(row => row.type === 'accepted_input' || row.type === 'assistant_message');
    assert.equal(carried.length, 2);
    assert.ok(childBefore.entries.every(row => row.sessionId === result.newSessionKey));
    assert.deepEqual(carried.map(row => row.entryId), source.entries.filter(row => row.sequence <= cut.sequence).map(row => row.entryId));
    assert.ok(JSON.stringify(carried).includes('original-parent-input'));
    assert.ok(JSON.stringify(carried).includes('original-parent-answer'));
    assert.equal(childBefore.entries.some(row => row.turnId === 'later-source-turn'), false);
    assert.doesNotMatch(JSON.stringify(childBefore.entries), /excluded-later-input|excluded-later-answer/);
    await parent.transcript.recordSessionMetadata('fork-parent', 'parent-next', { title: 'parent-only-update' });
    const parentAfter = readFileSync(parent.transcriptPath, 'utf8');
    await child.transcript.recordSessionMetadata(result.newSessionKey, 'child-next', { title: 'child-only-update' });
    assert.equal(readFileSync(parent.transcriptPath, 'utf8'), parentAfter);
    const parentHistory = await parent.persistence.load(), childHistory = await child.persistence.load();
    assert.equal(parentHistory.entries.some(row => row.turnId === 'child-next'), false);
    assert.equal(childHistory.entries.some(row => row.turnId === 'parent-next'), false);
    assert.equal(childHistory.entries.at(-1).parentEntryId, childBefore.entries.at(-1).entryId);
    assert.equal(parentHistory.entries.at(-1).parentEntryId, source.entries.at(-1).entryId);
    const parentPage = await local.gateway.entitiesQuery({ projectId: root, sessionId: 'fork-parent', entityType: 'session.entry' });
    const childPage = await local.gateway.entitiesQuery({ projectId: root, sessionId: result.newSessionKey, entityType: 'session.entry' });
    assert.equal(parentPage.completeness, 'complete');
    assert.equal(childPage.completeness, 'complete');
    assert.notEqual(parentPage.records[0].eventId, childPage.records[0].eventId);
    assert.ok(childPage.records.every(row => row.correlation.sessionId === result.newSessionKey));
    assert.deepEqual(childHistory.entries.slice(0, childBefore.entries.length), childBefore.entries);
    await parent.dispose(); await child.dispose();
    assert.equal(existsSync(parent.transcriptPath + '.writer.lock'), false);
    assert.equal(existsSync(child.transcriptPath + '.writer.lock'), false);
    const evidence = { parentSession: 'fork-parent', childSession: result.newSessionKey,
      cut: { entryId: cut.entryId, sequence: cut.sequence }, carriedEntryIds: carried.map(row => row.entryId),
      parentUnchangedByFork: true, carriedSourceEntryIdsPreserved: true, childSessionIdentityRetargeted: true,
      laterSourceTurnExcluded: true,
      parentEntries: parentHistory.entries.length, childEntries: childHistory.entries.length,
      independentAppends: true, parentChainRetained: true, childChainRetained: true,
      distinctQueryEventIdentity: true, parentAndChildLocksReleased: true,
      boundary: 'Production Gateway fork/private history bundle/native fork Port;recorder-authored accepted input and assistant answer,no executed AgentLoop. Original entry IDs are retained as carried source identity while session-scoped query IDs differ. No live lease/tool/iterator copied or executed;not remote effects,all artifacts,crash or full fork recovery.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_NATIVE_PROJECTION_FORK ' + JSON.stringify(evidence));
  } finally { await child?.dispose(); await parent?.dispose(); await local.dispose(); }
});
