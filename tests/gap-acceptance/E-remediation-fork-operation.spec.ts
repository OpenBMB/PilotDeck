import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { commitTranscript } from "../../src/agent/runtime/context/CommitReceipt.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import type { AgentSessionMetadataTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";
import { ChainModel, createChainFixture, textResponse } from "../sdk/E-phase2-chain-fixture.js";

test("stable public fork survives a lost reply and cold query without a second branch", { timeout: 45000 }, async t => {
  const f = await createChainFixture("fork-operation", new ChainModel(async function* () { yield* textResponse("Selected source response."); }), false);
  t.after(() => f.dispose());
  let client = f.client();
  const session = await client.sessions.create();
  const query = client.query("Source question.", { sessionId: session.id, tools: ["read_file"], maxTurns: 2 });
  assert.equal((await query.result()).status, "completed");
  await query.close();
  await client.sessions.close(session.id);
  const source = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const entries = (await source.persistence.load()).entries;
  const selected = [...entries].reverse().find(entry => entry.type === "assistant_message");
  assert.ok(selected?.entryId);
  const prefix = await readFile(source.transcriptPath, "utf8");
  const operationId = "E-fork-stable-operation";
  f.dropNextForkReply();
  await assert.rejects(client.sessions.fork(session.id, { fromEntryId: selected.entryId, operationId, title: "Stable target", restoreFiles: true }));
  assert.equal(f.droppedForkReply, true);
  await f.restart();
  client = f.client();
  const recovered = await client.sessions.queryForkOperation(session.id, operationId);
  assert.equal(recovered.status, "completed");
  assert.ok(recovered.result?.sessionId);
  assert.equal(recovered.result.recovery.files.status, "unavailable");
  assert.equal(recovered.result.recovery.files.reason, "checkpoint_position_unavailable");
  const beforeRepeat = await readdir(source.fileHistoryDir.replace(/\/[^/]+\/file-history$/, ""));
  const duplicate = await client.sessions.fork(session.id, { fromEntryId: selected.entryId, operationId, title: "Stable target", restoreFiles: true });
  assert.equal(duplicate.sessionId, recovered.result.sessionId);
  await assert.rejects(client.sessions.fork(session.id, { fromEntryId: selected.entryId, operationId, title: "Conflict" }), /conflict/i);
  const afterRepeat = await readdir(source.fileHistoryDir.replace(/\/[^/]+\/file-history$/, ""));
  assert.deepEqual(afterRepeat, beforeRepeat);
  const current = await readFile(source.transcriptPath, "utf8");
  assert.ok(current.startsWith(prefix));
  const operationEntries = current.slice(prefix.length).split("\n").filter(Boolean).map(line => JSON.parse(line));
  assert.equal(operationEntries.filter(entry => entry.metadata?.forkOperation?.phase === "planned").length, 1);
  assert.equal(operationEntries.filter(entry => entry.metadata?.forkOperation?.phase === "completed").length, 1);
  assert.equal(f.model.requests.length, 1);

  await source.restore();
  const mixedFact = { ...operationEntries[0].metadata.forkOperation, operationId: "E-mixed-operation" };
  await commitTranscript(source.transcript, "E-mixed-operation:planned", mixedFact,
    () => source.transcript.recordSessionEvent(session.id, "fork-operation:E-mixed-operation", {
      type: "session_metadata", metadata: { forkOperation: mixedFact, aiTitle: "Retained business title" },
    }));
  await source.dispose();
  const laterQuery = client.query("Later source question.", { sessionId: session.id, tools: ["read_file"], maxTurns: 2 });
  assert.equal((await laterQuery.result()).status, "completed");
  await laterQuery.close();
  await client.sessions.close(session.id);
  const laterSource = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const laterEntries = (await laterSource.persistence.load()).entries;
  const laterCut = [...laterEntries].reverse().find(entry => entry.type === "assistant_message");
  assert.ok(laterCut?.entryId);
  const beforeLaterFork = await readFile(laterSource.transcriptPath, "utf8");
  const laterFork = await client.sessions.fork(session.id, { fromEntryId: laterCut.entryId });
  assert.ok(laterFork.sessionId);
  assert.equal(await readFile(laterSource.transcriptPath, "utf8"), beforeLaterFork);
  const target = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: laterFork.sessionId });
  const targetEntries = (await target.restore()).entries;
  const targetRaw = await readFile(target.transcriptPath, "utf8");
  const sourceOperations = laterEntries.filter((entry): entry is AgentSessionMetadataTranscriptEntry =>
    entry.type === "session_metadata" && Boolean(entry.metadata.forkOperation));
  for (const entry of sourceOperations) {
    assert.ok(entry.runtimeCommit);
    assert.equal(targetRaw.includes(entry.runtimeCommit.receiptId), false);
    assert.equal(targetRaw.includes(entry.runtimeCommit.operationId), false);
    if (Object.keys(entry.metadata).length === 1) assert.equal(targetEntries.some(targetEntry => targetEntry.entryId === entry.entryId), false);
  }
  assert.equal(targetEntries.some(entry => entry.type === "session_metadata" && entry.metadata.forkOperation), false);
  const businessMetadata = targetEntries.find(entry => entry.type === "session_metadata" && entry.metadata.aiTitle === "Retained business title");
  assert.ok(businessMetadata);
  assert.equal(businessMetadata.runtimeCommit, undefined);
  const removedIds = new Set(sourceOperations.filter(entry => Object.keys(entry.metadata).length === 1).map(entry => entry.entryId));
  assert.equal(targetEntries.some(entry => entry.parentEntryId && removedIds.has(entry.parentEntryId)), false);
  assert.ok(targetEntries.some(entry => entry.runtimeCommit));
  assert.equal(f.model.requests.length, 2);
  await f.artifact({ recovered, duplicate, operationEntries, laterFork, targetEntries, modelCalls: f.model.requests.length });
  await target.dispose();
  await laterSource.dispose();
});
