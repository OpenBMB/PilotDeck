import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createLocalGateway, localGatewayAssemblyRecords } from "../../src/cli/createLocalGateway.ts";

test("W8 local production assembly selects the declared Gateway owners before serving", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-w8-assembly-"));
  let gateway;
  try {
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: w8-fixture
      models:
        test: {}
`);
    const records = localGatewayAssemblyRecords({ projectRoot: root, pilotHome: root });
    assert.deepEqual(records.map(record => record.instanceId), ["gateway:entity-store", "gateway:run-registry", "gateway:client"]);
    assert.equal(records[2].implementationId, "InProcessGateway");
    assert.deepEqual(records[2].requires.map(dependency => dependency.providerId), ["gateway:entity-store", "gateway:run-registry"]);

    gateway = createLocalGateway({
      projectRoot: root,
      pilotHome: root,
      fallbackProjectRoot: root,
      env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" },
      permissionMode: "bypassPermissions",
    });
    assert.equal(typeof gateway.gateway.describeServer, "function");
    assert.equal(typeof gateway.gateway.newSession, "function");
    assert.equal(typeof gateway.gateway.closeSession, "function");
    const server = await gateway.gateway.describeServer();
    assert.equal(typeof server, "object");
  } finally {
    await gateway?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
