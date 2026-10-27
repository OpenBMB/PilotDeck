import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';
import { nodeProjectSessionForkPort as port } from '../../src/session/fork/NodeProjectSessionForkPort.ts';
import { encodeTranscriptEntry } from '../../src/session/transcript/TranscriptFormat.ts';
import { readTranscript } from '../../src/session/transcript/TranscriptReader.ts';

async function fixture(name, relocated = true) {
  const root = path.join(process.env.W1_ARTIFACT_ROOT, name);
  const projectRoot = path.join(root, 'project'), pilotHome = path.join(root, 'home');
  const storageHome = relocated ? path.join(root, 'native-volume') : pilotHome;
  const source = createAgentProjectSessionStorage({ projectRoot, pilotHome: storageHome, sessionId: 'source' });
  await source.transcript.recordSessionMetadata('source', 'initial', { title: 'original source' });
  const entries = (await source.persistence.load()).entries;
  await source.dispose();
  const chatDir = source.chatDir, original = await fs.readFile(source.transcriptPath);
  const cut = { entryId: entries[0].entryId, sequence: entries[0].sequence };
  const input = { projectRoot, pilotHome, chatDir, sourceSessionId: 'source', targetSessionId: 'target',
    sourcePosition: cut, entries: entries.map(entry => ({ ...entry, sessionId: 'target' })) };
  return { root, projectRoot, pilotHome, source, entries, cut, chatDir, original, input };
}

test('XMOD layout original relocated fork uses the owner-resolved source and target directory', async () => {
  const f = await fixture('relocated-fork');
  const result = await port.fork(f.input);
  assert.equal(result.recovery.history.status, 'restored');
  assert.equal(await fs.readFile(path.join(f.chatDir, 'target.jsonl'), 'utf8'), f.input.entries.map(encodeTranscriptEntry).join('\n') + '\n');
  assert.ok(f.original.equals(await fs.readFile(f.source.transcriptPath)));
});

test('XMOD layout original relocated operation prepare complete query share the owner-resolved layout', async () => {
  const f = await fixture('relocated-operation');
  const scope = { projectRoot: f.projectRoot, pilotHome: f.pilotHome, chatDir: f.chatDir, sourceSessionId: 'source', operationId: 'operation' };
  const payload = { fromEntryId: f.cut.entryId, resumeAt: false, restoreFiles: false };
  const plan = { sourcePosition: f.cut, targetSessionId: 'target', result: { newSessionKey: 'target' } };
  assert.equal((await port.prepareOperation({ ...scope, payload, plan })).created, true);
  assert.equal((await port.queryOperation(scope)).status, 'pending');
  await port.fork(f.input);
  assert.equal((await port.completeOperation({ ...scope, result: plan.result })).status, 'completed');
  const before = await fs.readFile(f.source.transcriptPath);
  assert.deepEqual((await port.queryOperation(scope)).result, plan.result);
  assert.equal((await port.prepareOperation({ ...scope, payload, plan })).created, false);
  assert.ok(before.equals(await fs.readFile(f.source.transcriptPath)));
  await fs.rename(path.join(f.chatDir, 'target.jsonl'), path.join(f.chatDir, 'target.saved'));
  assert.equal((await port.queryOperation(scope)).status, 'result_unknown', 'Completed target check must use the same selected layout');
});

for (const relocated of [false, true]) {
  test(`layout controls preserve cut refusal collision encoder auxiliary and rollback ${relocated ? 'relocated' : 'default'}`, async () => {
    const f = await fixture(`controls-${relocated}`, relocated);
    const targetPath = path.join(f.chatDir, 'target.jsonl'), targetDir = path.join(f.chatDir, 'target');
    await assert.rejects(port.fork({ ...f.input, sourcePosition: { ...f.cut, entryId: 'foreign' } }), /source position does not match/);
    assert.equal(existsSync(targetPath), false); assert.equal(existsSync(targetDir), false);
    const subagents = path.join(f.chatDir, 'source', 'subagents');
    await fs.mkdir(subagents, { recursive: true });
    const child = { ...f.entries[0], sessionId: 'child' };
    await fs.writeFile(path.join(subagents, 'child.jsonl'), encodeTranscriptEntry(child) + '\n');
    const originalChild = await fs.readFile(path.join(subagents, 'child.jsonl'));
    const originalError = new Error('original transform refusal'); let calls = 0;
    await assert.rejects(port.fork({ ...f.input, transformAuxiliaryEntry() { calls++; throw originalError; } }), error => error === originalError);
    assert.equal(calls, 1); assert.equal(existsSync(targetPath), false); assert.equal(existsSync(targetDir), false);
    assert.ok(originalChild.equals(await fs.readFile(path.join(subagents, 'child.jsonl'))));
    const result = await port.fork({ ...f.input, transformAuxiliaryEntry(entry) { return { ...entry, turnId: 'retargeted' }; } });
    assert.equal(result.auxiliary.scopes.find(row => row.scope === 'subagents').status, 'copied');
    assert.equal((await readTranscript(path.join(targetDir, 'subagents', 'child.jsonl'))).entries[0].turnId, 'retargeted');
    const targetBytes = await fs.readFile(targetPath);
    await assert.rejects(port.fork(f.input), /already exists/);
    assert.ok(targetBytes.equals(await fs.readFile(targetPath))); assert.ok(f.original.equals(await fs.readFile(f.source.transcriptPath)));
    assert.deepEqual((await fs.readdir(f.chatDir)).filter(name => name.endsWith('.fork.tmp')), []);
    const scope = { projectRoot: f.projectRoot, pilotHome: f.pilotHome, ...(relocated ? { chatDir: f.chatDir } : {}), sourceSessionId: 'source', operationId: 'borrowed-source' };
    const source = createAgentProjectSessionStorage({ ...scope, chatDir: f.chatDir, sessionId: 'source' });
    try {
      await source.restore();
      const prepared = await port.prepareOperation({ ...scope, sourceStorage: source,
        payload: { fromEntryId: f.cut.entryId, resumeAt: false, restoreFiles: false },
        plan: { sourcePosition: f.cut, targetSessionId: 'other', result: { newSessionKey: 'other' } } });
      assert.equal(prepared.created, true);
    } finally { await source.dispose(); }
  });
}

test('native layout rejects relative directories and mismatched or external supplied storage before write', async () => {
  const f = await fixture('layout-refusal');
  await assert.rejects(port.fork({ ...f.input, chatDir: 'relative' }), /absolute/);
  await assert.rejects(port.queryOperation({ ...f.input, operationId: 'invalid', chatDir: '' }), /absolute/);
  assert.throws(() => createAgentProjectSessionStorage({ projectRoot: f.projectRoot, pilotHome: f.pilotHome, chatDir: 'relative', sessionId: 'source' }), /absolute/);
  const storage = createAgentProjectSessionStorage({ projectRoot: f.projectRoot, pilotHome: f.pilotHome, chatDir: f.chatDir, sessionId: 'source' });
  try {
    const input = { ...f.input, operationId: 'mismatch', sourceStorage: storage,
      payload: { fromEntryId: f.cut.entryId, resumeAt: false, restoreFiles: false },
      plan: { sourcePosition: f.cut, targetSessionId: 'target', result: { newSessionKey: 'target' } } };
    for (const sourceStorage of [{ ...storage, transcriptPath: path.join(f.chatDir, 'other.jsonl') }, { ...storage, externalTranscriptStore: true }]) {
      await assert.rejects(port.prepareOperation({ ...input, sourceStorage }), /does not match/);
    }
    assert.ok(f.original.equals(await fs.readFile(f.source.transcriptPath)));
  } finally { await storage.dispose(); }
});
