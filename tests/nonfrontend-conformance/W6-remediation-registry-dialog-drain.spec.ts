import assert from "node:assert/strict";
import test from "node:test";
import { ProjectRuntimeRegistry, type ProjectRuntimeRegistryOptions } from "../../src/cli/ProjectRuntimeRegistry.js";

for (const rejectWrite of [false, true]) {
  test(`project disposal drains admitted recovered-dialog ${rejectWrite ? 'failure' : 'write'} and seals late admission`, async () => {
    const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: "/unused", pilotHome: "/unused", env: {},
      now: () => new Date(), sessionCatalog: { list: async () => [] }, buildBrowserUseArgs: args => args,
      continuations: {}, telemetry: {},
    } as ProjectRuntimeRegistryOptions);
    let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
    let entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; });
    const failure = new Error("original recovery write failed");
    let writes = 0;
    (registry as unknown as { writeRecoveredUserDialogAnswer(): Promise<false> }).writeRecoveredUserDialogAnswer = async () => {
      writes++; entered(); await gate;
      if (rejectWrite) throw failure;
      return false;
    };
    const input = { sessionKey: "session", requestId: "request", result: { behavior: "answered" as const, value: "value" } };
    const writing = registry.recoverUserDialogReceiptForSdk("/unused", input).then(value => value, error => error);
    await started;
    let settled = false;
    const disposing = registry.disposeProjectRuntimes().then(() => { settled = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    const early = settled;
    const late = registry.recoverUserDialogReceiptForSdk("/unused", { ...input, requestId: "late" }).then(() => undefined, error => error);
    release();
    const result = await writing;
    const lateError = await late;
    await disposing;
    assert.equal(early, false);
    assert.equal(result, rejectWrite ? failure : false);
    assert.match(lateError?.message ?? "", /disposed/);
    assert.equal(writes, 1);
  });
}

test("project disposal retains a failed server fact while draining recovery and remaining cleanup", async () => {
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: "/unused", pilotHome: "/unused", env: {},
    now: () => new Date(), sessionCatalog: { list: async () => [] }, buildBrowserUseArgs: args => args,
    continuations: {}, telemetry: {},
  } as ProjectRuntimeRegistryOptions);
  const owner = registry as unknown as {
    serverFactTails: Map<string, Promise<unknown>>;
    recoveredUserDialogWriteQueues: Map<string, Promise<void>>;
    disposePublishedRuntimes(): Promise<void>;
  };
  const primary = new Error("server fact failed");
  const cleanup = new Error("runtime cleanup failed");
  const failed = Promise.reject(primary); void failed.catch(() => {});
  owner.serverFactTails.set("session", failed);
  let release!: () => void;
  owner.recoveredUserDialogWriteQueues.set("session", new Promise<void>(resolve => { release = resolve; }));
  let cleaned = false;
  owner.disposePublishedRuntimes = async () => { cleaned = true; throw cleanup; };
  let settled = false;
  const stopping = registry.disposeProjectRuntimes().then(() => undefined, error => { settled = true; return error; });
  await new Promise<void>(resolve => setImmediate(resolve));
  const early = settled;
  release();
  const failure = await stopping;
  assert.equal(early, false);
  assert.equal(cleaned, true);
  assert.ok(failure instanceof AggregateError);
  assert.ok(failure.errors.includes(primary)); assert.ok(failure.errors.includes(cleanup));
  assert.equal(await registry.disposeProjectRuntimes().catch(error => error), failure);
});
