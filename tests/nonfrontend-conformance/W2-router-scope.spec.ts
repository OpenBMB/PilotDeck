import assert from "node:assert/strict";
import test from "node:test";
import { SessionRouterStore } from "../../src/router/session/SessionRouterStore.js";

test("W2-ROUTER-02 main and subagent session keys cannot collide", () => {
  const store = new SessionRouterStore({ now: () => 0 });
  const main = { sessionId: "s:sub", isSubagent: false, orchestrating: false,
    stickyProvider: "main-provider", stickyModel: "m", updatedAt: 0 };
  const child = { sessionId: "s", isSubagent: true, orchestrating: false,
    stickyProvider: "child-provider", stickyModel: "m", updatedAt: 0 };
  store.set(main);
  store.set(child);
  assert.deepEqual(store.get(main.sessionId, false), main);
  assert.deepEqual(store.get(child.sessionId, true), child);
  assert.equal(store.size(), 2);
});
