import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile, readdir, stat } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { SopStateStore } from '../../src/sop/staffdeck/SopStateStore.js';
import { RuntimeObservation, type RuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import type { StaffDeckSopSubmitResult } from '../../src/sop/staffdeck/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const bundle = { sops: [{ id: 'sop', version: 'pinned', content: { nodes: [] } }] };
const result: StaffDeckSopSubmitResult = { status: 'completed', replyFragment: 'Original reply', slotUpdates: {}, events: [] };

for (const phase of ['commit', 'durable', 'clear'] as const) {
  test(`W5 4270 SOP reply ${phase} native rename refusal preserves cold journal and releases queued reader`, async () => {
    const home = await mkdtemp(join(root!, `sop-reply-${phase}-`)), session = 'session/owned';
    const store = new SopStateStore(home), cold = new SopStateStore(home);
    const initial = await store.loadOrCreate(session, bundle, 'sop');
    const state = { ...initial.state, status: 'completed' };
    if (phase !== 'commit') await store.commitSubmission(session, bundle, state, initial.revision, 'turn', result);
    if (phase === 'clear') await store.markReplyDurable(session, 'turn');
    const file = join(home, Buffer.from(session).toString('base64url') + '.json');
    const before = await readFile(file, 'utf8'), mtime = (await stat(file)).mtimeMs;
    const previous = await cold.replyDelivery(session), records: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({ projectId: 'project', sessionId: session }, { emit: record => records.push(record) });
    const persisted = () => records.filter(record => record.name === 'sop.state.persisted');
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    const nativeRename = fs.promises.rename; let renames = 0;
    fs.promises.rename = (async (from, to) => {
      if (String(to) === file && ++renames === 1) { enter(); await held; throw new Error('original journal rename refusal'); }
      return nativeRename(from, to);
    }) as typeof fs.promises.rename; syncBuiltinESMExports();
    const operation = () => phase === 'commit'
      ? store.commitSubmission(session, bundle, state, initial.revision, 'turn', result)
      : phase === 'durable' ? store.markReplyDurable(session, 'turn') : store.clearReplyDelivery(session, 'turn');
    let writing: Promise<unknown> | undefined, queued: Promise<unknown> | undefined;
    try {
      writing = observation.run(operation);
      const rejected = assert.rejects(writing, /Failed to persist StaffDeck SOP state.*original journal rename refusal/);
      await entered;
      assert.equal(await readFile(file, 'utf8'), before); assert.equal((await stat(file)).mtimeMs, mtime);
      assert.equal(persisted().length, 0);
      let readSettled = false;
      queued = cold.replyDelivery(session).then(value => { readSettled = true; return value; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(readSettled, false);
      release(); await rejected; assert.deepEqual(await queued, previous);
      assert.equal(await readFile(file, 'utf8'), before); assert.equal((await stat(file)).mtimeMs, mtime);
      assert.equal(persisted().length, 0); assert.equal(renames, 1);
      assert.equal((await readdir(home)).filter(name => name.endsWith('.tmp')).length, 1);
      await observation.run(operation); assert.equal(renames, 2); assert.equal(persisted().length, 1);
      assert.equal(persisted()[0].correlation.sessionId, session);
      const delivery = await new SopStateStore(home).replyDelivery(session);
      if (phase === 'clear') assert.equal(delivery, undefined);
      else { assert.equal(delivery?.turnId, 'turn'); assert.equal(delivery?.phase, phase === 'commit' ? 'pending' : 'durable'); assert.deepEqual(delivery?.result, result); }
      const committed = await readFile(file, 'utf8'), committedMtime = (await stat(file)).mtimeMs;
      if (phase !== 'commit') await observation.run(operation);
      await store.clearReplyDelivery(session, 'foreign-turn');
      if (phase === 'commit') await assert.rejects(operation(), { code: 'SOP_REVISION_CONFLICT' });
      assert.equal(await readFile(file, 'utf8'), committed); assert.equal((await stat(file)).mtimeMs, committedMtime);
      assert.equal(renames, 2); assert.equal(persisted().length, 1);
    } finally {
      release(); await Promise.allSettled([writing, queued].filter((value): value is Promise<unknown> => !!value));
      fs.promises.rename = nativeRename; syncBuiltinESMExports();
    }
  });
}
