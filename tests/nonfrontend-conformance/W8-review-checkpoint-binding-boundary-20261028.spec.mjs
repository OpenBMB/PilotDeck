import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W8_CHECKPOINT_CANDIDATE;
assert(candidate);
const load = relative => import(pathToFileURL(path.join(candidate, 'dist/src/session', relative)));
const {JsonFileSessionProjectionCheckpointStore} = await load('projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js');
const {SessionProjectionCheckpointBinding} = await load('projection/checkpoint/SessionProjectionCheckpointBinding.js');
const {SessionProjectionDriver} = await load('projection/SessionProjectionDriver.js');
const {SessionProjectionRegistry} = await load('projection/SessionProjectionRegistry.js');

test('W8 checkpoint future cache load and hydrate are read-only while explicit binding flush regenerates cache', async () => {
  const root = await mkdtemp(path.join(process.env.TMPDIR, 'w8-checkpoint-binding-'));
  let driver, binding;
  try {
    const file = path.join(root, 'original.projections.json');
    const future = Buffer.from(JSON.stringify({format: 'pilotdeck.session-projections', version: 999,
      sessionId: 'original-session', asOfSequence: -1, anchor: null, projections: {}}) + '\n');
    await writeFile(file, future);
    const before = await stat(file, {bigint: true});
    const store = new JsonFileSessionProjectionCheckpointStore({path: file});
    let saves = 0, reads = 0, released = false;
    const runtime = {subscribe() {return {dispose() {released = true;}};},
      async read() {reads++; return {entries: []};}};
    const registry = new SessionProjectionRegistry();
    registry.register({name: 'review-count', version: 1, create: () => ({count: 0}),
      reduce: state => state, checkpoint: {encode: state => state, decode: state => state}});
    driver = new SessionProjectionDriver({registry});
    binding = new SessionProjectionCheckpointBinding({sessionId: 'original-session', runtime, projections: driver,
      store: {load: id => store.load(id), async save(envelope) {saves++; await store.save(envelope);}}});
    const loaded = await store.load('original-session');
    assert.equal(loaded, undefined);
    driver.hydrate([], loaded?.projections ?? {});
    assert.deepEqual(driver.snapshot(), {asOfSequence: -1, values: {'review-count': {count: 0}}});
    await new Promise(setImmediate);
    assert.equal(saves, 0); assert.equal(reads, 0);
    assert.deepEqual(await readFile(file), future);
    assert.equal((await stat(file, {bigint: true})).mtimeNs, before.mtimeNs);
    assert.deepEqual(await readdir(root), ['original.projections.json']);
    await binding.flush();
    assert.equal(saves, 1); assert.equal(reads, 1);
    const regenerated = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(regenerated.version, 1); assert.equal(regenerated.sessionId, 'original-session');
    assert.deepEqual(regenerated.projections, {'review-count': {version: 1, asOfSequence: -1, state: {count: 0}}});
    const afterFlush = await readFile(file);
    await binding.dispose();
    assert.equal(binding.active, false); assert.equal(released, true); assert.equal(saves, 1);
    assert.deepEqual(await readFile(file), afterFlush);
  } finally {
    await binding?.dispose(); driver?.dispose();
    await rm(root, {recursive: true, force: true});
  }
});
