import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { CronTaskStore } from "../../src/cron/storage/CronTaskStore.js";
import { resolveCronPaths } from "../../src/cron/storage/CronPaths.js";
import { AlwaysOnEventStore } from "../../src/always-on/storage/AlwaysOnEventStore.js";
import { resolveAlwaysOnPaths } from "../../src/always-on/storage/AlwaysOnPaths.js";
import { createCronEntitySource } from "../../src/cron/storage/CronEntitySource.js";
import { createAlwaysOnEntitySource } from "../../src/always-on/storage/AlwaysOnEntitySource.js";

test("Gateway entity query reads original durable Cron and Always-On stores", async () => {
  const home = await mkdtemp(join(process.env.TMPDIR ?? "/tmp", "pilotdeck-entity-query-"));
  const projectRoot = join(home, "project");
  await mkdir(projectRoot, { recursive: true });
  await mkdir(join(home, "projects", "original"), { recursive: true });
  await writeFile(join(home, "projects", "original", ".cwd"), projectRoot);
  const configPath = join(home, "pilotdeck.yaml");
  await writeFile(configPath, JSON.stringify({
    schemaVersion: 1,
    agent: { model: "test/test", interactionProfile: "headless" },
    extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { test: {} } } } },
  }));
  const sessionId = "cron-session";
  const cronPaths = resolveCronPaths({ pilotHome: home, projectKey: projectRoot });
  const cron = new CronTaskStore(cronPaths);
  await cron.putTask({ schemaVersion: 1, taskId: "task-1", message: "durable", schedule: { type: "once", runAt: "2099-01-01T00:00:00.000Z" },
    status: "scheduled", sessionKey: sessionId, channelKey: "api_server", projectKey: projectRoot,
    createdAt: "2026-10-26T00:00:00.000Z", updatedAt: "2026-10-26T00:00:00.000Z", revision: 1 });
  await cron.appendRun({ schemaVersion: 1, runId: "run-1", taskId: "task-1", sessionKey: sessionId, projectKey: projectRoot,
    startedAt: "2026-10-26T00:00:01.000Z", finishedAt: "2026-10-26T00:00:02.000Z", outcome: "completed" });
  const alwaysOnPaths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: projectRoot });
  await new AlwaysOnEventStore(alwaysOnPaths).appendEvent({ schemaVersion: 1, eventId: "event-1", runId: "ao-session",
    projectKey: projectRoot, phase: "run_completed", timestamp: "2026-10-26T00:00:03.000Z" });
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: "0" },
    permissionMode: "bypassPermissions" });
  try {
    await local.ready;
    const cronPage = await local.gateway.entitiesQueryV2!({ projectId: projectRoot, sessionId, sourceId: "cron.store", entityType: "cron.task", limit: 20 });
    assert.equal(cronPage.durability, "durable"); assert.equal(cronPage.completeness, "complete");
    assert.equal(cronPage.records[0]?.data.entityChange && (cronPage.records[0].data.entityChange as { entity: { id: string } }).entity.id, "task-1");
    const cronCursor = await createCronEntitySource({ paths: cronPaths, scope: { projectId: projectRoot, sessionId } }).read({ scope: { projectId: projectRoot, sessionId }, cursor: "opaque", limit: 20 });
    assert.equal(cronCursor.completeness, "incomplete"); assert.ok(cronCursor.reasons.includes("cron_cursor_not_supported"));
    const alwaysOnPage = await local.gateway.entitiesQueryV2!({ projectId: projectRoot, sessionId: "ao-session", sourceId: "always-on.store", entityType: "always-on.phase", limit: 20 });
    assert.equal(alwaysOnPage.durability, "durable"); assert.equal(alwaysOnPage.completeness, "complete");
    assert.equal((alwaysOnPage.records[0]?.data.entityChange as { entity: { id: string } }).entity.id, "ao-session");
    const alwaysOnCursor = await createAlwaysOnEntitySource({ paths: alwaysOnPaths, scope: { projectId: projectRoot, sessionId: "ao-session" } }).read({ scope: { projectId: projectRoot, sessionId: "ao-session" }, cursor: "opaque", limit: 20 });
    assert.equal(alwaysOnCursor.completeness, "incomplete"); assert.ok(alwaysOnCursor.reasons.includes("always_on_cursor_not_supported"));
    await assert.rejects(local.gateway.entitiesQueryV2!({ projectId: join(home, "foreign"), sessionId, sourceId: "cron.store" }), { code: "ENTITY_SCOPE_DENIED" });
    await writeFile(cronPaths.runHistoryFile, "{\n");
    const incomplete = await local.gateway.entitiesQueryV2!({ projectId: projectRoot, sessionId, sourceId: "cron.store", entityType: "cron.run", limit: 20 });
    assert.equal(incomplete.durability, "durable"); assert.equal(incomplete.completeness, "incomplete");
    assert.ok(incomplete.reasons.includes("cron_source_incomplete")); assert.deepEqual(incomplete.records, []);
    await writeFile(alwaysOnPaths.eventsFile, "{\n");
    const alwaysOnIncomplete = await local.gateway.entitiesQueryV2!({ projectId: projectRoot, sessionId: "ao-session", sourceId: "always-on.store", entityType: "always-on.phase", limit: 20 });
    assert.equal(alwaysOnIncomplete.durability, "durable"); assert.equal(alwaysOnIncomplete.completeness, "incomplete");
    assert.ok(alwaysOnIncomplete.reasons.includes("always_on_source_incomplete")); assert.deepEqual(alwaysOnIncomplete.records, []);
  } finally {
    await local.dispose();
  }
});
