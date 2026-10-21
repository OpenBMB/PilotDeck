import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile, realpath, access } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Readable, Writable } from "node:stream";
import test from "node:test";
import { officialModule } from "./E-official-tools.js";
import { createProjectId } from "../../src/pilot/paths.js";

test("installed protocol commands: official ACP cold load/continue and installed A2A SDK/server cold query", { timeout: 120000 }, async t => {
  const consumer = process.env.E_F234_CONSUMER!;
  assert.ok(consumer, "E_F234_CONSUMER required");
  const acp = await officialModule("@agentclientprotocol/sdk");
  const { createA2AClient } = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/a2a.js")).href);
  const root = await realpath(await mkdtemp("/tmp/E-F234-installed-")); const home = join(root, "home");
  const requests: any[] = []; const children: any[] = []; const protocols: any[] = []; let cancelReady!: () => void;
  const permissions: any[] = [];
  let holdReady!: () => void; const holdBarrier = new Promise<void>(resolve => { holdReady = resolve; });
  let cancelBarrier = new Promise<void>(resolve => { cancelReady = resolve; });
  const model = createServer(async (req, res) => {
    let raw = ""; for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw); requests.push(body);
    const text = JSON.stringify(body.messages);
    res.writeHead(200, { "content-type": "text/event-stream" });
    const frame = (delta: unknown, finish: string | null = null) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    if (body.tools?.length && text.includes("F234_CANCEL")) { frame({ content: "in flight" }); cancelReady(); return; }
    if (body.tools?.length && text.includes("F234_HOLD")) { frame({ content: "held task" }); holdReady(); return; }
    if (body.tools?.length && text.includes("F234_DENY") && !body.messages.some((message: any) => message.role === "tool")) {
      frame({ tool_calls: [{ index: 0, id: "installed-deny", type: "function", function: {
        name: "write_file", arguments: JSON.stringify({ file_path: join(root, "denied.txt"), content: "must not be written" }),
      } }] }); frame({}, "tool_calls"); res.end("data: [DONE]\n\n"); return;
    }
    frame({ content: body.tools?.length ? "installed response" : '{"title":"installed"}' }); frame({}, "stop"); res.end("data: [DONE]\n\n");
  });
  await new Promise<void>(resolve => model.listen(0, "127.0.0.1", resolve));
  t.after(() => { model.closeAllConnections(); model.close(); });
  const address = model.address(); assert.ok(address && typeof address !== "string");
  await mkdir(home, { recursive: true });
  const projectDirectory = join(home, "projects", createProjectId(root));
  await mkdir(projectDirectory, { recursive: true });
  await writeFile(join(projectDirectory, ".cwd"), root);
  await writeFile(join(home, "pilotdeck.yaml"), `schemaVersion: 1\nagent: { model: local/test, maxContextTokens: 16384, maxOutputTokens: 256 }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:${address.port}\n      apiKey: local-fixture\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 16384, maxOutputTokens: 256 }\n`);
  const start = (command: string, args: string[]) => {
    const child = spawn(join(consumer, "node_modules/.bin", command), args, { cwd: root,
      env: { PATH: process.env.PATH, HOME: root, PILOT_HOME: home, PILOTDECK_A2A_TOKEN: "fixture-token", PILOTDECK_A2A_TASK_TOKEN: "fixture-task-proof" } });
    const evidence = { command, pid: child.pid, stdout: "", stderr: "", exit: undefined as unknown };
    child.stdout.on("data", chunk => { evidence.stdout += chunk; }); child.stderr.on("data", chunk => { evidence.stderr += chunk; });
    const exited = new Promise<void>((resolve, reject) => { child.once("error", reject); child.once("exit", (code, signal) => {
      evidence.exit = { code, signal }; code === 0 ? resolve() : reject(new Error(`${command} exit ${code}: ${evidence.stderr}`));
    }); });
    void exited.catch(() => {}); children.push({ child, exited, evidence });
    return { child, exited, evidence };
  };
  t.after(async () => {
    for (const item of children) if (item.child.exitCode === null && item.child.signalCode === null) item.child.kill("SIGTERM");
    await Promise.allSettled(children.map(item => item.exited));
    await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-F234-installed.json"), JSON.stringify({ root, children: children.map(item => item.evidence), requests, protocols }, null, 2));
  });
  const connect = async () => {
    const process = start("pilotdeck-acp", ["--project-root", root]);
    const updates: any[] = [];
    const app = new acp.ClientApp().onNotification("session/update", (ctx: any) => { updates.push(ctx.params); })
      .onRequest("session/request_permission", (ctx: any) => {
        permissions.push(ctx.params);
        assert.ok(ctx.params.options.some((option: any) => option.optionId === "reject_once"));
        return { outcome: { outcome: "selected", optionId: "reject_once" } };
      });
    const connection = app.connect(acp.ndJsonStream(Writable.toWeb(process.child.stdin), Readable.toWeb(process.child.stdout)));
    const agent = connection.agent;
    const request = (method: string, params: unknown) => agent.request(method, params);
    const initialized = await request("initialize", { protocolVersion: 1, clientCapabilities: {} });
    assert.equal(initialized.agentCapabilities.loadSession, true);
    return { ...process, request, updates, agent };
  };
  const first = await connect();
  const fresh = await first.request("session/new", { cwd: root, mcpServers: [] });
  assert.equal((await first.request("session/prompt", { sessionId: fresh.sessionId, prompt: [{ type: "text", text: "F234_FIRST" }] })).stopReason, "end_turn");
  first.child.stdin.end(); await first.exited;
  const second = await connect(); const before = requests.length;
  await second.request("session/load", { sessionId: fresh.sessionId, cwd: root, mcpServers: [] });
  assert.equal(requests.length, before, "load must not call a model");
  assert.ok(second.updates.some(value => value.update.sessionUpdate === "user_message_chunk" && value.update.content.text.includes("F234_FIRST")));
  assert.ok(second.updates.some(value => value.update.sessionUpdate === "agent_message_chunk"));
  assert.equal((await second.request("session/prompt", { sessionId: fresh.sessionId, prompt: [{ type: "text", text: "F234_SECOND" }] })).stopReason, "end_turn");
  assert.ok(requests.some(value => JSON.stringify(value.messages).includes("F234_FIRST") && JSON.stringify(value.messages).includes("F234_SECOND")));
  await assert.rejects(second.request("session/load", { sessionId: "missing-session", cwd: root, mcpServers: [] }));
  const deniedSession = await second.request("session/new", { cwd: root, mcpServers: [] });
  assert.equal((await second.request("session/prompt", { sessionId: deniedSession.sessionId, prompt: [{ type: "text", text: "F234_DENY" }] })).stopReason, "end_turn");
  assert.equal(permissions.length, 1);
  await assert.rejects(access(join(root, "denied.txt")));
  const cancelSession = await second.request("session/new", { cwd: root, mcpServers: [] });
  const cancelling = second.request("session/prompt", { sessionId: cancelSession.sessionId, prompt: [{ type: "text", text: "F234_CANCEL" }] });
  await cancelBarrier; await second.agent.notify("session/cancel", { sessionId: cancelSession.sessionId });
  assert.equal((await cancelling).stopReason, "cancelled");
  second.child.stdin.end(); await second.exited;
  for (const child of [first, second]) for (const line of child.evidence.stdout.trim().split("\n")) assert.equal(JSON.parse(line).jsonrpc, "2.0");
  const launchServer = async (waitKind?: string) => {
    const process = start("pilotdeck-a2a", ["--project-root", root, "--port", "0", "--skills", "", ...(waitKind ? ["--wait", waitKind] : [])]);
    const endpoint = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`server start timed out: ${process.evidence.stderr}`)), 15000);
      const poll = setInterval(() => { const match = /listening at (http:\/\/[^\s]+)/.exec(process.evidence.stderr);
        if (match) { clearInterval(poll); clearTimeout(timeout); resolve(match[1]); } }, 10);
      process.exited.catch(error => { clearInterval(poll); clearTimeout(timeout); reject(error); });
    });
    const client = createA2AClient({ endpoint, headers: { Authorization: "Bearer fixture-token" } });
    return { ...process, client, endpoint };
  };
  const server = await launchServer(); const card = await server.client.getCard(); assert.deepEqual(card.skills, []);
  const sent = await server.client.sendMessage({ message: { messageId: "installed-send", role: "ROLE_USER", parts: [
    { text: "F234_A2A" }, { data: null }, { raw: "AAEC_w", mediaType: "application/octet-stream" },
    { url: "https://reference.invalid/document", filename: "document" },
  ] } });
  assert.equal(sent.task.status.state, "TASK_STATE_COMPLETED");
  const taskId = sent.task.id; const warm = await server.client.getTask({ id: taskId, historyLength: 1 }); assert.equal(warm.history.length, 1);
  const stream: any[] = [];
  for await (const event of server.client.sendStreamingMessage({ message: { messageId: "installed-stream", role: "ROLE_USER", parts: [{ text: "F234_STREAM" }] } })) stream.push(event);
  assert.ok(stream.some(event => event.artifactUpdate));
  assert.ok(stream.some(event => event.statusUpdate?.status.state === "TASK_STATE_COMPLETED"));
  const sdk = await officialModule("@a2a-js/sdk");
  const reference = await officialModule("@a2a-js/sdk/client");
  const authorizedFetch: typeof fetch = (url, init) => {
    const headers = new Headers(init?.headers); headers.set("Authorization", "Bearer fixture-token");
    return fetch(url, { ...init, headers });
  };
  const factory = new reference.ClientFactory({ transports: [new reference.JsonRpcTransportFactory({ fetchImpl: authorizedFetch })] });
  const official = await factory.createFromAgentCard(sdk.AgentCard.fromJSON(card));
  const message = (messageId: string, text: string) => ({ messageId, role: "ROLE_USER", contextId: "installed-context", parts: [{ text }] });
  const officialSent = await official.sendMessage(sdk.SendMessageRequest.fromJSON({ message: message("official-installed", "F234_OFFICIAL") }));
  assert.equal(officialSent.status.state, sdk.TaskState.TASK_STATE_COMPLETED);
  assert.equal((await official.getTask(sdk.GetTaskRequest.fromJSON({ id: officialSent.id, historyLength: 1 }))).history.length, 1);
  const officialStream: any[] = [];
  for await (const event of official.sendMessageStream(sdk.SendMessageRequest.fromJSON({ message: message("official-installed-stream", "F234_OFFICIAL_STREAM") }))) officialStream.push(sdk.StreamResponse.toJSON(event));
  assert.notEqual(officialStream[0].task.id, officialSent.id);
  assert.equal(officialStream[0].task.contextId, officialSent.contextId);
  assert.ok(officialStream.some(event => event.artifactUpdate));
  const held = await official.sendMessage(sdk.SendMessageRequest.fromJSON({ message: message("official-held", "F234_HOLD"), configuration: { returnImmediately: true } }));
  const subscription = official.resubscribeTask(sdk.SubscribeToTaskRequest.fromJSON({ id: held.id }));
  assert.equal(sdk.StreamResponse.toJSON((await subscription.next()).value).task.id, held.id);
  await holdBarrier;
  assert.equal((await official.cancelTask(sdk.CancelTaskRequest.fromJSON({ id: held.id }))).status.state, sdk.TaskState.TASK_STATE_CANCELED);
  const subscriptionEvents: any[] = [];
  for await (const event of subscription) subscriptionEvents.push(sdk.StreamResponse.toJSON(event));
  assert.ok(subscriptionEvents.some(event => event.statusUpdate?.status.state === "TASK_STATE_CANCELED"));
  const waiting = await server.client.sendMessage({ message: message("a2a-deny", "F234_DENY") });
  assert.equal(waiting.task.status.state, "TASK_STATE_INPUT_REQUIRED");
  const permission = waiting.task.status.message.parts.find((part: any) => part.data?.type === "pilotdeck.wait").data;
  const followed = await server.client.sendMessage({ message: { ...message("a2a-deny-followup", "denied"), taskId: waiting.task.id, contextId: waiting.task.contextId },
    metadata: { permissionDecision: { requestId: permission.requestId, decision: "deny" } } });
  assert.equal(followed.task.status.state, "TASK_STATE_REJECTED");
  await assert.rejects(access(join(root, "denied.txt")));
  await assert.rejects(server.client.sendMessage({ message: message("wrong-scope", "reject"), metadata: { projectRoot: "/" } }));
  assert.equal((await fetch(new URL("/.well-known/agent-card.json", server.endpoint))).status, 401);
  server.child.kill("SIGTERM"); await server.exited; server.client.dispose();
  const after = await launchServer(); const sentCount = requests.length;
  const cold = await after.client.getTask({ id: taskId, historyLength: 1 }); assert.deepEqual(cold, warm); assert.equal(requests.length, sentCount);
  after.child.kill("SIGTERM"); await after.exited; after.client.dispose();
  const coldWaits = [];
  for (const kind of ["input", "permission", "auth"]) {
    const initial = await launchServer(kind);
    const beforeWait = requests.length;
    const pending = await initial.client.sendMessage({ message: message(`cold-${kind}`, `F234_COLD_${kind}`) });
    assert.equal(pending.task.status.state, kind === "auth" ? "TASK_STATE_AUTH_REQUIRED" : "TASK_STATE_INPUT_REQUIRED");
    assert.equal(requests.length, beforeWait, "admission wait must not call the model");
    const descriptor = pending.task.status.message.parts.find((part: any) => part.data?.type === "pilotdeck.wait").data;
    initial.child.kill("SIGTERM"); await initial.exited; initial.client.dispose();
    const restarted = await launchServer(kind);
    assert.deepEqual(await restarted.client.getTask({ id: pending.task.id }), pending.task);
    assert.equal(requests.length, beforeWait, "cold query must not call the model");
    const metadata = kind === "permission" ? { permissionDecision: { requestId: descriptor.requestId, decision: "allow" } }
      : kind === "auth" ? { challengeId: descriptor.requestId } : {};
    const continuation = { message: { ...message(`cold-${kind}-answer`, "Continue once"), taskId: pending.task.id, contextId: pending.task.contextId }, metadata };
    let sender = restarted.client;
    if (kind === "auth") {
      await assert.rejects(sender.sendMessage(continuation));
      assert.equal(requests.length, beforeWait, "server bearer is not a task credential");
      sender = createA2AClient({ endpoint: restarted.endpoint, headers: { Authorization: "Bearer fixture-token", "X-PilotDeck-Task-Credential": "fixture-task-proof" } });
    }
    const resumed = await sender.sendMessage(continuation);
    assert.equal(resumed.task.status.state, "TASK_STATE_COMPLETED");
    const count = requests.length;
    await assert.rejects(sender.sendMessage(continuation), "terminal task must reject further messages");
    assert.equal(requests.length, count);
    coldWaits.push({ kind, oldPid: initial.child.pid, newPid: restarted.child.pid, taskId: pending.task.id,
      noModelAtWaitOrQuery: true, completed: true, terminalDuplicateRejected: true, independentAuth: kind === "auth" });
    sender.dispose(); restarted.client.dispose(); restarted.child.kill("SIGTERM"); await restarted.exited;
  }
  protocols.push({ acp: { newSession: fresh.sessionId, coldLoad: true, continued: true, denied: true, cancelled: true, eof: true },
    a2a: { taskId, coldQuery: true, streamEvents: stream.length, officialMethods: ["SendMessage", "GetTask", "CancelTask", "SendStreamingMessage", "SubscribeToTask"],
      permissionFollowup: true, scopeRejection: true, subscriptionEvents: subscriptionEvents.length, coldWaits },
    boundary: "installed bins without source loader; official ACP/A2A SDKs; installed public A2A SDK; localhost deterministic model" });
});
