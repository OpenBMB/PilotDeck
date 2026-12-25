import assert from "node:assert/strict";
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { runChatSearchCli } from "../../src/cli/commands/chatSearch.js";
import { createCollisionResistantProjectId, createProjectId, getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { searchChatHistory } from "../../src/session/search/searchChatHistory.js";
import { createAgentProjectSessionStorage, sanitizeSessionIdForPath } from "../../src/session/storage/ProjectSessionStorage.js";

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-chat-search-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pilotHome = join(root, "state");
  const projectRoot = join(root, "work");
  const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
  await mkdir(chatDir, { recursive: true });
  const save = async (sessionId: string, count: number, fileId = sanitizeSessionIdForPath(sessionId)) => {
    const records = [
      { sessionId, type: "session_metadata", metadata: { title: "Project notes" } },
      ...Array.from({ length: count }, () => ({
        sessionId, type: "accepted_input",
        messages: [{ role: "user", content: [{ type: "text", text: "meeting" }] }],
      })),
    ];
    await writeFile(join(chatDir, fileId + ".jsonl"), records.map(record => JSON.stringify(record)).join("\n"));
  };
  return { pilotHome, projectRoot, chatDir, save };
}

test("an exact result limit is complete, and filenames need not match transcript session keys", async (t) => {
  const { pilotHome, projectRoot, save } = await fixture(t);
  const sessionId = "tui:project=/work/demo:default";
  await save(sessionId, 1);
  const result = await searchChatHistory({ pilotHome, projectRoot, query: "meeting", limit: 1 });
  assert.equal(result.truncated, false);
  assert.equal(result.matches[0]?.sessionTitle, "Project notes");
  assert.equal(result.matches[0]?.sessionId, sessionId);
});

test("history search stops once another match proves truncation", async (t) => {
  const { pilotHome, projectRoot, save } = await fixture(t);
  for (const name of ["one", "two", "three"]) await save(name, 400);
  const result = await searchChatHistory({ pilotHome, projectRoot, query: "meeting", limit: 2 });
  assert.equal(result.truncated, true);
  assert.equal(result.sessionsScanned, 1);
  assert.deepEqual(result.matches.map(match => match.lineNumber), [2, 3]);
});

test("history search skips partial records and active sidecars, including in all-project session search", async (t) => {
  const { pilotHome, chatDir, save } = await fixture(t);
  await save("saved", 1);
  await save("saved", 1, "saved.jsonl.active");
  await writeFile(join(chatDir, "malformed.jsonl"), 'null\n{"type":\n');
  const result = await searchChatHistory({ pilotHome, query: "meeting" });
  assert.equal(result.matches.length, 1);
  assert.equal(result.sessionsScanned, 2);
  const scoped = await searchChatHistory({ pilotHome, query: "meeting", sessionId: "saved" });
  assert.deepEqual(scoped.matches, result.matches);
  assert.equal(scoped.sessionsScanned, 1);
});

test("both scoped and global searches follow the session catalog's directory boundary", async (t) => {
  const { pilotHome, projectRoot, chatDir, save } = await fixture(t);
  await save("saved", 1);
  const archive = join(pilotHome, "archive");
  await rename(chatDir, archive);
  await symlink(archive, chatDir, "junction");
  for (const scope of [projectRoot, undefined]) {
    const result = await searchChatHistory({ pilotHome, projectRoot: scope, query: "meeting" });
    assert.equal(result.sessionsScanned, 0);
    assert.deepEqual(result.matches, []);
  }
});

test("the chat search CLI keeps --pilot-home out of the search text", async (t) => {
  const { pilotHome, projectRoot, save } = await fixture(t);
  await save("saved", 1);
  const log = t.mock.method(console, "log", () => {});
  await runChatSearchCli(["search", "meeting", "--project", projectRoot, "--pilot-home", pilotHome, "--json"]);
  const result = JSON.parse(log.mock.calls[0].arguments[0]);
  assert.equal(result.query, "meeting");
  assert.equal(result.matches.length, 1);
});

test("history search filters durable messages by their recorded role", async (t) => {
  const { chatDir, projectRoot, pilotHome } = await fixture(t);
  const options = { pilotHome, projectRoot, query: "meeting" };
  await writeFile(join(chatDir, "saved.jsonl"), ["user", "assistant"].map(role => JSON.stringify({
    type: "durable_message", sessionId: "saved", message: { role, content: [{ type: "text", text: "meeting" }] },
  })).join("\n"));
  const users = await searchChatHistory({ ...options, role: "user" });
  const assistants = await searchChatHistory({ ...options, role: "assistant" });
  assert.deepEqual(users.matches.map(match => match.lineNumber), [1]);
  assert.deepEqual(assistants.matches.map(match => match.lineNumber), [2]);
});

test("history search normalizes non-finite, fractional and out-of-range API limits", async (t) => {
  const { projectRoot, pilotHome, save } = await fixture(t);
  await save("saved", 120);
  for (const [limit, expected] of [[NaN, 20], [Infinity, 20], [2.9, 2], [-1, 1], [999, 100]]) {
    const result = await searchChatHistory({ pilotHome, projectRoot, query: "meeting", limit });
    assert.equal(result.matches.length, expected);
    assert.equal(result.truncated, true);
  }
});

test("global search returns workspace keys that reopen sessions in colliding registered projects", async (t) => {
  const { pilotHome, projectRoot } = await fixture(t);
  const workspaces = [join(projectRoot, "lab-notes"), join(projectRoot, "lab", "notes")];
  assert.equal(createProjectId(workspaces[0]!), createProjectId(workspaces[1]!));
  for (const [index, workspace] of workspaces.entries()) {
    await mkdir(workspace, { recursive: true });
    const storageId = index === 0 ? createProjectId(workspace) : createCollisionResistantProjectId(workspace);
    const registration = join(pilotHome, "projects", storageId);
    await mkdir(registration, { recursive: true });
    await writeFile(join(registration, ".cwd"), workspace);
    const { transcript } = createAgentProjectSessionStorage({ pilotHome, projectRoot: workspace, sessionId: "notes" });
    await transcript.recordAcceptedInput("notes", "turn-1", [{
      role: "user", content: [{ type: "text", text: `meeting in workspace ${index}` }],
    }]);
    await transcript.close();
  }

  const global = await searchChatHistory({ pilotHome, query: "meeting" });
  assert.deepEqual(global.matches.map(m => m.projectKey).sort(), [...workspaces].sort());
  for (const match of global.matches) {
    const scoped = await searchChatHistory({ pilotHome, query: "meeting", projectRoot: match.projectKey, sessionId: match.sessionId });
    assert.deepEqual(scoped.matches, [match]);
  }
});

test("global search keeps the storage label when an archived workspace cannot be resolved", async (t) => {
  const { pilotHome } = await fixture(t);
  const storageId = "missing-archived-project";
  const chatDir = join(pilotHome, "projects", storageId, "chats");
  await mkdir(chatDir, { recursive: true });
  await writeFile(join(chatDir, "saved.jsonl"), JSON.stringify({
    type: "accepted_input", sessionId: "saved",
    messages: [{ role: "user", content: [{ type: "text", text: "archived meeting" }] }],
  }));

  const { matches } = await searchChatHistory({ pilotHome, query: "meeting" });
  assert.deepEqual(matches.map(match => [match.projectKey, match.text]), [[storageId, "archived meeting"]]);
});
