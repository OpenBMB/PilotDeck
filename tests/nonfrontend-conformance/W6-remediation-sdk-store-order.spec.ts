import assert from "node:assert/strict";
import test from "node:test";
import { createSessionStoreFromAdapter } from "../../packages/sdk/src/session-store.js";

test("SDK mirror delete is ordered after an admitted append on the same store and cannot resurrect deleted data", async () => {
  let value: any = null; let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void; const writing = new Promise<void>(resolve => { entered = resolve; });
  const events: string[] = [];
  const store = createSessionStoreFromAdapter({ async read() { return structuredClone(value); },
    async write(snapshot) { entered(); await gate; value = snapshot; events.push("write"); },
    async delete() { value = null; events.push("delete"); } });
  const key = { projectKey: "project", sessionId: "session" };
  const appending = store.append(key, [{ type: "sdk_event", uuid: "original" }]); await writing;
  const deleting = store.delete!(key); await new Promise<void>(resolve => setImmediate(resolve));
  const deleteBeforeAppend = events.includes("delete"); release(); await appending; await deleting;
  assert.equal(deleteBeforeAppend, false); assert.deepEqual(events, ["write", "delete"]); assert.equal(await store.load(key), null);
});
