import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createLocalGateway } from "../../src/cli/createLocalGateway.ts";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.ts";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.ts";

const config = `schemaVersion: 1
agent: { model: test/test }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1/v1
      apiKey: w8-fixture
      models:
        test: {}
`;

test("W8 Web composition root routes injected scope instances to Gateway", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-w8-assembly-instance-"));
  let local;
  try {
    await writeFile(join(root, "pilotdeck.yaml"), config);
    const entityStore = new RuntimeEntityStore();
    const scope = { projectId: root, sessionId: "w8-instance-session" };
    new RuntimeObservation(scope, entityStore).record("mutation", "w8.injected.entity", {
      entityChange: {
        entity: { type: "w8.injected", id: "instance-1", owner: "composition-root", scope: "session" },
        action: "selected",
        phase: "confirmed",
      },
    });

    let registryGetCalls = 0;
    let orphanRecoveryCalls = 0;
    const registryRecord = {
      sessionKey: "w8-instance-session",
      projectKey: root,
      runId: "w8-instance-run",
      state: "completed",
      revision: 1,
      lastSeq: 0,
      requestMaterial: "fixture",
      acceptedAt: "2026-10-25T00:00:00.000Z",
      updatedAt: "2026-10-25T00:00:01.000Z",
    };
    const runRegistry = {
      async accept() { throw new Error("not used"); },
      async append() { throw new Error("not used"); },
      async get(input) {
        registryGetCalls += 1;
        assert.deepEqual(input, { sessionKey: "w8-instance-session", runId: "w8-instance-run", projectKey: root });
        return registryRecord;
      },
      async events() { return []; },
      async markOrphansInterrupted() { orphanRecoveryCalls += 1; },
    };

    local = createLocalGateway({
      projectRoot: root,
      pilotHome: root,
      fallbackProjectRoot: root,
      entityStore,
      runRegistry,
      env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" },
    });

    assert.equal(orphanRecoveryCalls, 1);
    assert.equal(local.moduleAssemblyRecords.find((record) => record.instanceId === "gateway:run-registry").implementationId,
      "host-selected:RunRegistryPort");

    const page = await local.gateway.entitiesQuery({
      projectId: root,
      sessionId: scope.sessionId,
      entityType: "w8.injected",
      sourceId: "runtime-live",
    });
    assert.equal(page.completeness, "process_local");
    assert.equal(page.records.length, 1);
    assert.equal(page.records[0].data.entityChange.entity.id, "instance-1");

    const run = await local.gateway.runGet({
      sessionKey: scope.sessionId,
      runId: "w8-instance-run",
      projectKey: root,
    });
    assert.equal(registryGetCalls, 1);
    assert.equal(run?.runId, "w8-instance-run");
    assert.equal(run?.state, "completed");
  } finally {
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
