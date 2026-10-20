import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { createAgentSessionWithStorage } from "../../../../src/agent/session/createAgentSession.ts";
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
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const pause = () => new Promise(resolve => setTimeout(resolve, 10));
async function waitPath(path, check = () => {}) {
  for (let attempt = 0; attempt < 2500; attempt++) {
    try { await stat(path); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
    check();
    await pause();
  }
  throw new Error(`Timed out waiting for ${path}`);
}

async function worker(root, name) {
  const workspace = join(root, "workspace"), control = join(root, "control"), pilotHome = join(root, name);
  await mkdir(pilotHome);
  const sessionId = `web:artifact-process-${name}`, runId = `artifact-run-${name}`;
  const storage = createAgentProjectSessionStorage({ projectRoot: workspace, pilotHome, sessionId });
  const tools = new ToolRegistry();
  tools.register(createBashTool());
  let modelCalls = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => createAgentSessionWithStorage({
    sessionId, storage, transcript: storage.transcript, collectFileArtifacts: true,
    config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: workspace,
      isSubagent: true, permissionMode: "bypassPermissions", permissionContext: {
        mode: "bypassPermissions", cwd: workspace, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
      } },
    dependencies: { router: {}, tools: { registry: tools }, ports: { model: {
      async prepare({ request }) { return { request, provider: "test", model: "test" }; },
      async *stream() {
        modelCalls++;
        assert.ok(modelCalls <= 2);
        if (modelCalls === 1) {
          await save(join(control, `${name}.baseline.json`), { pid: process.pid, sessionId, modelCalls });
          await waitPath(join(control, "write"));
          yield { type: "tool_call_end", toolCall: { id: `bash-${name}`, name: "bash",
            input: { command: `printf '%s\\n' '${name} actual report' >> ${name}.txt`, timeout: 5000 } } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          assert.equal(await readFile(join(workspace, `${name}.txt`), "utf8"), `${name} actual report\n`);
          await save(join(control, `${name}.written.json`), { pid: process.pid, modelCalls });
          await waitPath(join(control, "finish"));
          yield { type: "text_delta", text: `${name} report complete` };
          yield { type: "message_end", finishReason: "stop" };
        }
      },
    } } },
  }).handle });
  const gateway = new InProcessGateway(router, { runRegistry: new FileRunRegistry(join(pilotHome, "registry.json")),
    readSessionMessages: input => readWebSessionMessages(input, { projectRoot: workspace, pilotHome,
      sessionCatalog: createNodeSessionCatalog() }),
  });
  let server, client, reader;
  try {
    server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "audit-artifact-process" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client);
    const input = { sessionKey: sessionId, projectKey: workspace, runId, channelKey: "test",
      message: `write ${name} report`, timeoutMs: 25000 };
    const live = [];
    for await (const event of remote.submitTurn(input)) live.push(event);
    const history = await remote.readSessionMessages(input);
    const replay = [];
    for await (const event of remote.submitTurn(input)) replay.push(event);
    const runEvents = await remote.runEvents(input), record = await remote.runGet(input);
    const calls = live.filter(event => event.type === "tool_call_finished");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].toolCallId, `bash-${name}`);
    assert.equal(calls[0].ok, true);
    assert.equal(calls[0].data.exitCode, 0);
    assert.equal(calls[0].data.command.includes(`>> ${name}.txt`), true);
    assert.equal(calls[0].data.command.includes(name === "child-a" ? "child-b.txt" : "child-a.txt"), false);
    assert.deepEqual(replay, runEvents.events.map(item => item.event));
    assert.deepEqual(await remote.runReattach(input), record);
    reader = createAgentProjectSessionStorage({ projectRoot: workspace, pilotHome, sessionId });
    const restored = await reader.restore();
    const artifacts = events => events.filter(event => event.type === "file_artifacts").flatMap(event => event.artifacts);
    const liveArtifacts = artifacts(live), durableArtifacts = artifacts(restored.entries);
    const historyArtifacts = history.messages.filter(message => message.kind === "file_artifacts").flatMap(message => message.artifacts);
    const paths = ["child-a.txt", "child-b.txt"];
    assert.deepEqual(liveArtifacts.map(item => item.path), paths);
    assert.deepEqual(liveArtifacts.map(item => item.source), ["workspace_diff", "workspace_diff"]);
    assert.deepEqual(liveArtifacts.map(item => item.status), ["complete", "complete"]);
    assert.deepEqual(artifacts(replay), liveArtifacts);
    assert.deepEqual(durableArtifacts, liveArtifacts);
    assert.deepEqual(historyArtifacts, liveArtifacts);
    assert.equal(modelCalls, 2);
    assert.equal(record.state, "completed");
    assert.equal(live.some(event => event.type === "error"), false);
    assert.deepEqual(restored.diagnostics, []);
    assert.deepEqual(restored.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result.type), ["success"]);
    assert.ok(live.findIndex(event => event.type === "file_artifacts") < live.findIndex(event => event.type === "turn_completed"));
    assert.ok(restored.entries.findIndex(entry => entry.type === "file_artifacts") < restored.entries.findIndex(entry => entry.type === "turn_result"));
    const summary = { name, pid: process.pid, sessionId, runId, modelCalls, registryState: record.state,
      livePaths: liveArtifacts.map(item => item.path), durablePaths: durableArtifacts.map(item => item.path),
      historyPaths: historyArtifacts.map(item => item.path), replayPaths: artifacts(replay).map(item => item.path),
      sources: liveArtifacts.map(item => item.source), diagnostics: restored.diagnostics };
    await save(join(pilotHome, "report.json"), { summary, live, replay, runEvents, record, history, restored });
    console.log(JSON.stringify(summary));
  } finally {
    client?.close();
    await server?.close();
    gateway.dispose();
    await router.shutdown();
    await reader?.dispose();
    await storage.dispose();
  }
}

async function main() {
  const base = fileURLToPath(new URL("./artifacts/artifact-process-gateway/", import.meta.url));
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(join(base, "run-")), workers = [], results = [];
  const workspace = join(root, "workspace"), control = join(root, "control");
  await mkdir(workspace);
  await mkdir(control);
  let failure;
  try {
    await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      execPath: process.execPath, head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      limits: "Two independent host Gateways, production source stdio loop, deterministic model ports, real Bash/local files; no isolation/provider/deployment acceptance." });
    for (const name of ["child-a", "child-b"]) {
      const argv = ["--import", "tsx", self, "--worker", root, name];
      const child = spawn(process.execPath, argv, { cwd: repo, env: process.env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
      const item = { name, pid: child.pid, argv, child, terminal: false, stdout: "", stderr: "" };
      item.closed = new Promise(resolve => {
        child.once("error", error => { item.error = error.message; });
        child.once("close", (code, signal) => { item.terminal = true; item.exit = { code, signal }; resolve(item.exit); });
      });
      child.stdout.on("data", bytes => { item.stdout += String(bytes); });
      child.stderr.on("data", bytes => { item.stderr += String(bytes); });
      item.watchdog = setTimeout(() => { item.timedOut = true; try { process.kill(-child.pid, "SIGKILL"); } catch {} }, 35000);
      item.closed.then(() => clearTimeout(item.watchdog));
      workers.push(item);
    }
    const check = () => {
      for (const item of workers) assert.equal(item.terminal, false, `${item.name} exited before barrier: ${item.stderr}`);
    };
    for (const item of workers) await waitPath(join(control, `${item.name}.baseline.json`), check);
    await writeFile(join(control, "write"), "write\n");
    for (const item of workers) await waitPath(join(control, `${item.name}.written.json`), check);
    const processes = execFileSync("ps", ["-axo", "pid=,ppid=,pgid=,command="], { encoding: "utf8" });
    const rows = processes.trim().split("\n").map(line => {
      const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
      assert.ok(match);
      return { pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), command: match[4] };
    });
    const processEvidence = workers.map(item => {
      const members = rows.filter(row => row.pgid === item.pid);
      assert.equal(members.some(row => row.pid === item.pid), true);
      assert.equal(members.some(row => row.ppid === item.pid && row.command.includes("pilotdeck-agent-loop-sidecar.ts")), true);
      return { worker: item.name, pgid: item.pid, members };
    });
    await save(join(root, "processes-at-finish-barrier.json"), processEvidence);
    await writeFile(join(control, "finish"), "finish\n");
    for (const item of workers) {
      assert.deepEqual(await item.closed, { code: 0, signal: null }, item.stderr);
      assert.equal(item.timedOut, undefined);
      assert.equal(item.error, undefined);
      results.push((await load(join(root, item.name, "report.json"))).summary);
      assert.equal(await readFile(join(workspace, `${item.name}.txt`), "utf8"), `${item.name} actual report\n`);
      assert.throws(() => process.kill(-item.pid, 0), error => error.code === "ESRCH");
    }
  } catch (error) { failure = error; }
  finally {
    for (const item of workers) {
      if (!item.terminal) try { process.kill(-item.pid, "SIGKILL"); } catch {}
    }
    await Promise.all(workers.map(item => item.closed));
    await save(join(root, "workers.json"), workers.map(({ child, closed, watchdog, ...item }) => item));
    await save(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", results, error: failure?.stack });
    console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", workers: workers.length,
      allTerminal: workers.every(item => item.terminal), results }));
  }
  if (failure) throw failure;
}

if (process.argv[2] === "--worker") await worker(...process.argv.slice(3));
else await main();
