import assert from "node:assert/strict";
import test from "node:test";
import { SessionMcpRuntimeRegistry } from "../../src/mcp/runtime/SessionMcpRuntimeRegistry.js";

test("session MCP failed cleanup retains draining state alongside the unreleased owner", async () => {
  const registry = new SessionMcpRuntimeRegistry();
  const failure = new Error("original stop failure");
  let stops = 0;
  const registration = registry.register("session", { async stop() { stops++; throw failure; } });
  await assert.rejects(registration.dispose(), error => error === failure);
  const disposal = registry.dispose();
  assert.equal(registry.dispose(), disposal);
  await assert.rejects(disposal, error => error === failure);
  assert.equal(registry.size, 1);
  assert.equal(stops, 1);
  assert.equal(registry.state, "draining", "failed cleanup must not manufacture disposed while owner remains");
});
