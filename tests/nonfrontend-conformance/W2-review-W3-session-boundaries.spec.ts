import assert from "node:assert/strict";
import test from "node:test";
import { SessionMcpRuntimeRegistry } from "../../src/mcp/runtime/SessionMcpRuntimeRegistry.js";

test("session MCP aggregate cleanup retains exact failures and drains healthy owners once", async () => {
  const registry = new SessionMcpRuntimeRegistry();
  const failures = [new Error("first"), new Error("second")];
  const stops = [0, 0, 0];
  const owners = failures.map((failure, index) => registry.register("same-session", {
    stop() { stops[index]++; throw failure; },
  }));
  registry.register("same-session", { async stop() { stops[2]++; } });
  const global = registry.dispose();
  assert.equal(registry.state, "draining");
  assert.equal(registry.dispose(), global);
  let observed: AggregateError | undefined;
  await assert.rejects(global, error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, failures);
    assert.equal(error.errors[0], failures[0]);
    observed = error;
    return true;
  });
  await assert.rejects(registry.dispose(), error => error === observed);
  for (const [index, owner] of owners.entries()) await assert.rejects(owner.dispose(), error => error === failures[index]);
  assert.deepEqual(stops, [1, 1, 1]);
  assert.equal(registry.size, 2);
  assert.equal(registry.state, "draining");
  assert.throws(() => registry.register("new", { async stop() {} }), /draining/);
});

test("session MCP successful cleanup alone reaches disposed with shared completion", async () => {
  const registry = new SessionMcpRuntimeRegistry();
  let release!: () => void;
  let stops = 0;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const owner = registry.register("session", { async stop() { stops++; await pending; } });
  const global = registry.dispose();
  const local = owner.dispose();
  assert.equal(owner.dispose(), local);
  assert.equal(registry.state, "draining");
  assert.equal(registry.size, 1);
  release();
  await Promise.all([global, local]);
  assert.equal(registry.dispose(), global);
  assert.equal(registry.state, "disposed");
  assert.equal(registry.size, 0);
  assert.equal(stops, 1);
  assert.throws(() => registry.register("new", { async stop() {} }), /disposed/);
});
