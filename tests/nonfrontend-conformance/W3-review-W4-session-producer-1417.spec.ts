import assert from 'node:assert/strict';
import test from 'node:test';
import { createProjectSessionTranscriptReader } from '../../src/session/history/ProjectSessionTranscriptReader.js';
import type { ProjectSessionStorageProvider } from '../../src/session/storage/ProjectSessionStorageProvider.js';
import { InMemorySessionProjectionCheckpointStore } from '../../src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.js';

const input = { projectRoot: '/virtual/w3-review-project', pilotHome: '/virtual/w3-review-home', sessionId: 'reader-review' };

test('W3 frozen valid persistence preserves original load receiver and closes once', async () => {
  let loads = 0, closes = 0;
  const persistence = Object.freeze({
    async append() {}, async flush() {},
    async load() { assert.equal(this, persistence); loads++; return { entries: [], diagnostics: [] }; },
    async close() { assert.equal(this, persistence); closes++; },
  });
  const provider: ProjectSessionStorageProvider = { create: () => ({ persistence,
    projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore() }) };
  const reader = createProjectSessionTranscriptReader({ storageProvider: provider });
  assert.deepEqual(await reader.read(input), { entries: [], diagnostics: [] });
  assert.equal(loads, 1);
  assert.equal(closes, 1);
});

test('W3 concurrent reads hold and close only their own selected persistence', async () => {
  const pending: Array<{ release(): void; loads: number; closes: number }> = [];
  const provider: ProjectSessionStorageProvider = { create() {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const state = { release, loads: 0, closes: 0 }; pending.push(state);
    const persistence = {
      async append() {}, async flush() {},
      async load() { assert.equal(this, persistence); state.loads++; return { entries: [], diagnostics: [] }; },
      async close() { assert.equal(this, persistence); state.closes++; await held; },
    };
    return { persistence, projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore() };
  } };
  const reader = createProjectSessionTranscriptReader({ storageProvider: provider });
  let firstDone = false, secondDone = false;
  const first = reader.read(input).then(() => { firstDone = true; });
  const second = reader.readUserPromptDigest({ ...input, maxPrompts: 1, maxPromptLength: 10 }).then(() => { secondDone = true; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(pending.length, 2);
    assert.deepEqual(pending.map(s => [s.loads, s.closes]), [[1, 1], [1, 1]]);
    assert.equal(firstDone, false); assert.equal(secondDone, false);
    pending[1].release(); await second;
    assert.equal(firstDone, false); assert.equal(secondDone, true);
    pending[0].release(); await first;
  } finally { for (const state of pending) state.release(); await Promise.allSettled([first, second]); }
});

test('W3 synchronous falsy load and close refusals preserve both reasons', async () => {
  let closes = 0;
  const provider: ProjectSessionStorageProvider = { create: () => ({
    persistence: { async append() {}, async flush() {}, load() { throw undefined; }, close() { closes++; throw null; } },
    projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
  }) };
  await assert.rejects(createProjectSessionTranscriptReader({ storageProvider: provider }).read(input),
    error => error instanceof AggregateError && error.errors.length === 2 && error.errors[0] === undefined && error.errors[1] === null);
  assert.equal(closes, 1);
});
