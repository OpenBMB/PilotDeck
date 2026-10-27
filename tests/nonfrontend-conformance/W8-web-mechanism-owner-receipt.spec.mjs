import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createLocalGateway, localGatewayAssemblyRecords } from "../../src/cli/createLocalGateway.ts";

const config = `schemaVersion: 1
agent: { model: test/test }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: w8-fixture
      models:
        test: {}
`;

test("W8 Gateway mechanism owner reuses the Session source and keeps query read-only", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-w8-owner-"));
  let gateway;
  let storage;
  try {
    await writeFile(join(root, "pilotdeck.yaml"), config);
    const records = localGatewayAssemblyRecords({ projectRoot: root, pilotHome: root });
    assert.equal(records[0].implementationId, "RuntimeEntityStore");
    assert.equal(records[0].state[0].persistenceOwner, "none; bounded memory only");
    assert.equal(records[2].implementationId, "InProcessGateway");

    gateway = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
      env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" } });
    storage = gateway.registry.createPersistentSessionStorage(root, "w8-session");
    await storage.restore();
    await storage.events.append("w8-session", "w8-turn", {
      type: "accepted_input", messages: [{ role: "user", content: [{ type: "text", text: "owner-bound fact" }] }],
    });
    const before = await storage.events.read();

    const page = await gateway.gateway.entitiesQuery({ projectId: root, sessionId: "w8-session", entityType: "session.entry" });
    assert.equal(page.completeness, "complete");
    assert.equal(page.durability, "durable");
    assert.equal(page.records.length, 1);
    assert.deepEqual(await storage.events.read(), before, "Gateway query must not write the Session owner");
    assert.equal(page.records[0].data.entityChange.entity.owner, "session.transcript");
  } finally {
    await storage?.dispose();
    await gateway?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
