import assert from "node:assert/strict";
import test from "node:test";

import type { AgentSession } from "../../src/agent/index.js";
import { ProjectSessionFactory } from "../../src/cli/ProjectSessionFactory.js";

function factoryWithPreparedResources(input: {
  createStorage: () => Promise<unknown>;
  release: () => Promise<void>;
  sessionAdmission?: () => Promise<unknown>;
}) {
  const factory = new ProjectSessionFactory({
    createStorage: input.createStorage,
    sessionAdmission: input.sessionAdmission,
    getSdkSessionConfig: () => undefined,
    getSessionOverride: () => undefined,
    shouldCollectFileArtifacts: () => false,
    now: () => new Date("2026-09-18T00:00:00.000Z"),
  } as never);
  (factory as unknown as {
    prepare: () => Promise<{ runtime: object; resources: { release(): Promise<void> } }>;
  }).prepare = async () => ({
    runtime: { projectRoot: "/tmp/factory-test" },
    resources: { release: input.release },
  });
  return factory;
}

test("ProjectSessionFactory releases prepared resources when storage creation fails", async () => {
  let releases = 0;
  const factory = factoryWithPreparedResources({
    createStorage: async () => { throw new Error("storage unavailable"); },
    release: async () => { releases += 1; },
  });

  await assert.rejects(
    () => factory.createSession({ sessionKey: "storage-failure", channelKey: "test" }),
    /storage unavailable/,
  );
  assert.equal(releases, 1);
});

for (const stage of ["restore", "metadata"] as const) {
  test(`E-17 admission ${stage} failure disposes storage and prepared resources`, async () => {
    const failure = new Error(`admission ${stage} failed`);
    let storageDisposals = 0;
    let releases = 0;
    const factory = factoryWithPreparedResources({
      createStorage: async () => ({
        restore: async () => {
          if (stage === "restore") throw failure;
          return { entries: [], diagnostics: [{ code: "transcript_missing" }] };
        },
        transcript: { recordSessionMetadata: async () => { throw failure; } },
        dispose: async () => { storageDisposals += 1; },
      }),
      sessionAdmission: async () => ({ provider: "test" }),
      release: async () => { releases += 1; },
    });
    await assert.rejects(() => factory.createSession({ sessionKey: stage, channelKey: "test" }),
      (error) => error === failure);
    assert.equal(storageDisposals, 1);
    assert.equal(releases, 1);
  });
}

test("E-17 admission rollback retains the primary error and all cleanup failures", async () => {
  const primary = new Error("admission failed");
  const storageFailure = new Error("storage cleanup failed");
  const preparedFailure = new Error("prepared cleanup failed");
  let storageDisposals = 0;
  const factory = factoryWithPreparedResources({
    createStorage: async () => ({
      restore: async () => { throw primary; },
      dispose: async () => { storageDisposals += 1; throw storageFailure; },
    }),
    sessionAdmission: async () => ({}),
    release: async () => { throw preparedFailure; },
  });
  await assert.rejects(() => factory.createSession({ sessionKey: "rollback-failures", channelKey: "test" }),
    (error) => error instanceof AggregateError && error.cause === primary
      && error.errors[0] === primary && error.errors.includes(storageFailure)
      && error.errors.includes(preparedFailure));
  assert.equal(storageDisposals, 1);
});

test("E-17 resume owns storage rollback after admission transfers it", async () => {
  const failure = new Error("resume restore failed");
  let restores = 0;
  let storageDisposals = 0;
  let releases = 0;
  const factory = factoryWithPreparedResources({
    createStorage: async () => ({
      transcript: { recordSessionMetadata: async () => {} },
      restore: async () => {
        restores += 1;
        if (restores > 1) throw failure;
        return { entries: [], diagnostics: [] };
      },
      dispose: async () => { storageDisposals += 1; },
    }),
    sessionAdmission: async () => undefined,
    release: async () => { releases += 1; },
  });
  await assert.rejects(() => factory.createSession({ sessionKey: "resume-failure", channelKey: "test" }),
    (error) => error === failure);
  assert.equal(restores, 2);
  assert.equal(storageDisposals, 1);
  assert.equal(releases, 1);
});

test("ProjectSessionFactory does not prepare a new owner when reload snapshot fails", async () => {
  let releases = 0;
  let storageCreates = 0;
  const factory = factoryWithPreparedResources({
    createStorage: async () => {
      storageCreates += 1;
      throw new Error("storage must not be created");
    },
    release: async () => { releases += 1; },
  });
  const previous = {
    snapshotForRuntimeReload() {
      throw new Error("snapshot unavailable");
    },
  } as unknown as AgentSession;

  await assert.rejects(
    () => factory.recreateSession({ sessionKey: "snapshot-failure", channelKey: "test" }, previous),
    /snapshot unavailable/,
  );
  assert.equal(storageCreates, 0);
  assert.equal(releases, 0);
});

test("reload consumes the validated log cursor without restoring an older writer snapshot", async () => {
  const stop = new Error("stop after extension handoff");
  let releases = 0;
  let disposals = 0;
  let restoredSnapshots = 0;
  const entries = [1, 2].map(sequence => ({ type: "session_metadata" as const, sessionId: "validated-cursor", turnId: "metadata",
    sequence, createdAt: "2026-09-18T00:00:00.000Z", entryId: `entry-${sequence}`,
    parentEntryId: sequence === 1 ? null : "entry-1", metadata: {} }));
  const storage = {
    restore: async () => ({ entries, diagnostics: [] }),
    events: {
      snapshotState: () => ({ sequence: 2 }),
      restoreState: () => { restoredSnapshots += 1; },
    },
    dispose: async () => { disposals += 1; },
  };
  const factory = factoryWithPreparedResources({ createStorage: async () => storage, release: async () => { releases += 1; } });
  (factory as unknown as { prepare(): Promise<unknown> }).prepare = async () => ({
    runtime: {}, resources: { release: async () => { releases += 1; } },
    extendDependencies: async (actual: typeof storage, actualEntries: unknown) => {
      assert.equal(actual, storage);
      assert.equal(actualEntries, entries);
      assert.deepEqual(actual.events.snapshotState(), { sequence: 2 });
      assert.equal(restoredSnapshots, 0);
      throw stop;
    },
  });
  const previous = { snapshotForRuntimeReload: () => ({ transcriptWriterState: { sequence: 1 } }) } as unknown as AgentSession;
  let oldClosed = false;
  await assert.rejects(factory.recreateSession({ sessionKey: "validated-cursor", channelKey: "test" }, previous,
    async () => { oldClosed = true; }), error => error === stop);
  assert.equal(oldClosed, true);
  assert.equal(restoredSnapshots, 0);
  assert.equal(releases, 1);
  assert.equal(disposals, 1);
});

test("native reload waits for the exact old owner release before preparing execution and storage", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let started!: () => void;
  const releasing = new Promise<void>((resolve) => { started = resolve; });
  const order: string[] = [];
  const stop = new Error("storage fixture stop");
  const factory = factoryWithPreparedResources({
    createStorage: async () => { order.push("new-storage"); throw stop; },
    release: async () => { order.push("prepared-release"); },
  });
  const preparing = (factory as unknown as { prepare(): Promise<unknown> }).prepare.bind(factory);
  (factory as unknown as { prepare(): Promise<unknown> }).prepare = async () => {
    order.push("new-execution");
    return preparing();
  };
  const previous = { snapshotForRuntimeReload() { order.push("snapshot"); return {}; } } as unknown as AgentSession;
  const creating = factory.recreateSession({ sessionKey: "owner-order", channelKey: "test" }, previous, async () => {
    order.push("old-draining"); started(); await gate; order.push("old-closed");
  });
  const rejected = assert.rejects(creating, error => error === stop);
  await releasing;
  assert.deepEqual(order, ["snapshot", "old-draining"]);
  release();
  await rejected;
  assert.deepEqual(order, ["snapshot", "old-draining", "old-closed", "new-execution", "new-storage", "prepared-release"]);
});

test("reload preserves failed old release without preparing a new generation", async () => {
  const failure = new AggregateError([new Error("drain failed"), new Error("release failed")], "old release failed");
  let prepares = 0;
  const factory = factoryWithPreparedResources({ createStorage: async () => { throw new Error("unexpected storage"); }, release: async () => {} });
  (factory as unknown as { prepare(): Promise<unknown> }).prepare = async () => { prepares++; throw new Error("unexpected prepare"); };
  const previous = { snapshotForRuntimeReload: () => ({}) } as unknown as AgentSession;
  await assert.rejects(factory.recreateSession({ sessionKey: "failed-release", channelKey: "test" }, previous,
    async () => { throw failure; }), error => error === failure);
  assert.equal(prepares, 0);
});

test("reload rollback retains the primary failure and both cleanup failures", async () => {
  const primary = new Error("new writer restore failed");
  const executionCleanup = new Error("new execution release failed");
  const storageCleanup = new Error("new writer cleanup failed");
  const factory = factoryWithPreparedResources({
    createStorage: async () => ({ restore: async () => { throw primary; }, dispose: async () => { throw storageCleanup; } }),
    release: async () => { throw executionCleanup; },
  });
  const previous = { snapshotForRuntimeReload: () => ({}) } as unknown as AgentSession;
  await assert.rejects(factory.recreateSession({ sessionKey: "reload-rollback", channelKey: "test" }, previous, async () => {}),
    error => error instanceof AggregateError && error.cause === primary
      && error.errors[0] === primary && error.errors[1] === executionCleanup && error.errors[2] === storageCleanup);
});
