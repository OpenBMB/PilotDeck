import assert from "node:assert/strict";
import test from "node:test";
import { createProjectSessionTranscriptReader } from "../../src/session/history/ProjectSessionTranscriptReader.js";
import { InMemorySessionProjectionCheckpointStore } from "../../src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.js";
import type { ProjectSessionStorageProvider } from "../../src/session/storage/ProjectSessionStorageProvider.js";

const input = { projectRoot: "/virtual/w4-reader", pilotHome: "/virtual/w4-home", sessionId: "s" };

function reader(options: { borrowed?: boolean; loadFails?: boolean; primary?: unknown; closeFails?: boolean; cleanup?: unknown; held?: Promise<void> }) {
  let loads = 0, closes = 0;
  const persistence = Object.freeze({
    async append() { assert.fail("No read-side append"); },
    async flush() { assert.fail("No read-side flush"); },
    async load() {
      assert.equal(this, persistence); loads++;
      if (options.loadFails) throw options.primary;
      return { entries: [], diagnostics: [] };
    },
    async close() {
      assert.equal(this, persistence); closes++;
      await options.held;
      if (options.closeFails) throw options.cleanup;
    },
  });
  const provider: ProjectSessionStorageProvider = Object.freeze({ create() {
    assert.equal(this, provider);
    return { persistence, projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
      ...(options.borrowed ? { persistenceOwnership: "borrowed" as const } : {}) };
  } });
  const selected = createProjectSessionTranscriptReader({ storageProvider: provider });
  return { selected, get loads() { return loads; }, get closes() { return closes; } };
}

for (const digest of [false, true]) {
  const run = (selected: ReturnType<typeof reader>["selected"]) => digest
    ? selected.readUserPromptDigest({ ...input, maxPrompts: 2, maxPromptLength: 10 }) : selected.read(input);

  test(`W4 reader honors borrowed cleanup on success and failure (digest=${digest})`, async () => {
    for (const loadFails of [false, true]) {
      const primary = new Error("borrowed load failure");
      const f = reader({ borrowed: true, loadFails, primary, closeFails: true, cleanup: new Error("must never close") });
      if (loadFails) await assert.rejects(run(f.selected), error => error === primary);
      else await run(f.selected);
      assert.equal(f.loads, 1);
      assert.equal(f.closes, 0);
    }
  });

  test(`W4 reader preserves one owner aggregate without nesting (digest=${digest})`, async () => {
    const primary = new Error("load"), cleanup = new Error("close");
    for (const [left, right] of [[primary, cleanup], [primary, primary], [undefined, null], [false, 0], ["", undefined]]) {
      const f = reader({ loadFails: true, primary: left, closeFails: true, cleanup: right });
      await assert.rejects(run(f.selected), error => error instanceof AggregateError
        && error.errors.length === 2 && error.errors[0] === left && error.errors[1] === right && error.cause === left);
      assert.equal(f.loads, 1);
      assert.equal(f.closes, 1);
    }
  });

  test(`W4 reader awaits sole owned close and preserves single falsy errors (digest=${digest})`, async () => {
    let release!: () => void;
    const held = new Promise<void>(done => { release = done; });
    const f = reader({ held });
    let settled = false;
    const pending = run(f.selected).then(value => { settled = true; return value; });
    try {
      await new Promise(done => setImmediate(done));
      assert.equal(f.loads, 1); assert.equal(f.closes, 1); assert.equal(settled, false);
      release();
      assert.deepEqual(await pending, digest ? { prompts: [] } : { entries: [], diagnostics: [] });
      assert.equal(f.closes, 1);
    } finally { release(); await Promise.allSettled([pending]); }
    for (const reason of [undefined, null, false, 0, ""]) {
      for (const loadFails of [false, true]) {
        const single = reader({ loadFails, primary: reason, closeFails: !loadFails, cleanup: reason });
        await assert.rejects(run(single.selected), error => error === reason);
        assert.equal(single.closes, 1);
      }
    }
  });
}
