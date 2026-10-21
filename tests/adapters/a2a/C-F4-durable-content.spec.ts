import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { completeParts } from "./C-F4-fixtures.js";

test("C F4 native durable view preserves complete content across cold reads and history limits", async t => {
  const root = await mkdtemp(join(tmpdir(), "C-F4-durable-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "session-c" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const binding = { projectKey: root, sessionId: options.sessionId, taskId: "task-c", contextId: "context-c", runId: "run-c" };
  const user = { messageId: "user-c", role: "ROLE_USER", taskId: binding.taskId, contextId: binding.contextId, parts: structuredClone(completeParts) };
  await admitServerTask(storage, { binding, eventId: "admit", message: user });
  const delta = (eventId: string, artifactId: string, parts: unknown[], append = false, lastChunk = false) => appendServerTaskEvent(storage, {
    binding, eventId, event: { kind: "artifact", artifact: { artifactId, parts }, append, lastChunk },
  });
  await delta("old", "a", [{ text: "old" }]);
  await delta("append", "a", [{ text: "appended" }], true);
  await delta("replace", "a", [{ data: { replacement: true } }]);
  await delta("complete", "a", structuredClone(completeParts), true, true);
  await delta("sibling", "b", [{ text: "sibling" }]);
  const reply = { messageId: "reply-c", role: "ROLE_AGENT", taskId: binding.taskId, contextId: binding.contextId, parts: structuredClone(completeParts) };
  await appendServerTaskEvent(storage, { binding, eventId: "status-message", event: { kind: "status", status: {
    state: "TASK_STATE_WORKING", message: reply,
  } } });
  await appendServerTaskEvent(storage, { binding, eventId: "message-again", event: { kind: "message", message: reply } });
  const terminal = { binding, eventId: "terminal", event: { kind: "status" as const, status: { state: "TASK_STATE_COMPLETED", message: reply } } };
  await appendServerTaskEvent(storage, terminal);
  const beforeDuplicate = await readFile(storage.transcriptPath, "utf8");
  await appendServerTaskEvent(storage, terminal);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), beforeDuplicate, "duplicate terminal confirms original commit");
  const entries = (await storage.persistence.load()).entries;
  const warm = readServerTask(entries, binding)!;
  const task = warm.task as { status: { state: string; message: unknown }; history: unknown[]; artifacts: { artifactId: string; parts: unknown[] }[] };
  assert.equal(task.status.state, "TASK_STATE_COMPLETED");
  assert.deepEqual(task.status.message, reply);
  assert.deepEqual(task.history, [user, reply], "status.message/history deduplicate by identity without dropping sources");
  assert.deepEqual(task.artifacts[0].parts, [{ data: { replacement: true } }, ...completeParts]);
  assert.equal(task.artifacts[1].artifactId, "b");
  assert.equal(readServerTask(entries, binding, 0)!.task.history, undefined);
  assert.deepEqual(readServerTask(entries, binding, 1)!.task.history, [reply]);
  assert.deepEqual(readServerTask(entries, binding)!.task.history, [user, reply]);
  for (const limit of [-1, 0.5, Number.NaN]) assert.throws(() => readServerTask(entries, binding, limit));
  assert.throws(() => readServerTask(entries, { ...binding, projectKey: "wrong-project" }));
  await assert.rejects(appendServerTaskEvent(storage, { binding, eventId: "post-terminal", event: { kind: "message", message: { ...reply, messageId: "late" } } }));
  await storage.dispose();
  const bytes = await readFile(storage.transcriptPath, "utf8");
  const cold = createAgentProjectSessionStorage(options);
  t.after(() => cold.dispose());
  const coldEntries = (await cold.persistence.load()).entries;
  assert.deepEqual(readServerTask(coldEntries, binding), warm);
  assert.deepEqual(readServerTask(coldEntries, binding, 1)!.task.history, [reply]);
  assert.equal(cold.events.snapshotState().sequence, 0, "read must not acquire/replay writer events");
  assert.equal(await readFile(cold.transcriptPath, "utf8"), bytes);
});
