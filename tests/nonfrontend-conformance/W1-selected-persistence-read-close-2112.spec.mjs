import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const load = file => import(pathToFileURL(path.join(process.env.W1_SESSION_CANDIDATE, file)));
const { createAgentProjectSessionStorage, readAgentProjectSessionTranscript,
  readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence } = await load('src/session/storage/ProjectSessionStorage.ts');
const options = sessionId => ({ projectRoot: process.env.W1_ARTIFACT_ROOT, pilotHome: process.env.W1_ARTIFACT_ROOT, sessionId });
const checkpoint = { async load() { return undefined; }, async save() {} };
const result = () => ({ entries: [], diagnostics: [{ code: 'selected-backend', severity: 'warning', message: 'selected durable result' }] });
function provider(persistence, extra = {}) {
  return { create() { return { persistence, projectionCheckpointStore: checkpoint, ...extra }; } };
}
const persistenceFor = body => ({ async append() {}, async flush() {}, ...body });
async function rejected(promise) {
  let failed = false, reason;
  try { await promise; } catch (error) { failed = true; reason = error; }
  assert.equal(failed, true, 'Original rejection must remain a rejection, including falsy reasons');
  return reason;
}

test('XMOD original selected primary read uses original persistence instead of native transcriptPath', async () => {
  const expected = result(); let reads = 0, closes = 0;
  const backend = persistenceFor({ async load(input) { assert.equal(this, backend); reads++; return expected; }, async close() { closes++; } });
  const storage = createAgentProjectSessionStorage({ ...options('selected-primary'), storageProvider: provider(backend) });
  try {
    assert.equal(await readAgentProjectSessionTranscript(storage, { replacementRecovery: 'none' }), expected,
      'Primary transcript reads must use the original selected persistence result');
    assert.deepEqual([reads, closes], [1, 0], 'A live supplied storage read must not close its backend');
  } finally { await storage.dispose(); }
});

for (const [name, read] of [['agent', readAgentProjectSessionPersistence], ['child', readSubagentProjectSessionPersistence]]) {
  test(`XMOD original temporary ${name} read closes the original owned backend once`, async () => {
    let closes = 0; const expected = result();
    const backend = persistenceFor({ async load() { assert.equal(this, backend); return expected; }, async close() { assert.equal(this, backend); closes++; } });
    assert.equal(await read({ ...options(`temporary-${name}`), parentSessionId: 'parent', storageProvider: provider(backend) }), expected);
    assert.equal(closes, 1, 'Temporary selected persistence must close once');
  });
}

test('owned temporary reads retain primary, close, validation and falsy failures without replay', async () => {
  const reasons = [new Error('original load'), undefined, null, false, 0, ''];
  for (const read of [readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence]) {
    for (const primary of reasons) for (const closeFails of [false, true]) {
      let reads = 0, closes = 0; const close = new Error('original close');
      const backend = persistenceFor({ load() { reads++; throw primary; }, close() { closes++; if (closeFails) throw close; return Promise.resolve(); } });
      const error = await rejected(read({ ...options('failure'), parentSessionId: 'parent', storageProvider: provider(backend) }));
      if (closeFails) {
        assert.ok(error instanceof AggregateError); assert.equal(error.errors.length, 2);
        assert.equal(error.errors[0], primary); assert.equal(error.errors[1], close); assert.equal(error.cause, primary);
      } else assert.equal(error, primary);
      assert.deepEqual([reads, closes], [1, 1]);
    }
    for (const close of reasons) {
      let closes = 0;
      const backend = persistenceFor({ async load() { return result(); }, close() { closes++; throw close; } });
      assert.equal(await rejected(read({ ...options('close-only'), parentSessionId: 'parent', storageProvider: provider(backend) })), close);
      assert.equal(closes, 1);
    }
    let closes = 0; const close = new Error('validation cleanup');
    const backend = persistenceFor({ async load() { return { entries: [], diagnostics: [{ severity: 'error', code: 'invalid', message: 'invalid' }] }; },
      async close() { closes++; throw close; } });
    const error = await rejected(read({ ...options('invalid'), parentSessionId: 'parent', storageProvider: provider(backend) }));
    assert.ok(error instanceof AggregateError); assert.match(error.errors[0].message, /error diagnostics/);
    assert.equal(error.errors[1], close); assert.equal(closes, 1);
  }
});

test('held owned close gates read completion and borrowed backends retain original owner cleanup', async () => {
  let release, entered; const held = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  let closes = 0, settled = false;
  const backend = persistenceFor({ async load() { return result(); }, async close() { closes++; entered(); await held; } });
  const read = readAgentProjectSessionPersistence({ ...options('held'), storageProvider: provider(backend) });
  read.then(() => { settled = true; }, () => { settled = true; });
  try { await started; assert.equal(settled, false); assert.equal(closes, 1); } finally { release(); }
  await read;
  let borrowedCloses = 0, borrowedReads = 0;
  const borrowed = persistenceFor({ async load() { borrowedReads++; return result(); }, async close() { borrowedCloses++; } });
  const borrowedProvider = provider(borrowed, { persistenceOwnership: 'borrowed' });
  await readAgentProjectSessionPersistence({ ...options('borrowed-read'), storageProvider: borrowedProvider });
  await readSubagentProjectSessionPersistence({ ...options('borrowed-child'), parentSessionId: 'parent', storageProvider: borrowedProvider });
  const storage = createAgentProjectSessionStorage({ ...options('borrowed-storage'), storageProvider: borrowedProvider });
  await readAgentProjectSessionTranscript(storage); const disposal = storage.dispose(); assert.equal(storage.dispose(), disposal); await disposal;
  assert.deepEqual([borrowedReads, borrowedCloses], [3, 0]);
  await borrowed.close(); assert.equal(borrowedCloses, 1, 'Only the original lender closes the borrowed backend');
});

test('live primary reads preserve native maxBytes, supplied options and original errors without cleanup', async () => {
  const native = createAgentProjectSessionStorage(options('native-size'));
  try {
    await native.transcript.recordSessionMetadata('native-size', 'scope', { title: 'original native bytes' });
    await native.flush();
    const bytes = await readFile(native.transcriptPath), before = await stat(native.transcriptPath, { bigint: true });
    await assert.rejects(native.readTranscript({ maxBytes: 1 }), /error diagnostics/);
    const read = await native.readTranscript({ maxBytes: bytes.length + 1 }); assert.equal(read.entries.length, 1);
    assert.ok(bytes.equals(await readFile(native.transcriptPath)));
    assert.equal((await stat(native.transcriptPath, { bigint: true })).mtimeNs, before.mtimeNs);
  } finally { await native.dispose(); }
  const supplied = { maxBytes: 17 }; let last, closes = 0;
  const failure = new Error('selected read failure');
  const backend = persistenceFor({ async load(input) { last = input; throw failure; }, async close() { closes++; } });
  const storage = createAgentProjectSessionStorage({ ...options('selected-error'), storageProvider: provider(backend) });
  try {
    assert.equal(await rejected(storage.readTranscript(supplied)), failure); assert.equal(last, supplied); assert.equal(closes, 0);
    const withoutLegacyReader = { ...storage, readTranscript: undefined };
    assert.equal(await rejected(readAgentProjectSessionTranscript(withoutLegacyReader, { replacementRecovery: 'none', maxBytes: 9 })), failure);
    assert.equal(last.maxBytes, 9); assert.equal(closes, 0);
  } finally { await storage.dispose(); }
});
