import assert from "node:assert/strict";
import test from "node:test";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

const leaves = (error: unknown): unknown[] => error instanceof AggregateError ? error.errors.flatMap(leaves) : [error];
for (const primary of [undefined, null, false, 0, ""]) {
  test(`W3 world retains falsy provider rejection ${String(primary)} without repeating disposal`, async () => {
    const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
    const dispose = world.backgroundTasks.dispose.bind(world.backgroundTasks);
    let calls = 0;
    world.backgroundTasks.dispose = async () => { calls++; await dispose(); throw primary; };
    const closing = world.dispose(); assert.equal(world.dispose(), closing);
    const result = await Promise.allSettled([closing]);
    assert.equal(result[0].status, "rejected");
    if (result[0].status === "rejected") assert.equal(result[0].reason, primary);
    assert.equal(calls, 1); assert.equal(world.dispose(), closing);
  });
}
for (const groupReason of [undefined, null, false, 0, ""]) {
  test(`W3 world retains primary plus falsy group rejection ${String(groupReason)} after drain`, { skip: process.platform !== "linux" }, async () => {
    const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
    const handle = await world.detachedShell.start({ command: "sleep 30", cwd: process.cwd() });
    const nativeDispose = handle.dispose!.bind(handle);
    const backgroundDispose = world.backgroundTasks.dispose.bind(world.backgroundTasks);
    const original = new Error("W3 primary provider failure");
    let groups = 0, providers = 0, drained = false;
    handle.dispose = async () => { groups++; await nativeDispose({ graceMs: 10 }); drained = true; throw groupReason; };
    world.backgroundTasks.dispose = async () => { providers++; await backgroundDispose(); throw original; };
    const closing = world.dispose(); assert.equal(world.dispose(), closing);
    const result = await Promise.allSettled([closing]);
    assert.equal(result[0].status, "rejected");
    if (result[0].status === "rejected") {
      assert.deepEqual(leaves(result[0].reason), [original, groupReason]);
    }
    assert.equal(drained, true); assert.equal(groups, 1); assert.equal(providers, 1);
    await handle.closed;
  });
}
