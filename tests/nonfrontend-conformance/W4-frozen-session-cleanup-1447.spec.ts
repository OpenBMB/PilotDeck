import assert from 'node:assert/strict';
import test from 'node:test';
import { createProjectSessionTranscriptReader } from '../../src/session/history/ProjectSessionTranscriptReader.js';
import { InMemorySessionProjectionCheckpointStore } from '../../src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.js';

const input = { projectRoot: '/virtual/w4-frozen', pilotHome: '/virtual/w4-home', sessionId: 'frozen' };

test('W4 frozen backend holds each reader entry point until its original close completes', async () => {
  for (const digest of [false, true]) {
    let release!: () => void;
    const held = new Promise<void>(done => { release = done; });
    let loads = 0, closes = 0, settled = false;
    const persistence = Object.freeze({
      async append() { assert.fail('Read must not append'); },
      async flush() { assert.fail('Read must not flush'); },
      async load() { assert.equal(this, persistence); loads++; return { entries: [], diagnostics: [] }; },
      async close() { assert.equal(this, persistence); closes++; await held; },
    });
    const reader = createProjectSessionTranscriptReader({ storageProvider: { create: () => ({
      persistence, projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
    }) } });
    const pending = (digest ? reader.readUserPromptDigest({ ...input, maxPrompts: 1, maxPromptLength: 10 }) : reader.read(input))
      .then(value => { settled = true; return value; });
    try {
      await new Promise(done => setImmediate(done));
      assert.equal(loads, 1); assert.equal(closes, 1); assert.equal(settled, false);
      release();
      assert.deepEqual(await pending, digest ? { prompts: [] } : { entries: [], diagnostics: [] });
      assert.equal(closes, 1);
    } finally { release(); await Promise.allSettled([pending]); }
  }
});

test('W4 frozen backend preserves single, combined, identical and falsy original rejection reasons', async () => {
  const loadError = new Error('frozen load'), closeError = new Error('frozen close');
  for (const digest of [false, true]) {
    for (const [loadFails, loadReason, closeFails, closeReason] of [
      [true, loadError, false, undefined], [false, undefined, true, closeError],
      [true, loadError, true, closeError], [true, undefined, true, null],
      [true, undefined, false, undefined], [false, undefined, true, null],
      [true, false, true, 0], [true, loadError, true, loadError],
    ] as const) {
      let loads = 0, closes = 0;
      const persistence = Object.freeze({
        async append() { assert.fail('No append'); }, async flush() { assert.fail('No flush'); },
        load() {
          assert.equal(this, persistence); loads++;
          if (loadFails) throw loadReason;
          return Promise.resolve({ entries: [], diagnostics: [] });
        },
        close() {
          assert.equal(this, persistence); closes++;
          if (closeFails) throw closeReason;
          return Promise.resolve();
        },
      });
      const reader = createProjectSessionTranscriptReader({ storageProvider: { create: () => ({
        persistence, projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
      }) } });
      const pending = digest ? reader.readUserPromptDigest({ ...input, maxPrompts: 1, maxPromptLength: 10 }) : reader.read(input);
      await assert.rejects(pending, error => loadFails && closeFails && loadReason !== closeReason
        ? error instanceof AggregateError && error.errors.length === 2
          && error.errors[0] === loadReason && error.errors[1] === closeReason
        : error === (closeFails ? closeReason : loadReason));
      assert.equal(loads, 1); assert.equal(closes, 1);
    }
  }
});
