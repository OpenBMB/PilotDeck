import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { resumeAgentSession } from "../../../../src/session/resume/resumeAgentSession.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.ts";
import { createBashTool } from "../../../../src/tool/builtin/bash.ts";
import { SessionRouter } from "../../../../src/gateway/SessionRouter.ts";
import { InProcessGateway } from "../../../../src/gateway/client/InProcessGateway.ts";
import { FileRunRegistry } from "../../../../src/gateway/run/RunRegistry.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { readWebSessionMessages } from "../../../../src/web/server/readSessionMessages.ts";
import { createNodeSessionCatalog } from "../../../../src/session/catalog/NodeSessionCatalog.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const self = fileURLToPath(import.meta.url);
const ownerScript = fileURLToPath(new URL("./queue-process-recovery.mjs", import.meta.url));
const sessionId = "web:queue-process-recovery";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const drain = async stream => { const events = []; for await (const event of stream) events.push(event); return events; };

async function recover(root, phase) {
  const ready = await load(join(root, "owner.ready.json"));
  assert.throws(() => process.kill(ready.pid, 0), error => error.code === "ESRCH");
  const pendingCase = phase === "enqueue-before-ack";
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  assert.equal(await readFile(storage.transcriptPath, "utf8"), ready.body);
  const tools = new ToolRegistry();
  tools.register(createBashTool());
  const calls = {}, requests = [], processes = [];
  const model = {
    async prepare({ request, context }) {
      requests.push({ turnId: context.turnId, request: structuredClone(request) });
      return { request, provider: "test", model: "test" };
    },
    async *stream({ context }) {
      const turnId = context.turnId;
      assert.ok(["original-turn", "wake-turn", "gateway-fresh"].includes(turnId));
      const count = calls[turnId] = (calls[turnId] ?? 0) + 1;
      assert.ok(count <= 2);
      if (count === 1) {
        const rows = execFileSync("ps", ["-axo", "pid=,ppid=,pgid=,command="], { encoding: "utf8" })
          .trim().split("\n").map(line => {
            const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
            return { pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), command: match[4] };
          }).filter(row => row.ppid === process.pid && row.command.includes("pilotdeck-agent-loop-sidecar.ts"));
        assert.equal(rows.length, 1);
        processes.push({ turnId, rows });
        yield { type: "tool_call_end", toolCall: { id: `bash-${turnId}`, name: "bash",
          input: { command: `printf '%s\\n' '${turnId}' >> ${turnId}.txt`, timeout: 5000 } } };
        yield { type: "message_end", finishReason: "tool_call" };
      } else {
        assert.equal(await readFile(join(root, `${turnId}.txt`), "utf8"), `${turnId}\n`);
        yield { type: "text_delta", text: `completed ${turnId}` };
        yield { type: "message_end", finishReason: "stop" };
      }
    },
  };
  const resumed = await resumeAgentSession({ sessionId, storage,
    config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: root,
      isSubagent: true, permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: root,
        additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {}, tools: { registry: tools }, ports: { model } },
  });
  assert.deepEqual(resumed.diagnostics, []);
  assert.equal(resumed.handle.pendingTurns().length, pendingCase ? 1 : 0);
  const registry = new FileRunRegistry(join(root, "gateway-registry.json"));
  let creations = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
    creations++; assert.equal(creations, 1); return resumed.handle;
  } });
  const gateway = new InProcessGateway(router, { runRegistry: registry,
    readSessionMessages: input => readWebSessionMessages(input, { projectRoot: root, pilotHome: root,
      sessionCatalog: createNodeSessionCatalog() }),
  });
  let server, client, reader;
  try {
    server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "audit-queue-process" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client);
    const ref = runId => ({ sessionKey: sessionId, projectKey: root, runId });
    const input = runId => ({ ...ref(runId), channelKey: "test", message: "gateway request after recovery", timeoutMs: 20000 });
    let blocked;
    if (pendingCase) {
      const events = await drain(remote.submitTurn(input("gateway-blocked")));
      const record = await remote.runGet(ref("gateway-blocked"));
      assert.ok(events.some(event => event.type === "error" && event.code === "gateway_submit_failed" && /active turn/.test(event.message)));
      assert.equal(record.state, "failed");
      assert.deepEqual(calls, {});
      assert.equal(resumed.handle.pendingTurns().length, 1);
      const entries = (await storage.restore()).entries;
      assert.equal(entries.some(entry => entry.type === "turn_started" && entry.turnId === "gateway-blocked"), false);
      const beforeReplayBody = await readFile(storage.transcriptPath, "utf8");
      const replay = await drain(remote.submitTurn(input("gateway-blocked")));
      const saved = await remote.runEvents(ref("gateway-blocked"));
      assert.deepEqual(replay, saved.events.map(item => item.event));
      assert.equal(await readFile(storage.transcriptPath, "utf8"), beforeReplayBody);
      assert.deepEqual(calls, {});
      blocked = { events, record, replay, saved, entries };
      await resumed.handle.followup({ type: "text", text: "explicit owner wake" }, { itemId: "wake-item", turnId: "wake-turn" });
      let timer;
      try {
        await Promise.race([resumed.handle.whenIdle(), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Real sidecar queue drain timed out")), 20000);
        })]);
      } finally { clearTimeout(timer); }
      assert.deepEqual(calls, { "original-turn": 2, "wake-turn": 2 });
      assert.equal(await remote.runGet(ref("original-turn")), undefined);
      assert.equal(await remote.runGet(ref("wake-turn")), undefined);
    }
    const events = await drain(remote.submitTurn(input("gateway-fresh")));
    assert.ok(events.some(event => event.type === "turn_completed" && event.finishReason === "completed"));
    assert.equal(events.some(event => event.type === "error"), false);
    const toolEvents = events.filter(event => event.type === "tool_call_finished");
    assert.equal(toolEvents.length, 1);
    assert.equal(toolEvents[0].ok, true);
    assert.equal(toolEvents[0].data.exitCode, 0);
    const record = await remote.runGet(ref("gateway-fresh"));
    assert.equal(record.state, "completed");
    const callsBeforeReplay = structuredClone(calls);
    const replay = await drain(remote.submitTurn(input("gateway-fresh")));
    const saved = await remote.runEvents(ref("gateway-fresh"));
    assert.deepEqual(replay, saved.events.map(item => item.event));
    assert.deepEqual(await remote.runReattach(ref("gateway-fresh")), record);
    assert.deepEqual(calls, callsBeforeReplay);
    const history = await remote.readSessionMessages(ref("gateway-fresh"));
    reader = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reader.restore();
    assert.deepEqual(restored.diagnostics, []);
    const expected = pendingCase ? ["original-turn", "wake-turn", "gateway-fresh"] : ["gateway-fresh"];
    assert.deepEqual(restored.entries.filter(entry => entry.type === "turn_result").map(entry => entry.turnId), expected);
    for (const turnId of expected) {
      assert.equal(await readFile(join(root, `${turnId}.txt`), "utf8"), `${turnId}\n`);
      assert.equal(restored.entries.filter(entry => entry.type === "tool_result" && entry.turnId === turnId).length, 1);
      assert.equal(history.messages.some(message => message.text === `completed ${turnId}`), true);
      const accepted = restored.entries.find(entry => entry.type === "accepted_input" && entry.turnId === turnId);
      assert.deepEqual(accepted.messages, accepted.runtimeCommit.input);
      const request = requests.find(item => item.turnId === turnId);
      assert.ok(request);
      for (const message of accepted.messages) for (const block of message.content) {
        if (block.type === "text") assert.equal(JSON.stringify(request.request.messages).includes(block.text), true);
      }
    }
    if (!pendingCase) {
      assert.equal(restored.entries.some(entry => entry.type === "accepted_input" && entry.turnId === "original-turn"), false);
      await assert.rejects(readFile(join(root, "original-turn.txt")), error => error.code === "ENOENT");
      assert.equal(await remote.runGet(ref("original-turn")), undefined);
      assert.equal(JSON.stringify(requests).includes("original queued input"), false);
    }
    const peerSeed = await load(join(root, "peer.json"));
    assert.equal(await readFile(peerSeed.path, "utf8"), peerSeed.body);
    const result = { phase, ownerPid: ready.pid, recoveryPid: process.pid, pendingCase,
      blockedCode: blocked?.events.find(event => event.type === "error")?.code,
      blockedRegistry: blocked?.record.state, calls, resultTurns: expected, sidecars: processes.map(item => ({ turnId: item.turnId, pid: item.rows[0].pid })),
      gatewayRegistry: record.state, queuedRunsAbsentFromRegistry: true, originalClaimUnresolved: !pendingCase,
      duplicateNoExecution: true, peerBytesUnchanged: true };
    await save(join(root, "report.json"), { result, blocked, events, record, replay, saved, history, restored, requests, processes });
    console.log(JSON.stringify(result));
  } finally {
    client?.close();
    await server?.close();
    gateway.dispose();
    await router.shutdown();
    await resumed.session.dispose();
    await reader?.dispose();
    await storage.dispose();
  }
}

async function replayAfterRestart(root, phase) {
  const previous = await load(join(root, "report.json"));
  const path = previous.restored.entries.length ? (await load(join(root, "owner.ready.json"))).path : undefined;
  const beforeBody = await readFile(path, "utf8");
  let creations = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
    creations++; throw new Error("Duplicate must not create a session after receiver restart");
  } });
  const gateway = new InProcessGateway(router, { runRegistry: new FileRunRegistry(join(root, "gateway-registry.json")) });
  let server, client;
  try {
    server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "audit-queue-restart" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client), records = [];
    for (const runId of [...(previous.blocked ? ["gateway-blocked"] : []), "gateway-fresh"]) {
      const ref = { sessionKey: sessionId, projectKey: root, runId };
      const record = await remote.runGet(ref), saved = await remote.runEvents(ref);
      const events = await drain(remote.submitTurn({ ...ref, channelKey: "test", message: "gateway request after recovery", timeoutMs: 20000 }));
      assert.deepEqual(record, runId === "gateway-blocked" ? previous.blocked.record : previous.record);
      assert.deepEqual(events, saved.events.map(item => item.event));
      assert.deepEqual(await remote.runReattach(ref), record);
      records.push({ runId, record, events });
    }
    for (const runId of ["original-turn", "wake-turn"]) {
      assert.equal(await remote.runGet({ sessionKey: sessionId, projectKey: root, runId }), undefined);
    }
    assert.equal(creations, 0);
    assert.equal(await readFile(path, "utf8"), beforeBody);
    await save(join(root, "restart.json"), { phase, pid: process.pid, creations, nativeBytesUnchanged: true, records });
  } finally {
    client?.close(); await server?.close(); gateway.dispose(); await router.shutdown();
  }
}

async function main() {
  const base = fileURLToPath(new URL("./artifacts/queue-process-gateway/", import.meta.url));
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(join(base, "run-")), workers = [], results = [];
  const launch = (role, caseRoot, phase) => {
    const argv = ["--import", "tsx", role === "owner" ? ownerScript : self, "--worker", role, caseRoot, phase];
    const child = spawn(process.execPath, argv, { cwd: repo, env: process.env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const item = { role, phase, pid: child.pid, argv, child, terminal: false, stdout: "", stderr: "" };
    item.closed = new Promise(resolve => {
      child.once("error", error => { item.error = error.message; });
      child.once("close", (code, signal) => { item.terminal = true; item.exit = { code, signal }; resolve(item.exit); });
    });
    child.stdout.on("data", bytes => { item.stdout += String(bytes); });
    child.stderr.on("data", bytes => { item.stderr += String(bytes); });
    item.watchdog = setTimeout(() => { item.timedOut = true; try { process.kill(-item.pid, "SIGKILL"); } catch {} }, 60000);
    item.closed.then(() => clearTimeout(item.watchdog));
    workers.push(item);
    return item;
  };
  let failure;
  try {
    await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      limits: "Real killed owner, native resume, Gateway/SDK WebSocket, default source stdio and real Bash with deterministic model port; not full application createLocalGateway, real provider, nsjail, concurrent owners or power loss." });
    for (const phase of ["enqueue-before-ack", "started-before-ack"]) {
      const caseRoot = join(root, phase);
      await mkdir(caseRoot);
      const owner = launch("owner", caseRoot, phase);
      let ready = false;
      for (let i = 0; i < 2000; i++) {
        try { await stat(join(caseRoot, "owner.ready.json")); await load(join(caseRoot, "owner.ready.json")); ready = true; break; }
        catch (error) { if (error.code !== "ENOENT") throw error; }
        assert.equal(owner.terminal, false, owner.stderr);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.equal(ready, true);
      assert.equal(owner.child.kill("SIGKILL"), true);
      assert.deepEqual(await owner.closed, { code: null, signal: "SIGKILL" });
      const observer = launch("recover", caseRoot, phase);
      assert.deepEqual(await observer.closed, { code: 0, signal: null }, observer.stderr);
      const restarted = launch("replay", caseRoot, phase);
      assert.deepEqual(await restarted.closed, { code: 0, signal: null }, restarted.stderr);
      const restart = await load(join(caseRoot, "restart.json"));
      results.push({ ...(await load(join(caseRoot, "report.json"))).result,
        restartPid: restart.pid, restartNoSessionCreation: restart.creations === 0, restartNativeBytesUnchanged: restart.nativeBytesUnchanged });
    }
    assert.equal(workers.every(item => !item.error && !item.timedOut), true);
    for (const item of workers) assert.throws(() => process.kill(-item.pid, 0), error => error.code === "ESRCH");
  } catch (error) { failure = error; }
  finally {
    for (const item of workers) if (!item.terminal) try { process.kill(-item.pid, "SIGKILL"); } catch {}
    await Promise.all(workers.map(item => item.closed));
    await save(join(root, "workers.json"), workers.map(({ child, closed, watchdog, ...item }) => item));
    await save(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", results, error: failure?.stack });
    console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", workers: workers.length, results }));
  }
  if (failure) throw failure;
}

if (process.argv[2] === "--worker") {
  if (process.argv[3] === "replay") await replayAfterRestart(...process.argv.slice(4));
  else await recover(...process.argv.slice(4));
}
else await main();
