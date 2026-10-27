import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FileSessionStore, SessionStoreError, createSessionStoreFromAdapter } from '../../packages/sdk/src/session-store.js';

const key = { projectKey: 'project', sessionId: 'session' };
const original = { schemaVersion: 1, key, mtime: 10, entries: [{ type: 'sdk_event', uuid: 'original', payload: { text: 'original' } }] };
const unsupported = [undefined, 0, 2, '1'];
const invalid = error => error instanceof SessionStoreError && error.code === 'SESSION_STORE_INVALID';
const pathFor = root => join(root, 'project-' + Buffer.from(key.projectKey).toString('base64url'),
  'session-' + Buffer.from(key.sessionId).toString('base64url'), 'session.json');

test('SDK file mirror imports only schema1 and preserves existing bytes on every unsupported-version mode', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w6-store-import-version-'));
  try {
    const store = new FileSessionStore({ rootDir: root });
    const incoming = structuredClone(original);
    const result = await store.importSession(incoming);
    assert.equal(result.imported, 1);
    incoming.key.sessionId = 'late'; incoming.entries[0].payload.text = 'late';
    const bytes = await readFile(pathFor(root));
    assert.deepEqual(await store.load(key), original.entries);
    for (const version of unsupported) for (const mode of ['reject', 'append', 'replace']) {
      const snapshot = { ...structuredClone(original), schemaVersion: version };
      await assert.rejects(store.importSession(snapshot, { mode }), invalid);
      assert.deepEqual(await readFile(pathFor(root)), bytes);
    }
    assert.deepEqual(await readdir(dirname(pathFor(root))), ['session.json']);
    const reopened = new FileSessionStore({ rootDir: root });
    assert.deepEqual(await reopened.load(key), original.entries);
    const snapshot = await reopened.exportSession(key);
    snapshot.entries[0].payload.text = 'export-mutated'; snapshot.key.sessionId = 'export-mutated';
    assert.deepEqual(await reopened.load(key), original.entries);
    console.log('W6_SDK_STORE_VERSIONS ' + JSON.stringify({ phase: 'import', refused: 12, originalBytesPreserved: true, supported: 1 }));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('SDK file mirror refuses persisted unsupported versions on read and append without replacing saved bytes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w6-store-saved-version-'));
  try {
    const path = pathFor(root);
    await mkdir(dirname(path), { recursive: true });
    for (const version of unsupported) {
      const snapshot = { ...structuredClone(original), schemaVersion: version };
      const bytes = JSON.stringify(snapshot) + '\n';
      await writeFile(path, bytes);
      const store = new FileSessionStore({ rootDir: root });
      await assert.rejects(store.load(key), invalid);
      await assert.rejects(store.append(key, [{ type: 'sdk_event', uuid: 'must-not-append' }]), invalid);
      await assert.rejects(store.exportSession(key), invalid);
      assert.equal(await readFile(path, 'utf8'), bytes);
      assert.deepEqual(await readdir(dirname(path)), ['session.json']);
    }
    await writeFile(path, JSON.stringify(original) + '\n');
    const restored = new FileSessionStore({ rootDir: root });
    await restored.append(key, [{ type: 'sdk_event', uuid: 'later' }]);
    assert.deepEqual((await restored.load(key)).map(entry => entry.uuid), ['original', 'later']);
    console.log('W6_SDK_STORE_VERSIONS ' + JSON.stringify({ phase: 'saved', refused: 12, originalBytesPreserved: true, explicitRestoreThenAppend: true }));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('SDK host adapter refuses unsupported snapshot versions before any host write and accepts explicit schema1 recovery', async () => {
  let saved = structuredClone(original), writes = 0;
  const store = createSessionStoreFromAdapter({ async read() { return saved; },
    async write(snapshot) { writes++; saved = structuredClone(snapshot); } });
  for (const version of unsupported) {
    saved = { ...structuredClone(original), schemaVersion: version };
    const before = structuredClone(saved);
    await assert.rejects(store.load(key), invalid);
    await assert.rejects(store.append(key, [{ type: 'sdk_event', uuid: 'must-not-append' }]), invalid);
    assert.deepEqual(saved, before); assert.equal(writes, 0);
  }
  saved = structuredClone(original);
  await store.append(key, [{ type: 'sdk_event', uuid: 'later' }]);
  const loaded = await store.load(key); loaded[0].payload.text = 'load-mutated';
  assert.deepEqual((await store.load(key)).map(entry => entry.uuid), ['original', 'later']);
  assert.equal(saved.entries[0].payload.text, 'original'); assert.equal(writes, 1);
  console.log('W6_SDK_STORE_VERSIONS ' + JSON.stringify({ phase: 'adapter', refused: 8, invalidWrites: 0, explicitSchema1Recovery: true }));
});
