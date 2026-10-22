import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { createProjectSessionReadSideBundle } from "../../src/session/history/ProjectSessionReadSideBundle.js";
import { createNodeSessionSearchPort } from "../../src/session/search/NodeSessionSearchPort.js";
import { runChatSearchFormatted } from "../../src/cli/commands/chatSearch.js";
import { buildChatDigest } from "../../src/always-on/context/ChatDigestBuilder.js";
import { describeWebProject, listWebProjects } from "../../src/web/server/listProjects.js";

test("A-R3-01 selected native read-side directory failures reach actual CLI and AlwaysOn consumers", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-consumer-read-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(join(chat, ".."), { recursive: true });
  await writeFile(chat, "not a directory");
  const read = createProjectSessionReadSideBundle();
  await assert.rejects(buildChatDigest({ ...options, sessionCatalog: read.catalog, sessionTranscriptReader: read.transcriptReader }), { code: "ENOTDIR" });
  await assert.rejects(runChatSearchFormatted({ ...options, sessionSearch: createNodeSessionSearchPort(), arg: "needle" }), { code: "ENOTDIR" });
});

test("A-R3-02 Web project summary cannot publish zero sessions when selected native catalog fails", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-consumer-web-catalog-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(join(chat, ".."), { recursive: true });
  await writeFile(chat, "not a directory");
  await assert.rejects(describeWebProject(root, { pilotHome: root, sessionCatalog: createProjectSessionReadSideBundle().catalog }), { code: "ENOTDIR" });
});

test("A-R3-03 Web project listing cannot publish empty projects for a directory I/O failure", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-consumer-web-projects-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "projects"), "not a directory");
  await assert.rejects(listWebProjects({ pilotHome: root }), { code: "ENOTDIR" });
});

test("A-R3-04 a valid session beside corrupt history propagates failure to actual CLI, AlwaysOn and Web consumers", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-consumer-corrupt-catalog-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(chat, { recursive: true });
  const entry = { type: "accepted_input", sessionId: "valid", turnId: "t", sequence: 1,
    createdAt: "2026-10-22T00:00:00Z", entryId: "e", messages: [{ role: "user", content: [{ type: "text", text: "needle" }] }] };
  await writeFile(join(chat, "valid.jsonl"), JSON.stringify(entry) + "\n");
  await writeFile(join(chat, "broken.jsonl"), "{broken\n");
  const read = createProjectSessionReadSideBundle();
  await assert.rejects(buildChatDigest({ ...options, sessionCatalog: read.catalog, sessionTranscriptReader: read.transcriptReader }), /history|transcript|invalid/i);
  await assert.rejects(runChatSearchFormatted({ ...options, sessionSearch: createNodeSessionSearchPort(), arg: "needle" }), SyntaxError);
  await assert.rejects(describeWebProject(root, { pilotHome: root, sessionCatalog: read.catalog }), /history|transcript|invalid/i);
});
