import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const root = process.env.W1_RUNTIME_ROOT;
assert.ok(root, 'Run through the isolated W1 runner');
const load = file => import(pathToFileURL(join(root, 'dist/src', file)));
const { JsonFileSessionProjectionCheckpointStore: Store } = await load(
  'session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js',
);
const { createSessionProjectionCheckpointEnvelope: envelope } = await load(
  'session/projection/checkpoint/SessionProjectionCheckpointStore.js',
);
const { sanitizeSessionIdForPath } = await load('session/storage/ProjectSessionStorage.js');

const originalId = 'api_server:project=/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/a2a-continuation-mnr4i8/E-sdk-C-continuation-input-KCpTfV:s_47df4204-ea58-440b-b4d4-9714d8dd801c';
const suffix = '.jsonl.projections.json';
const checkpoint = (id, value) => envelope(id, -1, {
  test: { version: 1, asOfSequence: -1, state: { value } },
}, []);

async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), 'w1-checkpoint-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

for (const [label, id, expectedBytes] of [
  ['original W6 identity', originalId, 211],
  ['255 ASCII bytes', 'x'.repeat(255 - suffix.length), 255],
  ['255 UTF-8 bytes', '\u754c'.repeat(77) + 'a', 255],
]) {
  test(`checkpoint saves at the existing final basename: ${label}`, async t => {
    const dir = await directory(t);
    const name = sanitizeSessionIdForPath(id) + suffix;
    assert.equal(Buffer.byteLength(name), expectedBytes);
    const path = join(dir, name);
    const first = checkpoint(id, 'legacy');
    const raw = JSON.stringify(first) + '\n';
    await writeFile(path, raw);
    const store = new Store({ path });
    assert.deepEqual(await store.load(id), first);
    assert.equal(await readFile(path, 'utf8'), raw);
    const second = checkpoint(id, 'updated');
    await store.save(second);
    assert.deepEqual(await new Store({ path }).load(id), second);
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), second);
    assert.deepEqual(await readdir(dir), [name]);
  });
}

test('distinct existing paths retain exact session identities under concurrent replacement', async t => {
  const dir = await directory(t);
  const ids = [originalId, originalId.slice(0, -1) + 'd'];
  const paths = ids.map(id => join(dir, sanitizeSessionIdForPath(id) + suffix));
  assert.notEqual(paths[0], paths[1]);
  const stores = paths.map(path => new Store({ path }));
  const first = ids.map(id => checkpoint(id, 'first'));
  const last = ids.map(id => checkpoint(id, 'last'));
  const results = await Promise.allSettled(stores.flatMap((store, i) => [store.save(first[i]), store.save(last[i])]));
  const failed = results.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  for (let i = 0; i < ids.length; i++) {
    assert.deepEqual(await new Store({ path: paths[i] }).load(ids[i]), last[i]);
    assert.equal(await stores[i].load(ids[1 - i]), undefined);
  }
  assert.deepEqual((await readdir(dir)).sort(), paths.map(path => path.slice(dir.length + 1)).sort());
});

test('failed rename removes only its temporary file and permits a later save', async t => {
  const dir = await directory(t);
  const path = join(dir, 'blocked.json');
  await mkdir(path);
  const store = new Store({ path });
  const value = checkpoint('retry-session', 'value');
  await assert.rejects(store.save(value), error => ['EISDIR', 'EPERM', 'EEXIST'].includes(error.code));
  assert.deepEqual(await readdir(dir), ['blocked.json']);
  await rm(path, { recursive: true });
  await store.save(value);
  assert.deepEqual(await store.load('retry-session'), value);
  assert.deepEqual(await readdir(dir), ['blocked.json']);
});
