import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { resumeAgentSession } from "../../../../src/session/resume/resumeAgentSession.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.ts";
import { createBashTool } from "../../../../src/tool/builtin/bash.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const self = fileURLToPath(import.meta.url);
const ownerScript = fileURLToPath(new URL("./queue-process-recovery.mjs", import.meta.url));
const sessionId = "web:queue-process-recovery";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
async function waitPath(path, check = () => {}) {
  for (let i = 0; i < 2500; i++) {
    try { await stat(path); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
    check();
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${path}`);
}
const native = root => createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });

async function executor(root, name) {
  const ready = await load(join(root, "owner.ready.json"));
  assert.throws(() => process.kill(ready.pid, 0), error => error.code === "ESRCH");
  const storage = native(root), tools = new ToolRegistry(), requests = [], calls = {};
  tools.register(createBashTool());
  const options = { sessionId, storage,
    config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: root, isSubagent: true,
      permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: root,
        additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {}, tools: { registry: tools }, ports: { model: {
      async prepare({ request, context }) {
        requests.push({ turnId: context.turnId, request: structuredClone(request) });
        return { request, provider: "test", model: "test" };
      },
      async *stream({ context }) {
        const turnId = context.turnId, count = calls[turnId] = (calls[turnId] ?? 0) + 1;
        assert.ok(count <= 2);
        if (turnId === "original-turn" && count === 1) {
          await save(join(root, `${name}.model-ready.json`), { name, pid: process.pid, turnId,
            nativeState: storage.events.snapshotState() });
          await waitPath(join(root, "execute"));
          yield { type: "tool_call_end", toolCall: { id: "original-shared-call", name: "bash",
            input: { command: `printf '%s\\n' '${name}' >> shared-original-effect.txt`, timeout: 5000 } } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          yield { type: "text_delta", text: `${name} completed ${turnId}` };
          yield { type: "message_end", finishReason: "stop" };
        }
      },
    } } },
  };
  const resumed = await resumeAgentSession(options);
  assert.deepEqual(resumed.diagnostics, []);
  assert.deepEqual(resumed.handle.pendingTurns().map(turn => turn.itemId), ["original-item"]);
  await save(join(root, `${name}.restored.json`), { name, pid: process.pid, pending: resumed.handle.pendingTurns(),
    nativeState: storage.events.snapshotState(), body: await readFile(storage.transcriptPath, "utf8") });
  await waitPath(join(root, "wake"));
  await resumed.handle.followup({ type: "text", text: `wake ${name}` }, { itemId: `wake-${name}`, turnId: `wake-${name}` });
  let timeout;
  try {
    await Promise.race([resumed.handle.whenIdle(), new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Concurrent queued turn drain timed out")), 20000);
    })]);
    const live = await storage.events.read();
    assert.deepEqual(calls, { "original-turn": 2, [`wake-${name}`]: 1 });
    assert.deepEqual(resumed.handle.pendingTurns(), []);
    assert.deepEqual(live.entries.filter(entry => entry.type === "turn_result").map(entry => [entry.turnId, entry.result.type]),
      [["original-turn", "success"], [`wake-${name}`, "success"]]);
    const tool = live.entries.filter(entry => entry.type === "tool_result");
    assert.equal(tool.length, 1);
    assert.equal(tool[0].result.type, "success");
    assert.equal(tool[0].result.data.exitCode, 0);
    assert.equal(tool[0].result.toolCallId, "original-shared-call");
    await save(join(root, `${name}.report.json`), { name, pid: process.pid, live, calls, requests });
  } finally {
    clearTimeout(timeout);
    await resumed.handle.dispose("audit_concurrent_done");
    await resumed.session.dispose();
    await storage.dispose();
  }
}

async function main() {
  const base = fileURLToPath(new URL("./artifacts/queue-concurrent-owners/", import.meta.url));
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(join(base, "run-")), workers = [];
  const launch = (role, name) => {
    const argv = role === "owner" ? ["--import", "tsx", ownerScript, "--worker", "owner", root, "enqueue-before-ack"]
      : ["--import", "tsx", self, "--worker", root, name];
    const child = spawn(process.execPath, argv, { cwd: repo, env: process.env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const item = { role, name, pid: child.pid, argv, child, terminal: false, stdout: "", stderr: "" };
    item.closed = new Promise(resolve => {
      child.once("error", error => { item.error = error.message; });
      child.once("close", (code, signal) => { item.terminal = true; item.exit = { code, signal }; resolve(item.exit); });
    });
    child.stdout.on("data", bytes => { item.stdout += String(bytes); });
    child.stderr.on("data", bytes => { item.stderr += String(bytes); });
    item.watchdog = setTimeout(() => { item.timedOut = true; try { process.kill(-item.pid, "SIGKILL"); } catch {} }, 45000);
    item.closed.then(() => clearTimeout(item.watchdog));
    workers.push(item);
    return item;
  };
  let failure, result;
  try {
    await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      limits: "Two independent resumeAgentSession owners deliberately opened on the same native session. Deterministic model, production source stdio and real Bash; no distributed singleton, full application bootstrap, real provider or nsjail claim." });
    const owner = launch("owner", "seed");
    await waitPath(join(root, "owner.ready.json"), () => assert.equal(owner.terminal, false, owner.stderr));
    const ready = await load(join(root, "owner.ready.json"));
    assert.equal(owner.child.kill("SIGKILL"), true);
    assert.deepEqual(await owner.closed, { code: null, signal: "SIGKILL" });
    const executors = [launch("executor", "child-a"), launch("executor", "child-b")];
    const check = () => { for (const worker of executors) assert.equal(worker.terminal, false, worker.stderr); };
    for (const worker of executors) await waitPath(join(root, `${worker.name}.restored.json`), check);
    const restored = await Promise.all(executors.map(worker => load(join(root, `${worker.name}.restored.json`))));
    for (const state of restored) {
      assert.equal(state.body, ready.body);
      assert.equal(state.nativeState.sequence, 1);
    }
    await writeFile(join(root, "wake"), "wake\n");
    for (const worker of executors) await waitPath(join(root, `${worker.name}.model-ready.json`), check);
    const processRows = execFileSync("ps", ["-axo", "pid=,ppid=,pgid=,command="], { encoding: "utf8" })
      .trim().split("\n").map(line => {
        const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
        return { pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), command: match[4] };
      });
    const processes = executors.map(worker => ({ name: worker.name, members: processRows.filter(row => row.pgid === worker.pid) }));
    for (const group of processes) assert.equal(group.members.some(row => row.command.includes("pilotdeck-agent-loop-sidecar.ts")), true);
    await save(join(root, "processes-before-effects.json"), processes);
    await assert.rejects(readFile(join(root, "shared-original-effect.txt")), error => error.code === "ENOENT");
    await writeFile(join(root, "execute"), "execute\n");
    for (const worker of executors) assert.deepEqual(await worker.closed, { code: 0, signal: null }, worker.stderr);
    const reports = await Promise.all(executors.map(worker => load(join(root, `${worker.name}.report.json`))));
    const effects = (await readFile(join(root, "shared-original-effect.txt"), "utf8")).trim().split("\n").sort();
    assert.deepEqual(effects, ["child-a", "child-b"]);
    const raw = await readTranscript(ready.path);
    assert.deepEqual(raw.diagnostics, []);
    const counts = new Map();
    for (const entry of raw.entries) counts.set(entry.sequence, (counts.get(entry.sequence) ?? 0) + 1);
    const duplicateSequences = [...counts].filter(([, count]) => count > 1);
    assert.ok(duplicateSequences.length > 0);
    const starts = raw.entries.filter(entry => entry.type === "turn_started" && entry.turnId === "original-turn");
    assert.equal(starts.length, 2);
    assert.equal(starts.every(entry => entry.inboxItemId === "original-item"), true);
    assert.equal(new Set(starts.map(entry => entry.entryId)).size, 2);
    const originalResults = raw.entries.filter(entry => entry.type === "tool_result" && entry.turnId === "original-turn");
    assert.equal(originalResults.length, 2);
    assert.equal(originalResults.every(entry => entry.result.type === "success" && entry.result.data.exitCode === 0), true);
    const storage = native(root);
    let restoreError;
    try {
      await assert.rejects(storage.restore(), error => { restoreError = { code: error.code, message: error.message }; return error.code === "sequence_not_increasing"; });
    } finally { await storage.dispose(); }
    const peer = await load(join(root, "peer.json"));
    assert.equal(await readFile(peer.path, "utf8"), peer.body);
    assert.equal(workers.every(worker => !worker.error && !worker.timedOut), true);
    for (const worker of workers) assert.throws(() => process.kill(-worker.pid, 0), error => error.code === "ESRCH");
    result = { ownerPid: owner.pid, executorPids: executors.map(worker => worker.pid), effects,
      originalStarts: starts.length, originalToolSuccesses: originalResults.length, duplicateSequences, restoreError,
      liveOriginalResults: reports.map(report => report.live.entries.find(entry => entry.type === "turn_result" && entry.turnId === "original-turn").result.type),
      peerBytesUnchanged: true, processes };
    await save(join(root, "native-read.json"), raw);
  } catch (error) { failure = error; }
  finally {
    for (const worker of workers) if (!worker.terminal) try { process.kill(-worker.pid, "SIGKILL"); } catch {}
    await Promise.all(workers.map(worker => worker.closed));
    await save(join(root, "workers.json"), workers.map(({ child, closed, watchdog, ...item }) => item));
    await save(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", result, error: failure?.stack });
    console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", workers: workers.length, result }));
  }
  if (failure) throw failure;
}

if (process.argv[2] === "--worker") await executor(...process.argv.slice(3));
else await main();
