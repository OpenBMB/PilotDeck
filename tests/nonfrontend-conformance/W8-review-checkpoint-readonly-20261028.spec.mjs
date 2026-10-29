import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W8_CHECKPOINT_CANDIDATE;
assert(candidate);
const {JsonFileSessionProjectionCheckpointStore} = await import(pathToFileURL(path.join(candidate,
  'dist/src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js')));

test('W8 checkpoint exact future-format load never rewrites source and explicit save rejects before allocation', async () => {
  const root = await mkdtemp(path.join(process.env.TMPDIR, 'w8-checkpoint-readonly-'));
  try {
    const file = path.join(root, 'original.projections.json');
    const future = {format: 'pilotdeck.session-projections', version: 999,
      sessionId: 'original-session', asOfSequence: -1, anchor: null, projections: {}};
    const original = Buffer.from(JSON.stringify(future) + '\n');
    await writeFile(file, original);
    const before = await stat(file, {bigint: true});
    const failures = [];
    const store = new JsonFileSessionProjectionCheckpointStore({path: file, onError(error) {
      failures.push(error); throw new Error('original diagnostic sink failure');
    }});
    assert.equal(await store.load('original-session'), undefined);
    assert.equal(await store.load('original-session'), undefined);
    assert.equal(failures.length, 2);
    assert(failures.every(error => error instanceof TypeError && /version is not supported/.test(error.message)));
    assert.deepEqual(await readFile(file), original);
    assert.equal((await stat(file, {bigint: true})).mtimeNs, before.mtimeNs);
    assert.deepEqual(await readdir(root), ['original.projections.json']);
    assert.throws(() => store.save(future), /version is not supported/);
    assert.deepEqual(await readFile(file), original);
    const absentDirectory = path.join(root, 'never-allocated');
    const absentStore = new JsonFileSessionProjectionCheckpointStore({path: path.join(absentDirectory, 'cache.json')});
    assert.throws(() => absentStore.save(future), /version is not supported/);
    await assert.rejects(stat(absentDirectory), {code: 'ENOENT'});
    assert.deepEqual(await readdir(root), ['original.projections.json']);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});
