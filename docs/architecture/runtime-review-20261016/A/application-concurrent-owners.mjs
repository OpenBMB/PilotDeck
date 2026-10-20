import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { FileRunRegistry } from "../../../../src/gateway/run/RunRegistry.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url)), self = fileURLToPath(import.meta.url);
const sessionId = "web:application-concurrent-owner";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
async function waitPath(path, check = () => {}) {
  for (let i = 0; i < 3000; i++) {
    try { await stat(path); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
    check(); await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${path}`);
}
async function seed(root) {
  await writeFile(join(root, "pilotdeck.yaml"), config);
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  await storage.transcript.recordSessionEvent(sessionId, "seed-turn", { type: "turn_started" });
  await storage.transcript.recordAcceptedInput(sessionId, "seed-turn", [{ role: "user", content: [{ type: "text", text: "shared application seed" }] }]);
  await storage.transcript.recordDurableMessage(sessionId, "seed-turn", { role: "assistant", content: [{ type: "text", text: "seed ready" }] });
  await storage.transcript.recordTurnResult(sessionId, "seed-turn", { type: "success", sessionId, turnId: "seed-turn", stopReason: "completed",
    usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z" });
  await storage.dispose();
  return { path: storage.transcriptPath, body: await readFile(storage.transcriptPath, "utf8") };
}
async function worker(root, name) {
  const storages = [], requests = [];
  let modelCalls = 0, targetStorage;
  const adapter = { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
    createSessionStorage(input) {
      const storage = createAgentProjectSessionStorage(input);
      storages.push(storage);
      if (input.sessionId === sessionId) {
        const restore = storage.restore.bind(storage);
        let restores = 0;
        storage.restore = async () => {
          const result = await restore();
          restores++;
          if (restores <= 2) {
            await save(join(root, `${name}.restore-${restores}.json`), { pid: process.pid, restores, result,
              path: storage.transcriptPath, state: storage.events.snapshotState() });
            await waitPath(join(root, `release-restore-${restores}`));
          }
          targetStorage = storage;
          return result;
        };
      }
      return storage;
    },
  };
  const model = {
    async *stream(request) {
      requests.push(structuredClone(request)); modelCalls++;
      assert.ok(modelCalls <= 2);
      if (modelCalls === 1) {
        assert.equal(JSON.stringify(request.messages).includes("shared application seed"), true);
        await save(join(root, `${name}.model-ready.json`), { pid: process.pid, modelCalls,
          state: targetStorage.events.snapshotState() });
        await waitPath(join(root, "execute"));
        yield { type: "tool_call_end", toolCall: { id: `bash-${name}`, name: "bash",
          input: { command: `printf '%s\\n' '${name}' >> application-shared-effects.txt`, timeout: 5000 } } };
        yield { type: "message_end", finishReason: "tool_call" };
      } else {
        yield { type: "text_delta", text: `${name} application complete` };
        yield { type: "message_end", finishReason: "stop" };
      }
    },
    async complete() { return { role: "assistant", content: [{ type: "text", text: '{"title":"Owner review"}' }], finishReason: "stop" }; },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    permissionMode: "bypassPermissions", nativeSessionStorage: adapter, __testModelFactory: () => model });
  let server, client;
  try {
    server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: `audit-app-${name}` });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    await save(join(root, `${name}.gateway-ready.json`), { pid: process.pid, wsUrl: server.wsUrl });
    await waitPath(join(root, "submit"));
    const remote = new RemoteGateway(client), input = { sessionKey: sessionId, projectKey: root,
      channelKey: "test", runId: `run-${name}`, message: `execute application ${name}`, timeoutMs: 25000 };
    const events = [];
    for await (const event of remote.submitTurn(input)) events.push(event);
    const record = await remote.runGet(input), saved = await remote.runEvents(input);
    const replay = [];
    for await (const event of remote.submitTurn(input)) replay.push(event);
    assert.deepEqual(replay, saved.events.map(item => item.event));
    assert.equal(record.state, "completed");
    assert.equal(modelCalls, 2);
    const tool = events.filter(event => event.type === "tool_call_finished");
    assert.equal(tool.length, 1); assert.equal(tool[0].ok, true); assert.equal(tool[0].data.exitCode, 0);
    assert.ok(events.some(event => event.type === "turn_completed" && event.finishReason === "completed"));
    const live = await targetStorage.events.read();
    assert.deepEqual(live.entries.filter(entry => entry.type === "turn_result").map(entry => [entry.turnId, entry.result.type]),
      [["seed-turn", "success"], [input.runId, "success"]]);
    await save(join(root, `${name}.report.json`), { name, pid: process.pid, input, events, record, saved, replay, requests, live, modelCalls });
    await save(join(root, `${name}.done.json`), { pid: process.pid });
    await waitPath(join(root, "dispose"));
  } finally {
    client?.close(); await server?.close(); await local.dispose();
    for (const storage of storages) await storage.dispose();
  }
}
async function restart(root) {
  let modelCalls = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    permissionMode: "bypassPermissions", __testModelFactory: () => ({
      async *stream() { modelCalls++; throw new Error("Restart must not reach model"); },
      async complete() { throw new Error("Restart must not request title"); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
      getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
    }) });
  let server, client;
  try {
    const seedState = await load(join(root, "seed.json"));
    const before = await readFile(seedState.path, "utf8");
    server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: "audit-app-restart" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" }); await client.connect();
    const remote = new RemoteGateway(client), replays = [];
    for (const name of ["child-a", "child-b"]) {
      const previous = await load(join(root, `${name}.report.json`)), events = [];
      for await (const event of remote.submitTurn(previous.input)) events.push(event);
      const record = await remote.runGet(previous.input);
      assert.deepEqual(record, previous.record);
      assert.deepEqual(events, previous.saved.events.map(item => item.event));
      replays.push({ name, events, record });
    }
    assert.equal(await readFile(seedState.path, "utf8"), before);
    const input = { sessionKey: sessionId, projectKey: root, channelKey: "test", runId: "restart-new-run",
      message: "continue after two application owners", timeoutMs: 15000 }, events = [];
    for await (const event of remote.submitTurn(input)) events.push(event);
    assert.ok(events.some(event => event.type === "error" && event.code === "gateway_submit_failed" && /sequence must increase/.test(event.message)));
    const record = await remote.runGet(input); assert.equal(record.state, "failed");
    assert.equal(modelCalls, 0);
    assert.equal(await readFile(seedState.path, "utf8"), before);
    const effects = (await readFile(join(root, "application-shared-effects.txt"), "utf8")).trim().split("\n").sort();
    assert.deepEqual(effects, ["child-a", "child-b"]);
    await save(join(root, "restart.json"), { pid: process.pid, replays, input, events, record,
      modelCalls, nativeBytesUnchanged: true, effectBytesUnchanged: true });
  } finally { client?.close(); await server?.close(); await local.dispose(); }
}
async function main() {
  const base = fileURLToPath(new URL("./artifacts/application-concurrent-owners/", import.meta.url));
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(join(base, "run-")), workers = [];
  const launch = name => {
    const argv = ["--import", "tsx", self, name === "restart" ? "--restart" : "--worker", root, name];
    const child = spawn(process.execPath, argv, { cwd: repo, env: process.env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const item = { name, pid: child.pid, argv, child, terminal: false, stdout: "", stderr: "" };
    item.closed = new Promise(resolve => {
      child.once("error", error => { item.error = error.message; });
      child.once("close", (code, signal) => { item.terminal = true; item.exit = { code, signal }; resolve(item.exit); });
    });
    child.stdout.on("data", bytes => { item.stdout += String(bytes); }); child.stderr.on("data", bytes => { item.stderr += String(bytes); });
    item.watchdog = setTimeout(() => { item.timedOut = true; try { process.kill(-item.pid, "SIGKILL"); } catch {} }, 60000);
    item.closed.then(() => clearTimeout(item.watchdog)); workers.push(item); return item;
  };
  let failure, result;
  try {
    await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      limits: "Two createLocalGateway processes sharing native storage and default FileRunRegistry, different runId/same session. Transparent post-restore barriers and deterministic model, actual source stdio/Bash/WebSocket; not isolated-provider/Linux deployment." });
    const seedState = await seed(root); await save(join(root, "seed.json"), seedState);
    launch("child-a"); launch("child-b");
    const check = () => { for (const item of workers) assert.equal(item.terminal, false, item.stderr); };
    const both = async suffix => { for (const item of workers) await waitPath(join(root, `${item.name}.${suffix}.json`), check); };
    await both("gateway-ready"); await writeFile(join(root, "submit"), "submit\n");
    for (const count of [1, 2]) {
      await both(`restore-${count}`);
      for (const item of workers) {
        const restored = await load(join(root, `${item.name}.restore-${count}.json`));
        assert.equal(restored.result.entries.length, 4); assert.deepEqual(restored.result.diagnostics, []);
      }
      await writeFile(join(root, `release-restore-${count}`), "release\n");
    }
    await both("model-ready");
    const rows = execFileSync("ps", ["-axo", "pid=,ppid=,pgid=,command="], { encoding: "utf8" }).trim().split("\n").map(line => {
      const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
      return { pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), command: match[4] };
    });
    const processes = workers.map(item => ({ name: item.name, members: rows.filter(row => row.pgid === item.pid) }));
    for (const group of processes) assert.ok(group.members.some(row => row.command.includes("pilotdeck-agent-loop-sidecar.ts")));
    await save(join(root, "processes.json"), processes);
    await assert.rejects(readFile(join(root, "application-shared-effects.txt")), error => error.code === "ENOENT");
    await writeFile(join(root, "execute"), "execute\n"); await both("done");
    const reports = await Promise.all(workers.map(item => load(join(root, `${item.name}.report.json`))));
    const raw = await readTranscript(seedState.path); assert.deepEqual(raw.diagnostics, []);
    const registry = new FileRunRegistry(join(root, "runs", "registry.json"));
    const records = await Promise.all(reports.map(report => registry.get(report.input)));
    assert.deepEqual(records.map(record => record.state), ["completed", "completed"]);
    const counts = new Map(); for (const entry of raw.entries) counts.set(entry.sequence, (counts.get(entry.sequence) ?? 0) + 1);
    const duplicateSequences = [...counts].filter(([, count]) => count > 1); assert.ok(duplicateSequences.length);
    const reader = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let restoreError;
    try { await assert.rejects(reader.restore(), error => { restoreError = { code: error.code, message: error.message }; return error.code === "sequence_not_increasing"; }); }
    finally { await reader.dispose(); }
    const effects = (await readFile(join(root, "application-shared-effects.txt"), "utf8")).trim().split("\n").sort();
    assert.deepEqual(effects, ["child-a", "child-b"]);
    result = { pids: workers.map(item => item.pid), sharedSessionId: sessionId, runIds: reports.map(report => report.input.runId),
      registryStates: records.map(record => record.state), liveResultTypes: reports.map(report => report.live.entries.find(entry => entry.type === "turn_result" && entry.turnId === report.input.runId).result.type),
      modelCalls: reports.map(report => report.modelCalls), effects, duplicateSequences, restoreError };
    await save(join(root, "raw.json"), raw); await save(join(root, "registry-records.json"), records);
    await writeFile(join(root, "dispose"), "dispose\n");
    for (const item of workers) assert.deepEqual(await item.closed, { code: 0, signal: null }, item.stderr);
    const restarted = launch("restart");
    assert.deepEqual(await restarted.closed, { code: 0, signal: null }, restarted.stderr);
    const restartReport = await load(join(root, "restart.json"));
    result.restart = { pid: restarted.pid, registryStates: restartReport.replays.map(item => item.record.state),
      newRunState: restartReport.record.state, newRunCode: restartReport.events.find(event => event.type === "error").code,
      modelCalls: restartReport.modelCalls, nativeBytesUnchanged: restartReport.nativeBytesUnchanged };
    assert.equal(workers.every(item => !item.timedOut && !item.error), true);
    for (const item of workers) assert.throws(() => process.kill(-item.pid, 0), error => error.code === "ESRCH");
  } catch (error) { failure = error; }
  finally {
    for (const item of workers) if (!item.terminal) try { process.kill(-item.pid, "SIGKILL"); } catch {}
    await Promise.all(workers.map(item => item.closed));
    await save(join(root, "workers.json"), workers.map(({ child, closed, watchdog, ...item }) => item));
    await save(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", result, error: failure?.stack });
    console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", result }));
  }
  if (failure) throw failure;
}
if (process.argv[2] === "--worker") await worker(...process.argv.slice(3));
else if (process.argv[2] === "--restart") await restart(process.argv[3]);
else await main();
