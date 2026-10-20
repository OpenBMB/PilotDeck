import assert from "node:assert/strict";
import test from "node:test";
import { createPilotDeckClientWithTransportFactory, createQueryWithTransport, createWarmQueryWithTransport } from "../src/client.js";
import { sdkClientAssemblyRecords, sdkServerAssemblyRecords, validateSdkModuleAssembly } from "../src/module-assembly.js";
import type { GatewayTransportClient } from "../src/transport.js";

function transport(): GatewayTransportClient {
  return {
    async connect() { return { mode: "remote" }; }, async request() { return {}; },
    stream() { return { async *[Symbol.asyncIterator]() {} }; }, close() {},
  };
}

test("SDK private declarations identify selected transport and dedicated consumer ownership", () => {
  for (const role of ["control", "query", "warm-query"] as const) {
    const selected = transport();
    const records = sdkClientAssemblyRecords(role, selected, false);
    assert.equal(records[0]!.implementationId, "host-selected:GatewayTransportClient");
    assert.equal(records[1]!.instanceId, `sdk:${role}`);
    assert.equal(records[1]!.requires[0]!.providerId, records[0]!.instanceId);
    assert.equal(records.some(record => record.state.some(state => state.kind === "authority")), false);
    assert.equal(records.every(record => record.observation.tracking === "incomplete"), true);
    assert.ok(records[0]!.lifecycle.drain.includes("not inferred"));
    assert.ok(Object.isFrozen(records));
    assert.ok(Object.isFrozen(records[1]!.requires));
    assert.equal(sdkClientAssemblyRecords(role, selected, true)[0]!.implementationId, "GatewayTransport");
  }
});

test("SDK pure validation rejects invalid methods before any selected transport operation", async () => {
  let calls = 0;
  for (const method of ["connect", "request", "stream", "close"]) {
    const selected = {
      connect() { calls += 1; }, request() { calls += 1; }, stream() { calls += 1; }, close() { calls += 1; },
      [method]: undefined,
    } as unknown as GatewayTransportClient;
    assert.throws(() => createQueryWithTransport("hello", {}, selected), new RegExp(`missing ${method}`));
    assert.throws(() => createPilotDeckClientWithTransportFactory({}, () => selected), new RegExp(`missing ${method}`));
    await assert.rejects(createWarmQueryWithTransport({}, selected), new RegExp(`missing ${method}`));
  }
  assert.equal(calls, 0);
});

test("SDK hosted listener records retain explicit callback-drain gaps and caller ownership", () => {
  const hooks = sdkServerAssemblyRecords("hooks")[0]!;
  const mcp = sdkServerAssemblyRecords("mcp")[0]!;
  assert.equal(hooks.implementationId, "HostedHookServer");
  assert.equal(mcp.implementationId, "PilotDeckMcpServerImpl");
  assert.equal(mcp.owner, "MCP server caller");
  for (const record of [hooks, mcp]) {
    assert.ok(record.lifecycle.drain.includes("not certified drained"));
    assert.equal(record.provides[0]!.capabilities.includes("local-http-listener"), true);
    assert.equal(record.state[0]!.kind, "ephemeral");
  }
});

test("SDK declaration validation rejects missing required capabilities and snapshots caller data", () => {
  const records = structuredClone(sdkClientAssemblyRecords("query", transport(), true));
  const consumer = { ...records[1]!, safetyCapabilities: [{
    providerId: "sdk:transport", port: "gateway-transport", capability: "remote-durable-drain",
  }] };
  assert.throws(() => validateSdkModuleAssembly([records[0]!, consumer]), /Missing required or safety capability/);
  const validated = validateSdkModuleAssembly(records);
  (records[0]!.provides[0]!.methods as string[]).push("mutated");
  assert.equal(validated[0]!.provides[0]!.methods.includes("mutated"), false);
});
