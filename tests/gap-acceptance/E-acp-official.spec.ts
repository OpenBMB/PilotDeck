import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, realpath } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable, Writable } from "node:stream";
import test from "node:test";
import { officialModule, evidenceRoot } from "./E-official-tools.js";
import { createProjectId } from "../../src/pilot/paths.js";

test("official ACP SDK 2.0.0 stable client drives real CLI profile and cleanup", { timeout: 60000 }, async t => {
  const acp = await officialModule("@agentclientprotocol/sdk");
  const root = await realpath(await mkdtemp("/tmp/E-acp-"));
  const home = join(root, "home"); const bundled = join(root, "bundled");
  const attempt = process.env.E_ACP_ATTEMPT ?? `attempt-${Date.now()}`;
  const gatewayAudit = join(evidenceRoot(), `E-acp-${attempt}-gateway.jsonl`);
  const inflightTitle = process.env.E_ACP_TITLE_MODE === "inflight";
  const cleanupOnly = process.env.E_ACP_CLEANUP_ONLY === "1";
  await mkdir(join(home, "projects", createProjectId(root)), { recursive: true });
  await writeFile(join(home, "projects", createProjectId(root), ".cwd"), root);
  for (const base of [bundled, join(home, "skills")]) {
    await mkdir(join(base, "acceptance"), { recursive: true });
    await writeFile(join(base, "acceptance", "SKILL.md"), "---\nname: acceptance\ndescription: local acceptance\n---\nlocal\n");
  }
  const http: any[] = []; let waiting!: () => void; let cancelSeen!: () => void;
  const cancelStarted = new Promise<void>(resolve => { waiting = resolve; });
  const cancelClosed = new Promise<void>(resolve => { cancelSeen = resolve; });
  const server = createServer(async (req, res) => {
    let raw = ""; for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw); http.push(body);
    const messages = body.messages ?? [];
    const strings = messages.map((m: any) => typeof m.content === "string" ? m.content : JSON.stringify(m.content));
    const command = body.tools?.length ? [...strings].reverse().find((s: string) => /S3_(TEXT|ALLOW|DENY|CANCEL)/.test(s)) ?? "title" : "title";
    if (inflightTitle && command === "title" && strings.some((s: string) => s === "S3_CANCEL")) {
      res.writeHead(200, { "content-type": "text/event-stream" }); res.write(": title in flight\n\n"); return;
    }
    const toolDone = messages.some((m: any) => m.role === "tool");
    res.writeHead(200, { "content-type": "text/event-stream" });
    const frame = (delta: unknown, finish: string | null = null) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    if (command.includes("S3_CANCEL")) {
      if (!inflightTitle) {
        const deadline = Date.now() + 5000;
        while (true) {
          const rows = (await readFile(gatewayAudit, "utf8")).trim().split("\n").map(line => JSON.parse(line));
          const runId = rows.filter(row => row.type === "turn_started").at(-1)?.runId;
          if (runId && rows.some(row => row.type === "E_title_completed" && row.runId === runId)) break;
          assert.ok(Date.now() < deadline, "title completion barrier timed out");
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
      frame({ content: "cancel barrier" }); waiting();
      req.on("close", cancelSeen); res.on("close", cancelSeen); return;
    }
    if (!toolDone && /S3_(ALLOW|DENY)/.test(command)) {
      const name = command.includes("S3_ALLOW") ? "allowed.txt" : "denied.txt";
      frame({ tool_calls: [{ index: 0, id: `call-${name}`, type: "function", function: { name: "write_file", arguments: JSON.stringify({ file_path: join(root, name), content: name }) } }] });
      frame({}, "tool_calls");
    } else { frame({ content: command === "title" ? '{"title":"acceptance"}' : "official SDK text complete" }); frame({}, "stop"); }
    res.end("data: [DONE]\n\n");
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const addr = server.address(); assert.ok(addr && typeof addr !== "string");
  await writeFile(join(home, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: local/test, maxContextTokens: 16384, maxOutputTokens: 512 }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    local:
      protocol: openai
      url: http://127.0.0.1:${addr.port}
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 16384, maxOutputTokens: 512 }
`);
  const entry = fileURLToPath(new URL("../../src/cli/pilotdeck-acp.ts", import.meta.url));
  const audit = fileURLToPath(new URL("./E-acp-audit.ts", import.meta.url));
  const child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "--import", audit, entry, "--project-root", root], {
    cwd: root, env: { PATH: process.env.PATH, HOME: root, PILOT_HOME: home, PILOTDECK_BUNDLED_SKILLS_DIR: bundled,
      E_ACP_GATEWAY_AUDIT: gatewayAudit },
  });
  const exit = new Promise<{ code: number | null; signal: string | null }>((resolve, reject) => {
    child.once("error", reject); child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  let stdout = ""; let stderr = ""; const wire: any[] = []; const updates: any[] = []; const permissions: any[] = [];
  child.stdout.on("data", c => { stdout += c; }); child.stderr.on("data", c => { stderr += c; });
  t.after(async () => {
    await mkdir(evidenceRoot(), { recursive: true });
    await writeFile(join(evidenceRoot(), `E-acp-${attempt}.json`), JSON.stringify({ root, wire, stdout, stderr, http, gatewayAudit, inflightTitle }, null, 2));
  });
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); await exit; });
  const base = acp.ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout));
  const outgoing = base.writable.getWriter();
  const stream = {
    writable: new WritableStream({ write(message) { wire.push({ side: "client", message }); return outgoing.write(message); } }),
    readable: base.readable.pipeThrough(new TransformStream({ transform(message, controller) {
      wire.push({ side: "agent", message }); controller.enqueue(message);
    } })),
  };
  let permissionMode = "allow_once";
  const app = new acp.ClientApp().onNotification("session/update", (ctx: any) => { updates.push(ctx.params); })
    .onRequest("session/request_permission", (ctx: any) => {
      permissions.push(ctx.params); assert.ok(ctx.params.toolCall.toolCallId);
      assert.ok(ctx.params.options.some((o: any) => o.optionId === permissionMode));
      return { outcome: { outcome: "selected", optionId: permissionMode } };
    });
  const connection = app.connect(stream); const agent = connection.agent;
  const request = (method: string, params: unknown) => agent.request(method, params);
  const init = await request("initialize", { protocolVersion: 1, clientCapabilities: {} });
  assert.equal(init.protocolVersion, 1); assert.equal(init.agentCapabilities.loadSession, false);
  const fresh = async () => (await request("session/new", { cwd: root, mcpServers: [] })).sessionId as string;
  const sessionId = await fresh();
  const prompt = (id: string, text: string) => request("session/prompt", { sessionId: id, prompt: [{ type: "text", text }] });
  assert.equal((await prompt(sessionId, "S3_TEXT")).stopReason, "end_turn");
  assert.ok(updates.some(u => u.update.sessionUpdate === "agent_message_chunk"));
  for (const method of ["session/load", "session/resume", "session/list", "session/close", "session/delete", "session/set_mode", "authenticate"]) {
    await assert.rejects(request(method, { sessionId, cwd: root, mcpServers: [] }), (e: any) => e.code === -32601);
  }
  await assert.rejects(request("session/prompt", { sessionId, prompt: [{ type: "image", data: "bad", mimeType: "image/png" }] }), (e: any) => e.code === -32602);
  if (!cleanupOnly) {
    const allow = await fresh(); permissionMode = "allow_once";
    await assert.rejects(prompt(allow, "S3_ALLOW"), (e: any) => e.code === 1000 && e.data?.pilotdeck?.code === "CAPABILITY_UNAVAILABLE");
    assert.equal(await readFile(join(root, "allowed.txt"), "utf8"), "allowed.txt");
  }
  const deny = await fresh(); permissionMode = "reject_once";
  assert.equal((await prompt(deny, "S3_DENY")).stopReason, "end_turn");
  assert.equal(existsSync(join(root, "denied.txt")), false);
  assert.equal(permissions.length, cleanupOnly ? 1 : 2);
  const cancel = await fresh(); const pending = prompt(cancel, "S3_CANCEL");
  await cancelStarted; await agent.notify("session/cancel", { sessionId: cancel });
  assert.equal((await pending).stopReason, "cancelled"); await cancelClosed;
  await assert.rejects(request("session/new", { cwd: root, mcpServers: [{ name: "missing", command: "/nonexistent/acceptance-mcp", args: [], env: [] }] }));
  child.stdin.end(); const result = await exit; assert.deepEqual(result, { code: 0, signal: null });
  assert.doesNotMatch(stderr, /Session title calls failed/);
  for (const line of stdout.trim().split("\n")) assert.equal(JSON.parse(line).jsonrpc, "2.0");
  const requests = wire.filter(w => w.side === "client" && "id" in w.message && w.message.method);
  for (const row of requests) assert.equal(wire.filter(w => w.side === "agent" && w.message.id === row.message.id && !w.message.method).length, 1);
  assert.equal(wire.filter(w => w.side === "agent" && !w.message.method && w.message.id === undefined).length, 0);
  await mkdir(evidenceRoot(), { recursive: true });
  await writeFile(join(evidenceRoot(), `E-acp-official-${attempt}.json`), JSON.stringify({ sdk: "2.0.0", protocol: 1, pid: child.pid, root, result, wire, updates, permissions, httpRequests: http.length, http, stderr, boundary: "official SDK ClientApp to real CLI; deterministic localhost HTTP model; no editor/live provider" }, null, 2));
});
