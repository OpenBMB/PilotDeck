import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { nodeProjectSessionReplacementPort } from "../../src/session/replacement/NodeProjectSessionReplacementPort.js";
import { nodeProjectSessionForkPort } from "../../src/session/fork/NodeProjectSessionForkPort.js";
import { replaceLastWebSessionTurn, finalizeLastWebSessionTurnReplacement } from "../../src/web/server/replaceLastTurn.js";
import type { AgentAcceptedInputTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

test("c4 selected native fork failure rolls back target auxiliary state", async t => {
  const root = await mkdtemp(join(tmpdir(), "w4-c4-fork-")); t.after(() => rm(root, { recursive: true, force: true }));
  const chatDir = join(root, "chats"); await mkdir(chatDir, { recursive: true });
  const source = "source", target = "target";
  const sourcePath = join(chatDir, `${source}.jsonl`);
  const entry: AgentAcceptedInputTranscriptEntry = { type: "accepted_input", sessionId: source, turnId: "turn-1", sequence: 0, createdAt: new Date().toISOString(), entryId: "source-entry", parentEntryId: null, messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
  await writeFile(sourcePath, `${JSON.stringify(entry)}\n`);
  await mkdir(join(chatDir, source), { recursive: true });
  await writeFile(join(chatDir, source, "subagents"), "not-a-directory");
  await assert.rejects(nodeProjectSessionForkPort.fork({ projectRoot: root, pilotHome: root, chatDir,
    sourceSessionId: source, targetSessionId: target, entries: [{ ...entry, sessionId: target, entryId: "target-entry" }] }), /ENOTDIR|not a directory|readdir/);
  assert.deepEqual(await readdir(chatDir), ["source", "source.jsonl"]);
  assert.equal(await readFile(sourcePath, "utf8"), `${JSON.stringify(entry)}\n`);
});

test("c4 replacement finalize journal write ACK loss is confirmed by cold recovery", async t => {
  const projectRoot = await mkdtemp(join(tmpdir(), "w4-c4-replace-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "w4-c4-replace-home-"));
  t.after(async () => { await rm(projectRoot, { recursive: true, force: true }); await rm(pilotHome, { recursive: true, force: true }); });
  const sessionId = "web:c4-replacement";
  const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
  await storage.transcript.recordAcceptedInput(sessionId, "old", [{ role: "user", content: [{ type: "text", text: "old" }] }]);
  await storage.transcript.recordDurableMessage(sessionId, "old", { role: "assistant", content: [{ type: "text", text: "answer" }] });
  const transcriptPath = storage.transcriptPath; await storage.dispose();
  const prepared = await replaceLastWebSessionTurn({ sessionKey: sessionId, expectedTurnId: "old", replacementTurnId: "new" }, { projectRoot, pilotHome, sessionReplacementPort: nodeProjectSessionReplacementPort });
  const accepted = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
  await accepted.transcript.recordAcceptedInput(sessionId, "new", [{ role: "user", content: [{ type: "text", text: "corrected" }] }]);
  await accepted.dispose();
  const port = { ...nodeProjectSessionReplacementPort, async finalize(input: Parameters<typeof nodeProjectSessionReplacementPort.finalize>[0]) {
    await nodeProjectSessionReplacementPort.finalize(input); throw new Error("C4_FINALIZE_ACK_LOST_AFTER_NATIVE_COMMIT");
  } };
  await assert.rejects(finalizeLastWebSessionTurnReplacement({ sessionKey: sessionId, transactionId: prepared.transactionId, action: "commit" }, { projectRoot, pilotHome, sessionReplacementPort: port }), /C4_FINALIZE_ACK_LOST/);
  const before = await readFile(transcriptPath, "utf8");
  const recovery = nodeProjectSessionReplacementPort.recover({ pilotHome });
  assert.deepEqual(recovery.failures, []); assert.equal(recovery.committed, 0); assert.equal(recovery.rolledBack, 0);
  assert.equal(await readFile(transcriptPath, "utf8"), before);
  const cold = await readAgentProjectSessionPersistence({ projectRoot, pilotHome, sessionId });
  assert.equal(cold.entries.filter(entry => entry.type === "accepted_input").length, 1);
  assert.equal(cold.entries.find(entry => entry.type === "accepted_input")?.turnId, "new");
  assert.equal(nodeProjectSessionReplacementPort.recover({ pilotHome }).cleaned, 0);
});
