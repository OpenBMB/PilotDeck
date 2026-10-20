import assert from "node:assert/strict";
import test from "node:test";
import { createStoredRuntimeObservation, queryRuntimeTrace, traceModuleAssemblyRecords } from "../../src/agent/runtime/observation/TraceStore.js";

test("trace assembly records identify selected local sources and preserve explicit gaps", async () => {
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const records = traceModuleAssemblyRecords(scope, "observation", true);
  assert.deepEqual(records.map((record) => record.instanceId), ["sink", "observation"]);
  assert.equal(records[1]!.requires[0]!.providerId, "sink");
  assert.equal(records[1]!.observation.tracking, "incomplete");
  assert.ok(records.every((record) => record.scope.id === JSON.stringify(["w", "s", "t"])));
  assert.equal(Object.isFrozen(records[0]!.lifecycle), true);
  assert.deepEqual(traceModuleAssemblyRecords(scope, "query", true).map((record) => record.instanceId), ["trace-source", "invocation-source", "query"]);
  assert.deepEqual(traceModuleAssemblyRecords(scope, "observation", false).map((record) => record.instanceId), ["observation"]);
  assert.deepEqual(traceModuleAssemblyRecords(scope, "query", false)[0]!.requires, []);
  const observation = createStoredRuntimeObservation(undefined, scope, {});
  observation.record("diagnostic", "fixture");
  await observation.flush();
  assert.equal((await queryRuntimeTrace(undefined, scope)).completeness, "unavailable");
});
