import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { createNodeSessionCatalog } from "../../src/session/catalog/NodeSessionCatalog.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { readWebSessionMessages } from "../../src/web/server/readSessionMessages.js";
import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.js";
import { applyWebGatewayEvent, createWebMessageReducerState } from "../../src/web/client/webMessage.js";

const sessionCatalog = createNodeSessionCatalog();

test("history replay restores structured agent file artifacts", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-artifact-history-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-artifact-history-home-"));
  try {
    const sessionKey = "web:s_file_artifacts";
    const storage = createAgentProjectSessionStorage({
      projectRoot,
      pilotHome,
      sessionId: sessionKey,
      now: () => new Date("2026-07-21T10:00:00.000Z"),
    });
    await storage.transcript.recordDurableMessage(sessionKey, "turn-1", {
      role: "user",
      content: [{
        type: "tool_result",
        toolCallId: "bash-1",
        content: [{ type: "text", text: "wrote report.xlsx" }],
        raw: { toolName: "bash" },
      }],
    });
    await storage.transcript.recordDurableMessage(sessionKey, "turn-1", {
      role: "assistant",
      content: [{ type: "text", text: "Finished." }],
    });
    await storage.transcript.recordFileArtifacts(sessionKey, "turn-1", [{
      id: "artifact-1",
      name: "report.xlsx",
      path: "report.xlsx",
      operation: "created",
      source: "workspace_diff",
      status: "complete",
      attribution: { completeness: "incomplete", reason: "concurrent_workspace_owners", evidence: "tool_report" },
      size: 42,
      sha256: "a".repeat(64),
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      createdAt: "2026-07-21T10:00:00.000Z",
    }]);

    const replay = await readWebSessionMessages({ sessionKey }, { projectRoot, pilotHome, sessionCatalog });
    const message = replay.messages.find((item) => item.kind === "file_artifacts");
    const assistantMessage = replay.messages.find((item) => item.kind === "text" && item.role === "assistant");

    assert.ok(message);
    assert.ok(assistantMessage);
    assert.equal(message.role, "assistant");
    assert.equal(message.turnId, "turn-1");
    assert.equal(assistantMessage.turnId, "turn-1");
    assert.equal(message.artifacts?.[0]?.path, "report.xlsx");
    assert.equal(message.artifacts?.[0]?.operation, "created");
    assert.deepEqual(message.artifacts?.[0]?.attribution,
      { completeness: "incomplete", reason: "concurrent_workspace_owners", evidence: "tool_report" });
    const projected = new GatewayAgentEventProjector().project({ runId: "run", event: {
      type: "file_artifacts", sessionId: sessionKey, turnId: "turn-1", artifacts: message.artifacts!,
    } });
    assert.equal(projected[0].type, "file_artifacts");
    if (projected[0].type !== "file_artifacts") assert.fail("missing artifacts event");
    const live = applyWebGatewayEvent(createWebMessageReducerState(), projected[0], { sessionKey });
    assert.deepEqual(live.messages[0].artifacts, message.artifacts);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("history replay hides stale workspace-diff artifacts from turns with no tool results", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-stale-artifact-history-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-stale-artifact-history-home-"));
  try {
    const sessionKey = "web:s_stale_workspace_artifact";
    const storage = createAgentProjectSessionStorage({
      projectRoot,
      pilotHome,
      sessionId: sessionKey,
      now: () => new Date("2026-08-02T10:00:00.000Z"),
    });
    await storage.transcript.recordAcceptedInput(sessionKey, "turn-1", [{
      role: "user",
      content: [{ type: "text", text: "hello" }],
    }]);
    await storage.transcript.recordDurableMessage(sessionKey, "turn-1", {
      role: "assistant",
      content: [{ type: "text", text: "Hello." }],
    });
    await storage.transcript.recordFileArtifacts(sessionKey, "turn-1", [{
      id: "artifact-1",
      name: "unrelated.ts",
      path: "src/unrelated.ts",
      operation: "updated",
      source: "workspace_diff",
      status: "complete",
      size: 42,
      sha256: "c".repeat(64),
      mimeType: "text/plain",
      createdAt: "2026-08-02T10:00:00.000Z",
    }]);

    const replay = await readWebSessionMessages({ sessionKey }, { projectRoot, pilotHome, sessionCatalog });

    assert.equal(replay.messages.some((item) => item.kind === "file_artifacts"), false);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("history replay hides Agent file artifacts in general conversations", async () => {
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-general-artifact-history-"));
  try {
    const sessionKey = "web:s_general_file_artifacts";
    const storage = createAgentProjectSessionStorage({
      projectRoot: pilotHome,
      pilotHome,
      sessionId: sessionKey,
      now: () => new Date("2026-07-22T10:00:00.000Z"),
    });
    await storage.transcript.recordFileArtifacts(sessionKey, "turn-1", [{
      id: "artifact-1",
      name: "stale-general-artifact.jsonl",
      path: "stale-general-artifact.jsonl",
      operation: "updated",
      source: "workspace_diff",
      status: "complete",
      size: 42,
      sha256: "b".repeat(64),
      mimeType: "application/x-ndjson",
      createdAt: "2026-07-22T10:00:00.000Z",
    }]);

    const replay = await readWebSessionMessages(
      { sessionKey, projectKey: pilotHome },
      { projectRoot: pilotHome, pilotHome, sessionCatalog },
    );

    assert.equal(replay.messages.some((item) => item.kind === "file_artifacts"), false);
  } finally {
    await rm(pilotHome, { recursive: true, force: true });
  }
});
