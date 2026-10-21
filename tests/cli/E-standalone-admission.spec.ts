import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";

for (const adapter of ["pilotdeck", "staffdeck"] as const) {
  test(`fresh server fact records ${adapter} admission once across cold writer opens`, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-integration-admission-"));
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test: { protocol: openai, url: 'http://127.0.0.1:1', apiKey: unused, models: { test: {} } }
`);
    const admission = adapter === "pilotdeck"
      ? { hostAdapter: "pilotdeck" as const, ownerId: "owner", projectKey: root, executionProfileId: "portable-sop" }
      : { pilotDeckUserId: "owner", projectKey: root, tenantId: "tenant", agentId: "agent", actorUserId: "actor", credentialId: "credential", staffDeckOrigin: "http://formal" };
    let admissionReads = 0;
    const subagents = new GatewaySubagentRuntimeBundle();
    const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
    const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
      permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(), telemetry,
      sessionCatalog: { list: async () => [] }, continuations: subagents.continuations, buildBrowserUseArgs: args => args, builtinPlugins: [],
      sessionAdmission: async () => { admissionReads++; return admission; },
    });
    t.after(async () => {
      await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes(); await registry.disposeProjectRuntimes();
      await subagents.dispose(); await telemetry.flush(); await rm(root, { recursive: true, force: true });
    });
    const binding = { projectKey: root, sessionId: "server-task", taskId: "server-task", contextId: "context", runId: "run" };
    const input = { binding, eventId: "admitted", message: { messageId: "message", role: "ROLE_USER", parts: [{ text: "request" }] } };
    await registry.admitA2AServerTask(input);
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: binding.sessionId });
    const before = await readFile(storage.transcriptPath, "utf8");
    await registry.admitA2AServerTask(input);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
    const entries = (await storage.restore()).entries;
    const admissions = entries.filter(entry => entry.type === "session_metadata"
      && (entry.metadata.pilotDeckAdmission || entry.metadata.staffDeckAdmission));
    assert.equal(admissions.length, 1);
    const entry = admissions[0]!;
    assert.equal(entry.type, "session_metadata");
    if (entry.type !== "session_metadata") throw new Error("Missing admission");
    assert.deepEqual(entry.metadata[adapter === "pilotdeck" ? "pilotDeckAdmission" : "staffDeckAdmission"], admission);
    assert.equal(entry.metadata[adapter === "pilotdeck" ? "staffDeckAdmission" : "pilotDeckAdmission"], undefined);
    assert.equal(entries.filter(entry => entry.type === "a2a_server_task_admitted").length, 1);
    assert.equal(admissionReads, 1);
    await storage.dispose();
  });
}
