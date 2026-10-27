import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { createProjectSessionTranscriptReader } from "../../src/session/history/ProjectSessionTranscriptReader.js";
import { listProjectSessions, listAllSessions, searchSessionsByTitle } from "../../src/session/storage/SessionList.js";

function accepted(sessionId: string, sequence = 1) {
  return { type: "accepted_input", sessionId, turnId: `turn-${sequence}`, sequence,
    createdAt: "2026-10-19T00:00:00Z", entryId: `entry-${sequence}`, parentEntryId: null,
    messages: [{ role: "user", content: [{ type: "text", text: "Original prompt" }] }] };
}

test("native list preserves legacy paths but publishes only the durable identity", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-read-identity-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const chatDir = getPilotProjectChatDir(root, root);
  await mkdir(chatDir, { recursive: true });
  const path = join(chatDir, "channel-a.jsonl");
  const body = `${JSON.stringify(accepted("channel/a"))}\n`;
  await writeFile(path, body);
  assert.deepEqual((await listProjectSessions(options)).map(item => item.sessionId), ["channel/a"]);
  assert.deepEqual((await listAllSessions({ pilotHome: root })).map(item => item.sessionId), ["channel/a"]);
  assert.deepEqual((await searchSessionsByTitle({ ...options, query: "original" })).map(item => item.sessionId), ["channel/a"]);
  const reader = createProjectSessionTranscriptReader();
  const request = { ...options, sessionId: "channel/a", maxPrompts: 2, maxPromptLength: 100 };
  assert.equal((await reader.read(request)).entries[0]?.sessionId, "channel/a");
  assert.deepEqual((await reader.readUserPromptDigest(request)).prompts, ["Original prompt"]);
  await assert.rejects(reader.read({ ...request, sessionId: "channel-a" }), /identity conflict/);
  await assert.rejects(reader.readUserPromptDigest({ ...request, sessionId: "channel-a" }), /identity conflict/);
  assert.equal(await readFile(path, "utf8"), body);
  assert.deepEqual(await readdir(chatDir), ["channel-a.jsonl"]);
});

test("list and digest reject middle corruption, mixed identities and duplicate envelopes without repair", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-read-invalid-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const chatDir = getPilotProjectChatDir(root, root);
  await mkdir(chatDir, { recursive: true });
  const path = join(chatDir, "history.jsonl");
  const first = accepted("history");
  const tail = { type: "session_metadata", sessionId: "history", turnId: "turn", sequence: 2,
    createdAt: first.createdAt, metadata: { isSnapshot: true, title: "Original title" } };
  const filler = JSON.stringify({ ...first, messages: [{ role: "user", content: [{ type: "text", text: "x".repeat(180000) }] }] });
  const reader = createProjectSessionTranscriptReader();
  const request = { ...options, sessionId: "history", maxPrompts: 2, maxPromptLength: 100 };
  const bodies = [
    `${filler}\n{broken-middle\n${JSON.stringify(tail)}\n`,
    `${JSON.stringify(first)}\n${JSON.stringify({ ...tail, sessionId: "foreign" })}\n`,
    `${JSON.stringify(first)}\n${JSON.stringify(first)}\n`,
    `${JSON.stringify(first)}\n{}\n`,
  ];
  for (const body of bodies) {
    await writeFile(path, body);
    await assert.rejects(listProjectSessions(options), /history is invalid or unavailable/);
    await assert.rejects(listAllSessions({ pilotHome: root }), /history is invalid or unavailable/);
    await assert.rejects(searchSessionsByTitle({ ...options, query: "original" }), /history is invalid or unavailable/);
    await assert.rejects(reader.read(request));
    await assert.rejects(reader.readUserPromptDigest(request));
    assert.equal(await readFile(path, "utf8"), body);
    assert.deepEqual(await readdir(chatDir), ["history.jsonl"]);
  }
});
