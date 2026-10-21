import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createSdkMcpServer, experimentalEntities, tool, type PilotDeckMessage } from "../../packages/sdk/src/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import { ChainModel, createChainFixture, requestText, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

test("SDK scenario 7: restart, resume durable history and fork actual native file backup", { timeout: 45_000 }, async t => {
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("read_file", { file_path: "resume.txt" });
    else if (index === 2) yield* toolResponse("write_file", { file_path: "resume.txt", content: "E resumed file\n" });
    else yield* textResponse(index === 3 ? "E fixed persisted answer" : index === 4 ? "E fixed resumed answer" : "E fixed fork answer");
  });
  // Native host storage/world is intentional: no synthetic execution-provider fork implementation.
  const f = await createChainFixture("resume-fork", model, false);
  let stage = "initial";
  const progress: Record<string, unknown> = {};
  t.after(async () => { await f.artifact({ stage, ...progress, requests: model.requests }); await f.dispose(); });
  await writeFile(join(f.root, "resume.txt"), "E original file\n");
  let client = f.client();
  const session = await client.sessions.create();
  const initial = client.query("E fixed original question", { sessionId: session.id, tools: ["read_file", "write_file"], maxTurns: 4,
    enableFileCheckpointing: true, permissionMode: "default", canUseTool: () => ({ behavior: "allow" }) });
  assert.equal((await initial.result()).status, "completed");
  await initial.close();
  assert.equal(await readFile(join(f.root, "resume.txt"), "utf8"), "E resumed file\n");
  const sourceStorage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const sourceTranscript = await readFile(sourceStorage.transcriptPath, "utf8");
  progress.sourceTranscript = sourceTranscript;
  const backups = await readdir(sourceStorage.fileHistoryDir);
  assert.ok(backups.length > 0);
  const originalBackup = await readFile(join(sourceStorage.fileHistoryDir, backups[0]), "utf8");
  await sourceStorage.dispose();
  await client.sessions.close(session.id);
  await f.restart();
  stage = "resume";
  client = f.client();
  assert.equal(model.requests.length, 3);
  const resumed = await client.sessions.resume(session.id);
  assert.equal(resumed.sessionId, session.id);
  const resumedQuery = client.query("E fixed resume follow-up", { sessionId: resumed.sessionId, tools: ["read_file"], maxTurns: 2 });
  const resumedResult = await resumedQuery.result();
  await resumedQuery.close();
  assert.equal(resumedResult.status, "completed");
  progress.resumedResult = resumedResult;
  assert.ok(requestText(model.requests[3]).includes("E fixed original question"));
  assert.ok(requestText(model.requests[3]).includes("E fixed persisted answer"));
  stage = "fork";
  const fork = await client.sessions.fork(session.id);
  assert.ok(fork.sessionId);
  const targetStorage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: fork.sessionId });
  const targetTranscript = await readFile(targetStorage.transcriptPath, "utf8");
  const targetBackup = await readFile(join(targetStorage.fileHistoryDir, backups[0]), "utf8");
  Object.assign(progress, { fork, targetTranscript, targetBackup, originalBackup, backups,
    parentAfterResume: await readFile(sourceStorage.transcriptPath, "utf8") });
  const carried = targetTranscript.split("\n").filter(Boolean).map(line => JSON.parse(line));
  const carriedResults = carried.filter(entry => (entry.type === "turn_result" || entry.type === "agent_loop_operation_terminal") && entry.result);
  assert.ok(carriedResults.some(entry => entry.type === "agent_loop_operation_terminal"));
  assert.ok(carriedResults.every(entry => entry.sessionId === fork.sessionId && entry.result.sessionId === fork.sessionId));
  await targetStorage.dispose();
  const forkQuery = client.query("E fixed fork follow-up", { sessionId: fork.sessionId, tools: ["read_file"], maxTurns: 2 });
  stage = "fork-followup";
  const forkResult = await forkQuery.result();
  progress.forkResult = forkResult;
  await forkQuery.close();
  assert.equal(forkResult.status, "completed");
  const originalMessages = await client.sessions.messages(session.id);
  const forkMessages = await client.sessions.messages(fork.sessionId);
  Object.assign(progress, { session, originalMessages, forkMessages });
  stage = "complete";
  assert.equal(targetBackup, "E original file\n");
  assert.equal(targetBackup, originalBackup);
  assert.equal(fork.auxiliary.scopes.find(scope => scope.scope === "file-history")?.status, "copied");
  assert.equal(fork.auxiliary.scopes.find(scope => scope.scope === "subagents")?.status, "absent");
  assert.ok(requestText(model.requests[4]).includes("E fixed resume follow-up"));
  assert.ok(requestText(model.requests[4]).includes("E fixed resumed answer"));
  assert.equal(JSON.stringify(originalMessages).includes("E fixed fork follow-up"), false);
  assert.equal(JSON.stringify(forkMessages).includes("E fixed fork follow-up"), true);
  assert.equal(model.requests.length, 5);
  assert.equal(await readFile(join(f.root, "resume.txt"), "utf8"), "E resumed file\n");
});

test("SDK scenario 9: public WS MCP configuration to original tool runtime and local handler", { timeout: 45_000 }, async t => {
  const model = new ChainModel(async function* (request, index) {
    if (index === 1) {
      assert.ok(request.tools?.some(selected => selected.name === "mcp__fixed__lookup"));
      yield* toolResponse("mcp__fixed__lookup", { ticket: "E-009" });
    } else yield* textResponse("E fixed MCP settled");
  });
  const f = await createChainFixture("mcp", model);
  let calls = 0;
  const endpoint = createSdkMcpServer({ name: "E-fixed-local-MCP", tools: [tool("lookup", "Look up fixed local ticket.",
    { type: "object", additionalProperties: false, properties: { ticket: { type: "string" } }, required: ["ticket"] },
    async input => { assert.deepEqual(input, { ticket: "E-009" }); calls++; return { content: [{ type: "text", text: "E fixed ticket result" }] }; })] });
  t.after(async () => { await f.dispose(); await endpoint.close(); });
  const client = f.client();
  const session = await client.sessions.create();
  const configured = await client.mcp.setServers({ sessionId: session.id, servers: { fixed: endpoint }, strict: true });
  assert.deepEqual(configured, { added: ["fixed"], removed: [], errors: [] });
  const permissions: string[] = [];
  const query = client.query("Run the fixed local MCP lookup once.", { sessionId: session.id, tools: ["mcp__fixed__lookup"], maxTurns: 3,
    permissionMode: "default", canUseTool: name => { permissions.push(name); return { behavior: "allow" }; } });
  const events: PilotDeckMessage[] = [];
  for await (const event of query) events.push(event);
  const result = await query.result();
  const messages = await client.sessions.messages(session.id);
  const entities = experimentalEntities(f.entityTransport());
  const page = await entities.query({ projectId: f.root, sessionId: session.id, entityType: "session.entry", limit: 1000 });
  const execution = await entities.query({ projectId: f.root, sessionId: session.id, entityType: "session.execution" });
  const status = await client.mcp.status({ sessionId: session.id });
  await query.close();
  await client.sessions.close(session.id);
  await f.artifact({ configured, result, calls, permissions, events, messages, page, execution, status, requests: model.requests, effects: f.effects });
  assert.equal(result.status, "completed");
  assert.equal(calls, 1);
  assert.deepEqual(permissions, ["mcp__fixed__lookup"]);
  assert.equal(events.filter(event => event.type === "tool.started").length, 1);
  assert.equal(events.filter(event => event.type === "tool.completed").length, 1);
  assert.ok(JSON.stringify(model.requests[1]).includes("E fixed ticket result"));
  assert.ok(page.records.some(record => record.data.entityChange.action === "tool_result"));
  assert.equal(execution.records.length, 2);
  assert.equal(f.effects.disposals, 1);
});
