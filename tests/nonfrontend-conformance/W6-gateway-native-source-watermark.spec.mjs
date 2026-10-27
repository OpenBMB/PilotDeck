import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';

function prepare(name) {
  const root = join(process.env.W6_ARTIFACT_ROOT, name);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models: { test: {} }\n');
  const options = { projectRoot: root, pilotHome: root,
    env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_TELEMETRY_DISABLED: '1' } };
  return { root, options };
}

test('W6 original Gateway native source preserves anchored pages through append and cold reopen', { timeout: 20000 }, async () => {
  const { root, options } = prepare('snapshot');
  let local = createLocalGateway(options), storage;
  try {
    await local.ready;
    storage = local.registry.createPersistentSessionStorage(root, 'watermark-session');
    await storage.restore();
    for (const turn of ['one', 'two', 'three']) {
      await storage.transcript.recordSessionEvent('watermark-session', turn,
        { type: 'session_metadata', metadata: { title: 'private-' + turn } });
    }
    const input = { projectId: root, sessionId: 'watermark-session', entityType: 'session.entry', limit: 1 };
    const first = await local.gateway.entitiesQuery(input);
    assert.equal(first.completeness, 'complete');
    assert.equal(first.durability, 'durable');
    assert.ok(first.nextCursor);
    const secondInput = { ...input, cursor: first.nextCursor };
    const second = await local.gateway.entitiesQuery(secondInput);
    assert.equal(second.records[0].producerSequence, 2);
    const before = readFileSync(storage.transcriptPath, 'utf8');
    const owner = readFileSync(storage.transcriptPath + '.writer.lock', 'utf8');
    await storage.transcript.recordSessionEvent('watermark-session', 'four',
      { type: 'session_metadata', metadata: { title: 'private-four' } });
    const appended = readFileSync(storage.transcriptPath, 'utf8');
    const repeated = await local.gateway.entitiesQuery(secondInput);
    assert.deepEqual(repeated.records, second.records);
    const last = await local.gateway.entitiesQuery({ ...input, cursor: repeated.nextCursor });
    assert.equal(last.records[0].producerSequence, 3);
    assert.equal(last.nextCursor, undefined);
    assert.equal(readFileSync(storage.transcriptPath, 'utf8'), appended);
    assert.equal(readFileSync(storage.transcriptPath + '.writer.lock', 'utf8'), owner);
    await assert.rejects(local.gateway.entitiesQuery({ ...secondInput, limit: 2 }), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
    await assert.rejects(local.gateway.entitiesQuery({ ...secondInput, sessionId: 'foreign-session' }), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
    await assert.rejects(local.gateway.entitiesQuery({ ...secondInput, projectId: join(root, 'foreign-project') }), { code: 'ENTITY_SCOPE_DENIED' });
    assert.doesNotMatch(JSON.stringify([first, second, last]), /private-one|private-two|private-three|private-four/);
    await storage.dispose();
    assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), false);
    await local.dispose();
    local = createLocalGateway(options);
    await local.ready;
    await assert.rejects(local.gateway.entitiesQuery(secondInput), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
    const fresh = await local.gateway.entitiesQuery({ ...input, limit: 10 });
    assert.deepEqual(fresh.records.map(row => row.producerSequence), [1, 2, 3, 4]);
    assert.equal(fresh.records[1].eventId, second.records[0].eventId);
    assert.equal(fresh.records[1].producerId, second.records[0].producerId);
    assert.equal(readFileSync(storage.transcriptPath, 'utf8'), appended);
    assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), false);
    const evidence = { originalBytes: before.length, appendedBytes: appended.length,
      anchoredSequences: [first.records[0].producerSequence, second.records[0].producerSequence, last.records[0].producerSequence],
      freshSequences: fresh.records.map(row => row.producerSequence), coldOriginalEventId: fresh.records[1].eventId,
      appendDoesNotAdvanceOldCursor: true, originalWriterLockUnchanged: true, coldReadsAcquireNoWriter: true,
      oldCoordinatorCursorRefused: true, scopeAndLimitRefusals: true, originalBytesUnchangedByReads: true,
      boundary: 'Original Gateway entitiesQuery/native owner metadata facts. Cold reopen is a new Gateway in same Node process;encrypted coordinator cursor intentionally unavailable after recreation. No turn/tool/provider call,remote durability,retention contract or cross-process query claim.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_GATEWAY_SOURCE_WATERMARK ' + JSON.stringify(evidence));
  } finally { await storage?.dispose(); await local.dispose(); }
});

test('W6 original Gateway native source reports lost anchor sequence gap and future format without repair writes', { timeout: 20000 }, async () => {
  const { root, options } = prepare('gaps');
  const local = createLocalGateway(options);
  let storage;
  try {
    await local.ready;
    storage = local.registry.createPersistentSessionStorage(root, 'watermark-session');
    await storage.restore();
    for (const turn of ['one', 'two', 'three']) {
      await storage.transcript.recordSessionEvent('watermark-session', turn,
        { type: 'session_metadata', metadata: { title: 'private-' + turn } });
    }
    await storage.dispose();
    const path = storage.transcriptPath, original = readFileSync(path, 'utf8');
    writeFileSync(join(root, 'original-source.jsonl'), original);
    const encoded = original.trim().split('\n').map(JSON.parse);
    const input = { projectId: root, sessionId: 'watermark-session', entityType: 'session.entry', limit: 1 };
    const first = await local.gateway.entitiesQuery(input);
    assert.ok(first.nextCursor);
    const truncated = encoded.slice(0, -1).map(JSON.stringify).join('\n') + '\n';
    writeFileSync(path, truncated);
    const lost = await local.gateway.entitiesQuery({ ...input, cursor: first.nextCursor });
    assert.equal(lost.completeness, 'incomplete');
    assert.deepEqual(lost.reasons, ['session_cursor_anchor_missing']);
    assert.deepEqual(lost.records, []);
    assert.equal(readFileSync(path, 'utf8'), truncated);
    assert.equal(existsSync(path + '.writer.lock'), false);
    const gapBytes = [encoded[0], encoded[2]].map(JSON.stringify).join('\n') + '\n';
    writeFileSync(path, gapBytes);
    const gap = await local.gateway.entitiesQuery({ ...input, limit: 10 });
    assert.equal(gap.completeness, 'incomplete');
    assert.deepEqual(gap.reasons, ['session_sequence_gap']);
    assert.deepEqual(gap.records.map(row => row.producerSequence), [1, 3]);
    assert.equal(readFileSync(path, 'utf8'), gapBytes);
    const future = structuredClone(encoded);
    future.at(-1).transcriptFormatVersion = 2;
    const futureBytes = future.map(JSON.stringify).join('\n') + '\n';
    writeFileSync(path, futureBytes);
    const unsupported = await local.gateway.entitiesQuery({ ...input, limit: 10 });
    assert.equal(unsupported.completeness, 'incomplete');
    assert.deepEqual(unsupported.reasons, ['session_read_diagnostics']);
    assert.deepEqual(unsupported.records, []);
    assert.equal(readFileSync(path, 'utf8'), futureBytes);
    assert.equal(existsSync(path + '.writer.lock'), false);
    writeFileSync(path, original);
    const restored = await local.gateway.entitiesQuery({ ...input, limit: 10 });
    assert.equal(restored.completeness, 'complete');
    assert.deepEqual(restored.records.map(row => row.producerSequence), [1, 2, 3]);
    assert.equal(readFileSync(path, 'utf8'), original);
    const evidence = { lost: { completeness: lost.completeness, reasons: lost.reasons, records: lost.records.length },
      gap: { completeness: gap.completeness, reasons: gap.reasons, sequences: gap.records.map(row => row.producerSequence) },
      future: { completeness: unsupported.completeness, reasons: unsupported.reasons, records: unsupported.records.length },
      explicitFixtureRestore: restored.completeness, readsAcquireNoWriter: true, readsPreserveEveryInput: true,
      boundary: 'Fixture truncates/removes sequence/sets future storage envelope only after original writer closes. Gateway read-only native source reports gaps;fixture explicitly restores original bytes,not product automatic repair. No actual retention system,crash,recovery repair or complete watermark policy.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_GATEWAY_SOURCE_WATERMARK ' + JSON.stringify(evidence));
  } finally { await storage?.dispose(); await local.dispose(); }
});
