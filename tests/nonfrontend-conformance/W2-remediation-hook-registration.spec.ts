import assert from "node:assert/strict";
import test from "node:test";
import { AsyncHookRegistry } from "../../src/extension/hooks/execution/AsyncHookRegistry.js";

test("admitted-id handle mutation cannot revoke either a replacement or another registration", async t => {
  const registry = new AsyncHookRegistry();
  t.after(() => registry.dispose());
  const input = {
    id: "admitted", startedAt: new Date(0), hookName: "fixture",
    hookEvent: "PermissionRequest" as const, stdout: "", stderr: "", responseDelivered: false,
  };
  const old = registry.register(input);
  input.id = "another";
  const another = registry.register(input);
  const replacement = registry.register({ ...input, id: "admitted" });
  assert.equal(old.active, false);
  old.dispose();
  old.dispose();
  assert.equal(another.active, true);
  assert.equal(replacement.active, true);
  assert.equal(registry.describe("admitted")!.generation, replacement.generation);
  assert.equal(registry.complete("admitted", { output: { type: "sync" } }), true);
  assert.deepEqual(registry.collectResponses().map(response => response.id), ["admitted"]);
  replacement.dispose();
  assert.deepEqual(registry.list().map(hook => hook.id), ["another"]);
  another.dispose();
  assert.deepEqual(registry.list(), []);
});
