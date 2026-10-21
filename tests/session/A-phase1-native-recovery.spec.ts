import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence, createSubagentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { nodeProjectSessionReplacementPort, recoverNodeProjectSessionReplacements } from "../../src/session/replacement/NodeProjectSessionReplacementPort.js";
import { commitTranscript, CommitResultUnknownError } from "../../src/agent/runtime/context/CommitReceipt.js";
import { searchNodeSessionHistory } from "../../src/session/search/NodeSessionSearchPort.js";

function worker(root: string) {
  const child = fork(new URL("./fixtures/A-phase1-lock-worker.ts", import.meta.url), [root], {
    execArgv: ["--import", "tsx"], stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  const exited = once(child, "exit");
  const message = once(child, "message");
  return { child, exited, message };
}

test("independent processes exclude a competing writer and release on close", { timeout: 15000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-owner-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const first = worker(root);
  t.after(() => first.child.kill("SIGKILL"));
  const [owned] = await first.message;
  assert.equal(owned.state, "owned");
  const competitor = worker(root);
  assert.equal((await competitor.message)[0].state, "refused");
  await competitor.exited;
  first.child.send("close");
  await first.exited;
  const successor = worker(root);
  t.after(() => successor.child.kill("SIGKILL"));
  assert.equal((await successor.message)[0].state, "owned");
  successor.child.send("close");
  await successor.exited;
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "process-owner" });
  assert.equal((await storage.restore()).entries.length, 2);
  assert.equal(storage.events.snapshotState().sequence, 2);
  await storage.dispose();
});

test("SIGKILL retains the lock and requires explicit maintenance before restore", { timeout: 15000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-crash-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const first = worker(root);
  t.after(() => first.child.kill("SIGKILL"));
  const [owned] = await first.message;
  first.child.kill("SIGKILL");
  await first.exited;
  const lock = await readFile(`${owned.path}.writer.lock`, "utf8");
  const competitor = worker(root);
  assert.equal((await competitor.message)[0].state, "refused");
  await competitor.exited;
  assert.equal(await readFile(`${owned.path}.writer.lock`, "utf8"), lock);
  await rm(`${owned.path}.writer.lock`);
  const restored = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "process-owner" });
  assert.equal((await restored.restore()).entries.length, 1);
  await restored.dispose();
});

test("native restore and read reject sanitized primary and child identity collisions", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-identity-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "owner/a" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordSessionMetadata(options.sessionId, "turn", { title: "original" });
  await storage.dispose();
  const body = await readFile(storage.transcriptPath, "utf8");
  const other = createAgentProjectSessionStorage({ ...options, sessionId: "owner-a" });
  await assert.rejects(other.restore(), /identity conflict/);
  assert.equal(other.events.snapshotState().sequence, 0);
  await other.dispose();
  await assert.rejects(readAgentProjectSessionPersistence({ ...options, sessionId: "owner-a" }), /identity conflict/);
  await assert.rejects(searchNodeSessionHistory({ ...options, sessionId: "owner-a", query: "original" }), /identity conflict/);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), body);
  const childOptions = { ...options, parentSessionId: "parent", sidechainId: "child/a", sessionId: "child-one" };
  const child = createSubagentProjectSessionStorage(childOptions);
  await child.transcript.recordSessionMetadata("child-one", "turn", { title: "child" });
  await child.dispose();
  const conflictingChild = createSubagentProjectSessionStorage({ ...childOptions, sidechainId: "child-a", sessionId: "child-two" });
  await assert.rejects(conflictingChild.restore(), /identity conflict/);
  await conflictingChild.dispose();
});

test("native commit query confirms ack loss without repairing runtime and cold owner appends only the suffix", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-receipt-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "receipt" };
  const storage = createAgentProjectSessionStorage(options);
  const drafts = [
    { type: "session_metadata" as const, metadata: { title: "first" } },
    { type: "session_metadata" as const, metadata: { tag: "second" } },
  ];
  const descriptor = { sessionId: "receipt", turnId: "turn", expectedEntries: drafts };
  const fail = storage.events.subscribe(() => { throw new Error("ack lost"); }, { failureMode: "propagate" });
  await assert.rejects(commitTranscript(storage.transcript, "operation", drafts, async () => {
    await storage.transcript.recordSessionEvent("receipt", "turn", drafts[0]!);
  }, descriptor), CommitResultUnknownError);
  const queried = await storage.transcript.queryCommitEntries!("operation");
  assert.equal(queried.length, 1);
  assert.equal(storage.events.snapshotState().sequence, 0);
  fail.dispose();
  await storage.dispose();
  const reopened = createAgentProjectSessionStorage(options);
  await reopened.restore();
  const receipt = await commitTranscript(reopened.transcript, "operation", drafts, async recovery => {
    assert.equal(recovery.nextEntryIndex, 1);
    for (const draft of drafts.slice(recovery.nextEntryIndex)) await reopened.transcript.recordSessionEvent("receipt", "turn", draft);
  }, descriptor);
  assert.equal(receipt.entries.length, 2);
  assert.equal(receipt.receiptId, queried[0]!.runtimeCommit!.receiptId);
  assert.equal(reopened.events.snapshotState().sequence, 2);
  await reopened.dispose();
});

test("invalid native history is retained without publishing runtime or a checkpoint", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-invalid-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "invalid" });
  await storage.persistence.acquireWriter?.();
  await writeFile(storage.transcriptPath, "{broken\n");
  await assert.rejects(storage.restore(), /error diagnostics/);
  assert.equal(storage.events.snapshotState().sequence, 0);
  await storage.dispose();
  assert.equal(await readFile(storage.transcriptPath, "utf8"), "{broken\n");
  await assert.rejects(readFile(storage.projectionCheckpointPath), { code: "ENOENT" });
});

test("malformed journals and conflicting prepare preserve all existing artifacts", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-journal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "journal" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordSessionMetadata("journal", "turn", { title: "original" });
  await storage.dispose();
  const transactionId = randomUUID();
  const journalPath = join(storage.chatDir, `.journal.${transactionId}.replace.json`);
  const backupPath = join(storage.chatDir, `.journal.${transactionId}.replace.bak`);
  await writeFile(journalPath, "{broken");
  await writeFile(backupPath, "original backup");
  const before = await readFile(storage.transcriptPath, "utf8");
  const recovery = recoverNodeProjectSessionReplacements(root);
  assert.equal(recovery.failures.length, 1);
  assert.equal(recovery.cleaned, 0);
  const originalEntries = (await storage.persistence.load()).entries;
  await assert.rejects(nodeProjectSessionReplacementPort.prepare({ ...options, transactionId, replacementTurnId: "next", preparedAt: new Date().toISOString(), originalEntries, replacementEntries: [] }));
  await assert.rejects(nodeProjectSessionReplacementPort.finalize({ ...options, transactionId, action: "rollback" }));
  assert.equal(await readFile(journalPath, "utf8"), "{broken");
  assert.equal(await readFile(backupPath, "utf8"), "original backup");
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  assert.equal((await readdir(storage.chatDir)).some(name => name.endsWith("writer.lock")), false);
});

test("replacement recovery requires writer release and a valid journal before rollback", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-rollback-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "rollback" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordSessionMetadata("rollback", "turn", { title: "original" });
  const originalEntries = (await storage.persistence.load()).entries;
  const input = { ...options, transactionId: randomUUID(), replacementTurnId: "next", preparedAt: new Date().toISOString(), originalEntries, replacementEntries: [] };
  await assert.rejects(nodeProjectSessionReplacementPort.prepare(input), /ownership unavailable/);
  await storage.dispose();
  const original = await readFile(storage.transcriptPath, "utf8");
  await nodeProjectSessionReplacementPort.prepare(input);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), "");
  const result = recoverNodeProjectSessionReplacements(root);
  assert.equal(result.rolledBack, 1);
  assert.deepEqual(result.failures, []);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), original);
});

test("replacement compares logical native entries while retaining original format bytes and rejecting changed content", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-native-format-replacement-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "format" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordSessionMetadata("format", "turn", { title: "original" });
  const originalEntries = (await storage.persistence.load()).entries;
  await storage.dispose();
  const original = await readFile(storage.transcriptPath, "utf8");
  assert.equal(JSON.parse(original).transcriptFormatVersion, 1);
  const input = { ...options, transactionId: randomUUID(), replacementTurnId: "next", preparedAt: new Date().toISOString(),
    originalEntries, replacementEntries: [] };
  await nodeProjectSessionReplacementPort.prepare(input);
  assert.equal(await readFile(join(storage.chatDir, `.format.${input.transactionId}.replace.bak`), "utf8"), original);
  await nodeProjectSessionReplacementPort.finalize({ ...options, transactionId: input.transactionId, action: "rollback" });
  const changed = JSON.parse(original); changed.metadata.title = "changed";
  await writeFile(storage.transcriptPath, JSON.stringify(changed) + "\n");
  await assert.rejects(nodeProjectSessionReplacementPort.prepare({ ...input, transactionId: randomUUID() }), /no longer matches/);
  assert.equal(JSON.parse(await readFile(storage.transcriptPath, "utf8")).metadata.title, "changed");
});
