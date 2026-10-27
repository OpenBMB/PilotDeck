import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { assembleModules } from "../../src/composition/moduleAssembly.ts";
import { localGatewayAssemblyRecords } from "../../src/cli/createLocalGateway.ts";

function definitions(records, { failReadyFor } = {}) {
  const events = [];
  const published = [];
  let creates = 0;
  const values = new Map();
  return {
    events,
    published,
    get creates() { return creates; },
    definitions: records.map(record => ({
      record,
      create(dependencies) {
        creates += 1;
        if (record.instanceId === "gateway:client") {
          assert.deepEqual([...dependencies.keys()], ["gateway:entity-store", "gateway:run-registry"]);
        }
        const value = { instanceId: record.instanceId };
        values.set(record.instanceId, value);
        return {
          value,
          activate() { events.push(`activate:${record.instanceId}`); },
          ready() {
            events.push(`ready:${record.instanceId}`);
            if (record.instanceId === failReadyFor) throw new Error("W8 selected gateway readiness failed");
            published.push(record.instanceId);
          },
          stopAccepting() { events.push(`stop:${record.instanceId}`); },
          drain() { events.push(`drain:${record.instanceId}`); },
          dispose() { events.push(`dispose:${record.instanceId}`); },
        };
      },
    })),
  };
}

test("W8 Web target contract rejects an unsatisfied selected capability before acquisition", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-w8-target-contract-missing-"));
  try {
    const records = structuredClone(localGatewayAssemblyRecords({ projectRoot: root, pilotHome: root }));
    records.find(record => record.instanceId === "gateway:client").requiredCapabilities = [{
      providerId: "gateway:entity-store",
      port: "entity-observation",
      capability: "missing-selected-capability",
    }];
    const fixture = definitions(records);
    await assert.rejects(assembleModules(fixture.definitions), /Missing required or safety capability/);
    assert.equal(fixture.creates, 0, "invalid selected assembly must not acquire a factory");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("W8 Web target contract publishes only after ready and rolls back in reverse dependency order", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-w8-target-contract-ready-"));
  try {
    const records = localGatewayAssemblyRecords({ projectRoot: root, pilotHome: root });
    const fixture = definitions(records, { failReadyFor: "gateway:client" });
    await assert.rejects(assembleModules(fixture.definitions), error =>
      error instanceof Error && error.message === "W8 selected gateway readiness failed");
    assert.deepEqual(fixture.published, ["gateway:entity-store", "gateway:run-registry"],
      "the failing client must never become a published ready instance");
    assert.deepEqual(fixture.events, [
      "activate:gateway:entity-store",
      "ready:gateway:entity-store",
      "activate:gateway:run-registry",
      "ready:gateway:run-registry",
      "activate:gateway:client",
      "ready:gateway:client",
      "stop:gateway:client",
      "stop:gateway:run-registry",
      "stop:gateway:entity-store",
      "drain:gateway:client",
      "dispose:gateway:client",
      "drain:gateway:run-registry",
      "dispose:gateway:run-registry",
      "drain:gateway:entity-store",
      "dispose:gateway:entity-store",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
