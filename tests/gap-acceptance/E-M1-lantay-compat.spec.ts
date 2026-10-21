import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { WebSocketServer } from "ws";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { createPilotDeckClient } from "../../packages/sdk/src/index.js";
import { validateModuleMessage } from "../../src/agent/modules/protocol.js";
import { InProcessModuleAdapter } from "../../src/agent/modules/transport/moduleRuntime.js";
import { AgentLoopSidecarServer } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarExecution } from "../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

const oldRoot = "/tmp/pilotdeck-M1-lantay-45838cf-source";
const load = (path: string) => import(pathToFileURL(join(oldRoot, path)).href);

test("real cross-version sidecar turns distinguish plugin rejection from reverse durable delivery", { timeout: 30000 }, async () => {
  const oldClient = await load("src/agent/modules/transport/agentLoopSidecarClient.ts");
  const oldServer = await load("src/agent/modules/transport/agentLoopSidecarServer.ts");
  const oldExecution = await load("src/cli/pilotdeck-agent-loop-default-factory.ts");
  const oldPorts = await load("src/agent/modules/transport/sidecarHostModulePorts.ts");
  const facts = [];
  for (const scenario of [
    { direction: "current-host-to-branch-sidecar-default", hostCurrent: true, agentLoop: undefined },
    { direction: "current-host-to-branch-sidecar-minimal", hostCurrent: true, agentLoop: { preset: "minimal", plugins: [] } },
    { direction: "current-host-to-branch-sidecar-legacy", hostCurrent: true, agentLoop: { preset: "legacy" } },
    { direction: "branch-host-to-current-sidecar", hostCurrent: false, agentLoop: undefined },
  ]) {
    const { direction, hostCurrent, agentLoop } = scenario;
    const messages: any[] = []; const wire: any[] = []; const sent: any[] = []; let modelCalls = 0;
    const input = new PassThrough(); const output = new PassThrough();
    const queue: unknown[] = []; let wake: (() => void) | undefined; let ended = false; let buffered = "";
    output.on("data", chunk => { buffered += String(chunk); const lines = buffered.split("\n"); buffered = lines.pop()!;
      for (const line of lines) if (line) { const frame = JSON.parse(line); wire.push(frame); queue.push(frame); } wake?.(); });
    const Server = hostCurrent ? oldServer.AgentLoopSidecarServer : AgentLoopSidecarServer;
    const execution = hostCurrent ? oldExecution.createSidecarExecution : createSidecarExecution;
    const server = new Server(execution); const serving = server.serve(input, output).finally(() => { ended = true; wake?.(); });
    const factory = hostCurrent ? createAgentLoopSidecarRuntimeFactory : oldClient.createAgentLoopSidecarRuntimeFactory;
    const compose = hostCurrent ? createSidecarModuleComposition : oldPorts.createSidecarModuleComposition;
    const runner = factory({ connect: () => ({ send(message: unknown) { sent.push(message); input.write(JSON.stringify(message) + "\n"); },
      receive: () => ({ async *[Symbol.asyncIterator]() { while (!ended || queue.length) { if (queue.length) yield queue.shift(); else await new Promise<void>(r => { wake = r; }); } } }),
      close() { input.end(); } }) })({ config: { ...(agentLoop ? { agentLoop } : {}), provider: "fixture", model: "fixed", cwd: "/workspace",
        permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }) },
      capabilities: { transport: {} },
      sidecarModules: compose({ model: { async prepare({ request }: any) { return { request, provider: request.provider, model: request.model }; },
        async *stream() { modelCalls++; yield { type: "message_start", role: "assistant" }; yield { type: "text_delta", text: "known cross-version text" }; yield { type: "message_end", finishReason: "stop" }; } },
        toolExecution: { list: () => [], executeAll: async () => [] } }) });
    try {
      const turn = { sessionId: "compat", turnId: direction, messages: [{ role: "user", content: [{ type: "text", text: "short" }] }] };
      const onDurableMessage = (message: unknown) => { messages.push(message); };
      const iterator = runner.run(hostCurrent ? { turn, host: { persistence: { onDurableMessage } } }
        : { ...turn, onDurableMessage });
      if (hostCurrent) {
        await assert.rejects(iterator.next(), /does not support AgentLoop plugins/);
        assert.equal(messages.length, 0);
        assert.equal(wire.some(f => f.kind === "event"), false);
        assert.equal(sent.some(f => f.method === "execute"), false);
        assert.equal(modelCalls, 0);
        facts.push({ direction, profile: agentLoop ?? "implicit-default", outcome: "explicit-capability-rejection-before-execute", modelCalls, durableMessages: messages, sent, wire });
      } else {
        let result; while (true) { const next = await iterator.next(); if (next.done) { result = next.value; break; } }
        assert.equal(result.result.type, "success"); assert.equal(messages.length, 1); assert.equal(modelCalls, 1);
        assert.equal(messages[0].content.find((block: any) => block.type === "text")?.text, "known cross-version text");
        facts.push({ direction, profile: "archived-host-default", modelCalls, durableMessages: messages, sent, wire, result });
      }
    } finally { input.end(); await serving; if (typeof server.close === "function") await server.close(); }
  }
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-lantay-turns.json"), JSON.stringify({ facts,
    boundary: "real cross-version host/sidecar execution and legacy callback; in-memory callback is not durable Transcript same-entry receipt proof" }, null, 2));
});
test("user-selected branch snapshot public SDK and Gateway work in both directions", { timeout: 30000 }, async () => {
  const oldServer = await load("src/gateway/server/GatewayWsConnection.ts");
  const oldSdk = await load("packages/sdk/dist/index.js");
  const facts = [];
  for (const direction of ["current-sdk-to-branch-gateway", "branch-sdk-to-current-gateway"] as const) {
    let calls = 0; const wire: unknown[] = [];
    const gateway = { async describeServer() { return { capabilities: [] }; },
      async listSessions() { calls++; return { sessions: [{ sessionId: "old-known-session", title: "known" }] }; }, async abortTurn() {} };
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    server.on("connection", socket => {
      const Server = direction === "current-sdk-to-branch-gateway" ? oldServer.GatewayWsConnection : GatewayWsConnection;
      new Server({ onMessage: (handler: (s: string) => void) => socket.on("message", data => { wire.push(JSON.parse(data.toString())); handler(data.toString()); }),
        onClose: (handler: () => void) => socket.on("close", handler), sendText: (s: string) => socket.send(s),
        close: (code?: number, reason?: string) => socket.close(code, reason) }, { token: "test", serverVersion: direction, gateway });
    });
    await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address !== "string");
    const create = direction === "current-sdk-to-branch-gateway" ? createPilotDeckClient : oldSdk.createPilotDeckClient;
    const client = create({ gatewayUrl: `ws://127.0.0.1:${address.port}`, authToken: "test", projectKey: "p" });
    try {
      const sessions = await client.sessions.list(); assert.equal(sessions[0].sessionId, "old-known-session");
      assert.equal(calls, 1); facts.push({ direction, calls, wire, sessions });
    } finally { await client.close(); for (const socket of server.clients) socket.terminate(); await new Promise<void>(done => server.close(() => done())); }
  }
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-lantay-gateway.json"), JSON.stringify({ branch: "standalone_alpha1_lantay", commit: "45838cf69f476edf8358617ab613698e0896fac5", facts,
    boundary: "real SDK public client and real Gateway over WS; minimal business owner stub, no model" }, null, 2));
});

test("actual old and current sidecar servers advertise distinct receipt capabilities without forged old flags", async () => {
  const oldServer = await load("src/agent/modules/transport/agentLoopSidecarServer.ts");
  const facts = [];
  for (const [name, Server] of [["branch", oldServer.AgentLoopSidecarServer], ["current", AgentLoopSidecarServer]] as const) {
    const input = new PassThrough(); const output = new PassThrough(); const responses: any[] = [];
    let buffered = ""; let ready: (() => void) | undefined;
    output.on("data", chunk => { buffered += String(chunk); const lines = buffered.split("\n"); buffered = lines.pop()!;
      for (const line of lines) if (line) responses.push(JSON.parse(line)); if (responses.length >= 2) ready?.(); });
    const server = new Server(() => { throw new Error("handshake must not execute business"); });
    const serving = server.serve(input, output);
    input.write(JSON.stringify({ kind: "request", messageId: "h", method: "hello", payload: { runtimeObservation: 1 } }) + "\n");
    input.write(JSON.stringify({ kind: "request", messageId: "c", method: "capabilities", payload: {} }) + "\n");
    await new Promise<void>((resolve, reject) => { const timer = setTimeout(() => reject(new Error("handshake timeout")), 3000);
      ready = () => { clearTimeout(timer); resolve(); }; if (responses.length >= 2) ready(); });
    const capabilities = responses.find(r => r.inReplyTo === "c").payload;
    assert.equal(capabilities.runtimeCommitReceipts, name === "branch" ? undefined : 1);
    input.end(); await serving; if (typeof server.close === "function") await server.close(); facts.push({ name, responses });
  }
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-lantay-capabilities.json"), JSON.stringify({ facts,
    boundary: "real sidecar handshake over JSON-lines; old lacks receipts, current advertises support; not proof of durable same-entry persistence" }, null, 2));
});

test("actual branch and current Module2 adapters validate each other's original frames", async () => {
  const oldProtocol = await load("src/agent/modules/protocol.ts");
  const oldRuntime = await load("src/agent/modules/transport/moduleRuntime.ts");
  const facts = [];
  for (const [name, Adapter, validate] of [["branch-to-current", oldRuntime.InProcessModuleAdapter, validateModuleMessage],
    ["current-to-branch", InProcessModuleAdapter, oldProtocol.validateModuleMessage]] as const) {
    const adapter = new Adapter({ capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", profiles: ["streaming"] }] },
      async *execute() { yield { eventType: "model.delta", payload: { text: "known" } }; } }, { moduleId: "model" });
    const hello = adapter.hello({ kind: "request", messageId: "hello", method: "hello", payload: {} });
    assert.equal(hello.protocolVersion, "2.0"); assert.equal(validate(hello).ok, true);
    const capabilities = adapter.capabilities({ kind: "request", messageId: "caps", method: "capabilities", payload: {} });
    assert.equal(validate(capabilities).ok, true);
    const frames = [];
    for await (const frame of adapter.execute({ kind: "request", messageId: "execute", method: "execute",
      runId: "r", operationId: "o", requestId: "q", payload: {} })) { assert.equal(validate(frame).ok, true); frames.push(frame); }
    assert.equal(frames.at(-1).outcome, "completed"); facts.push({ name, hello, capabilities, frames });
  }
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-lantay-module.json"), JSON.stringify({ facts,
    boundary: "real archived/current Module2 adapters and validators; known frames, not full sidecar receipt persistence" }, null, 2));
});
