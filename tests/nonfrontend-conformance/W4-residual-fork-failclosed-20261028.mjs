import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const load = file => import(pathToFileURL(join(process.env.W4_CANDIDATE_ROOT, 'src', file)));
const { createAgentProjectSessionStorage } = await load('session/storage/ProjectSessionStorage.js');
const { nodeProjectSessionForkPort: port } = await load('session/fork/NodeProjectSessionForkPort.js');

async function fixture() {
  const root = await mkdtemp(join(process.env.W4_ARTIFACT_ROOT, 'fork-failclosed-'));
  const scope = { projectRoot: root, pilotHome: root, sourceSessionId: 'source', operationId: 'operation' };
  const storage = createAgentProjectSessionStorage({ ...scope, sessionId: 'source' });
  await storage.restore();
  await storage.transcript.recordSessionMetadata('source', 'initial', { title: 'source' });
  const entries = (await storage.events.read()).entries;
  const cut = { entryId: entries[0].entryId, sequence: entries[0].sequence };
  const payload = { fromEntryId: cut.entryId, resumeAt: false, restoreFiles: false };
  const plan = { sourcePosition: cut, targetSessionId: 'target',
    result: { newSessionKey: 'target', prefillText: '', carriedMessageCount: 0 } };
  return { root, scope, storage, entries, cut, payload, plan };
}

test('W4 fork completed receipt with missing native target stays unknown without recreating it', async () => {
  const f = await fixture();
  await port.prepareOperation({ ...f.scope, sourceStorage: f.storage, payload: f.payload, plan: f.plan });
  await port.fork({ ...f.scope, targetSessionId: 'target', sourcePosition: f.cut,
    entries: f.entries.map(entry => ({ ...entry, sessionId: 'target' })) });
  const result = { ...f.plan.result, auxiliary: { completeness: 'complete', scopes: [] } };
  await port.completeOperation({ ...f.scope, sourceStorage: f.storage, result });
  const transcript = f.storage.transcriptPath;
  const target = join(f.storage.chatDir, 'target.jsonl');
  const chatDir = f.storage.chatDir;
  await f.storage.dispose();
  assert.equal((await port.queryOperation(f.scope)).status, 'completed');
  await rm(target);
  const before = await readFile(transcript);
  const names = await readdir(chatDir);
  for (let attempt = 0; attempt < 2; attempt++) {
    const state = await port.queryOperation(f.scope);
    assert.equal(state.status, 'result_unknown');
    assert.equal(state.result, undefined);
    assert.equal(state.operationId, f.scope.operationId);
    assert.equal(state.plan.targetSessionId, 'target');
    assert.ok((await readFile(transcript)).equals(before));
    assert.deepEqual(await readdir(chatDir), names);
  }
});

test('W4 fork incomplete target stays pending and damaged source explicitly refuses an absence query', async () => {
  const f = await fixture();
  await port.prepareOperation({ ...f.scope, sourceStorage: f.storage, payload: f.payload, plan: f.plan });
  await assert.rejects(port.completeOperation({ ...f.scope, sourceStorage: f.storage, result: f.plan.result }),
    /target is not published/);
  const transcript = f.storage.transcriptPath;
  const chatDir = f.storage.chatDir;
  await f.storage.dispose();
  const before = await readFile(transcript);
  assert.equal((await port.queryOperation(f.scope)).status, 'pending');
  assert.equal((await port.queryOperation({ ...f.scope, operationId: 'absent' })).status, 'not_found');
  assert.ok((await readFile(transcript)).equals(before));
  await appendFile(transcript, '{broken-json\n');
  const damaged = await readFile(transcript);
  const names = await readdir(chatDir);
  for (const operationId of ['operation', 'absent']) {
    await assert.rejects(port.queryOperation({ ...f.scope, operationId }),
      /Session transcript has error diagnostics; recovery refused/);
  }
  assert.ok((await readFile(transcript)).equals(damaged));
  assert.deepEqual(await readdir(chatDir), names);
});

test('W4 fork invalid scope and mismatched borrowed native layout reject before original writes', async () => {
  const f = await fixture();
  const transcript = f.storage.transcriptPath;
  const before = await readFile(transcript);
  const wrongChatDir = join(f.root, 'other-chat');
  await mkdir(wrongChatDir);
  await assert.rejects(port.queryOperation({ ...f.scope, operationId: '' }), TypeError);
  await assert.rejects(port.prepareOperation({ ...f.scope, chatDir: wrongChatDir,
    sourceStorage: f.storage, payload: f.payload, plan: f.plan }), /selected native layout/);
  assert.deepEqual(await readdir(wrongChatDir), []);
  assert.ok((await readFile(transcript)).equals(before));
  // The rejected borrower did not close the original writer.
  await f.storage.transcript.recordSessionMetadata('source', 'after-rejection', { title: 'still-owned' });
  assert.equal((await f.storage.events.read()).entries.length, f.entries.length + 1);
  await f.storage.dispose();
});
