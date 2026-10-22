import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { createDurableElicitationChannel } from "../../src/agent/modules/interaction/durableElicitationChannel.js";
import { createDurablePermissionAuditRecorder } from "../../src/agent/modules/permission/durablePermissionAudit.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";

const [mode, root] = process.argv.slice(2) as [string, string];
const scope = { projectId: "D-interaction-project", sessionId: "D-interaction-session", actorId: "D-actor" };
const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: scope.sessionId });
await storage.restore();
try {
  if (mode === "save") {
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    await recorder.startTurn(scope.sessionId, "D-parent-turn");
    await recorder.recordModelRequest(scope.sessionId, "D-parent-turn", { request: {} } as never);
    let answers = 0;
    const channel = createDurableElicitationChannel({ askUser: async () => {
      answers++; return { type: "answered", answers: { choice: "A" } };
    } }, recorder, { sessionId: scope.sessionId, uuid: () => "D-question-operation" });
    await channel.askUser({ turnId: "D-parent-turn", toolCallId: "D-question-call", toolName: "ask_user_question",
      questions: [{ question: "Choose?", header: "Choice", options: [{ label: "A", description: "A" }, { label: "B", description: "B" }] }] });
    const audit = createDurablePermissionAuditRecorder(undefined, recorder, { sessionId: scope.sessionId });
    const identity = { sessionId: scope.sessionId, turnId: "D-parent-turn", toolCallId: "D-permission-call",
      operationId: "D-permission-operation", toolName: "write_file", mode: "default" as const, createdAt: new Date().toISOString() };
    await audit.recordPermissionStarted?.({ ...identity, type: "permission_started" });
    await audit.recordPermission({ ...identity, type: "permission", decision: "deny", reason: { type: "runtime", message: "fixture denial" } });
    await channel.dispose?.();
    assert.equal(answers, 1);
  }
  const before = await readFile(storage.transcriptPath);
  const source = createSessionEntitySource({ scope, reader: storage.events, durability: "durable" });
  const store = new RuntimeEntityStore();
  const query = createEntityQuery({ authorize: async input => {
    const supplied = input as typeof input & { actorId?: string };
    for (const key of ["projectId", "sessionId", "actorId"] as const) if (supplied[key] !== scope[key]) throw Error("forbidden");
    return scope;
  }, resolve: async bound => [source, store.source(bound)] });
  const eventIds: Record<string, string[]> = {};
  for (const entityType of ["interaction.question", "permission.decision"]) {
    const page = await query({ ...scope, entityType, sourceId: source.publicId, limit: 1 });
    assert.equal(page.durability, "durable");
    assert.equal(page.completeness, "complete");
    assert.equal(page.records.length, 1);
    assert.ok(page.nextCursor);
    const next = await query({ ...scope, entityType, sourceId: source.publicId, limit: 1, cursor: page.nextCursor });
    const rows = [...page.records, ...next.records];
    assert.deepEqual(rows.map(row => (row.data.entityChange as { phase: string }).phase), ["started", "confirmed"]);
    assert.ok(rows.every(row => row.correlation.turnId === "D-parent-turn" && row.correlation.logicalCallId
      === (entityType === "interaction.question" ? "D-question-call" : "D-permission-call")));
    assert.equal(new Set(rows.map(row => row.correlation.operationId)).size, 1);
    assert.ok(rows.every(row => (row.data.entityChange as { entity: { owner: string } }).entity.owner === "session.transcript"));
    eventIds[entityType] = rows.map(row => row.eventId);
    assert.deepEqual((await query({ ...scope, entityType, sourceId: source.publicId, limit: 1 })).records.map(row => row.eventId), [rows[0]!.eventId]);
    for (const key of ["projectId", "sessionId", "actorId"] as const) await assert.rejects(query({ ...scope, [key]: "foreign", entityType }), /forbidden/);
  }
  const coldLive = await query({ ...scope, entityType: "tool.execution", sourceId: "runtime-live" });
  assert.equal(coldLive.completeness, "unavailable");
  assert.ok(coldLive.reasons.includes("entity_history_unavailable"));
  assert.ok(coldLive.reasons.includes("memory_history_process_local"));
  assert.equal(coldLive.durability, "memory");
  assert.deepEqual(await readFile(storage.transcriptPath), before, "query must not repair or append original facts");
  process.stdout.write(`D_INTERACTION_RESULT ${JSON.stringify({ mode, pid: process.pid, eventIds, coldLive: coldLive.completeness })}\n`);
} finally { await storage.dispose(); }
