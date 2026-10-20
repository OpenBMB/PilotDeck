import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { createGatewayAsyncTranscriptStorageAdapter } from "../../../../src/gateway/storage/AsyncTranscriptStorageAdapter.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { nodeProjectSessionReplacementPort } from "../../../../src/session/replacement/NodeProjectSessionReplacementPort.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const self = fileURLToPath(import.meta.url);
const sessionId = "web:replacement-process-recovery";
const prompt = "original completed prompt survives owner death";
const replacementPrompt = "replacement input durable before finalize acknowledgement";
const replacementRun = "unaccepted-replacement";
const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const saveJson = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) {
    if (error.code === "ESRCH") return false;
    if (error.code === "EPERM") return true;
    throw error;
  }
}

function hostStore(root, calls, beforeFinalize) {
  const path = join(root, "host-store.json");
  const load = () => readJson(path);
  // This fixture persists complete JSON states before markers, without fsync or concurrent writers.
  const save = async state => {
    const temporary = `${path}.${process.pid}.tmp`;
    await saveJson(temporary, state);
    await rename(temporary, path);
  };
  return {
    async append(key, entry) {
      calls.push("append");
      const state = await load();
      (state.records[key.transcriptPath] ??= []).push(structuredClone(entry));
      state.index[key.sessionId] = key.transcriptPath;
      await save(state);
    },
    async read(key) {
      calls.push("read");
      return { entries: (await load()).records[key.transcriptPath] ?? [], diagnostics: [] };
    },
    async list() {
      calls.push("list");
      return Object.keys((await load()).index).map(sessionId => ({ sessionId, lastModified: 1 }));
    },
    async prepareReplacement(key, input) {
      calls.push("prepare");
      assert.equal(input.owner.pid, process.pid);
      assert.ok(input.owner.instanceId);
      const state = await load();
      state.pending[input.transactionId] = { path: key.transcriptPath, owner: input.owner,
        replacementTurnId: input.replacementTurnId, entries: state.records[key.transcriptPath] ?? [] };
      state.records[key.transcriptPath] = structuredClone(input.entries);
      await save(state);
    },
    async finalizeReplacement(_key, input) {
      calls.push(`finalize:${input.action}`);
      await beforeFinalize?.(input);
      const state = await load(), pending = state.pending[input.transactionId];
      assert.ok(pending);
      if (input.action === "rollback") state.records[pending.path] = pending.entries;
      delete state.pending[input.transactionId];
      await save(state);
    },
    async recoverReplacements(key) {
      calls.push("recover");
      const state = await load();
      let changed = false;
      for (const [id, pending] of Object.entries(state.pending)) {
        if (pending.path !== key.transcriptPath || alive(pending.owner.pid)) continue;
        const accepted = state.records[pending.path].some(entry =>
          entry.type === "accepted_input" && entry.turnId === pending.replacementTurnId);
        if (!accepted) state.records[pending.path] = pending.entries;
        delete state.pending[id];
        changed = true;
      }
      if (changed) await save(state);
    },
  };
}

async function snapshot(kind, root) {
  if (kind === "async") return readJson(join(root, "host-store.json"));
  const projectRoot = join(root, "project");
  const chatDir = getPilotProjectChatDir(projectRoot, projectRoot);
  const files = {};
  for (const name of await readdir(chatDir)) {
    if (name.endsWith(".jsonl") || name.endsWith(".replace.json") || name.endsWith(".replace.bak")) {
      files[name] = await readFile(join(chatDir, name), "utf8");
    }
  }
  return { chatDir, files };
}

function pending(snapshot, kind) {
  return kind === "async" ? Object.values(snapshot.pending)
    : Object.entries(snapshot.files).filter(([name]) => name.endsWith(".replace.json"))
      .map(([, body]) => JSON.parse(body));
}

async function worker(kind, role, root, phase, scenario = "prepared") {
  const projectRoot = join(root, "project"), calls = [], storages = [];
  const accepted = scenario === "accepted";
  let executions = 0, preparedReport;
  let local, server, client;
  const beforeFinalize = async input => {
    if (!accepted || role !== "owner") return;
    assert.equal(input.action, "commit");
    assert.equal(executions, 0);
    const durable = await snapshot(kind, root);
    const entries = transcriptEntries(durable, kind);
    assert.equal(entries.filter(entry => entry.type === "accepted_input" && entry.turnId === replacementRun).length, 1);
    assert.equal(entries.some(entry => entry.type === "turn_result" && entry.turnId === replacementRun), false);
    await saveJson(join(root, "owner.ready.json"), { ...preparedReport, prepared: durable,
      phase: "accepted-before-finalize", finalizeInput: input, executions,
      registry: await readJson(join(projectRoot, "runs", "registry.json")) });
    await new Promise(() => {});
  };
  const base = kind === "async" ? createGatewayAsyncTranscriptStorageAdapter({ store: hostStore(root, calls, beforeFinalize) }) : undefined;
  const adapter = base ? { ...base, createSessionStorage(input) {
    const storage = base.createSessionStorage(input);
    storages.push(storage);
    return storage;
  } } : undefined;
  const ids = result => result.sessions.map(session => session.sessionKey ?? session.sessionId);
  try {
    if (role === "owner") {
      await mkdir(projectRoot, { recursive: true });
      await writeFile(join(projectRoot, "pilotdeck.yaml"), config);
      if (kind === "async") await saveJson(join(root, "host-store.json"), { records: {}, index: {}, pending: {} });
      const input = { projectRoot, pilotHome: projectRoot, sessionId };
      const seed = adapter ? adapter.createSessionStorage(input) : createAgentProjectSessionStorage(input);
      storages.push(seed);
      await seed.transcript.recordSessionEvent(sessionId, "original-turn", { type: "turn_started" });
      await seed.transcript.recordAcceptedInput(sessionId, "original-turn", [
        { role: "user", content: [{ type: "text", text: prompt }] },
      ]);
      await seed.transcript.recordDurableMessage(sessionId, "original-turn", {
        role: "assistant", content: [{ type: "text", text: "original completed reply" }],
      });
      await seed.transcript.recordTurnResult(sessionId, "original-turn", {
        type: "success", sessionId, turnId: "original-turn", stopReason: "completed", usage: {},
        permissionDenials: [], turns: 1, startedAt: "2026-10-18T00:00:00.000Z",
        completedAt: "2026-10-18T00:00:01.000Z",
      });
      await seed.dispose();
      await saveJson(join(root, "seed.json"), await snapshot(kind, root));
    }
    const beforeStartup = await snapshot(kind, root);
    const ownerPid = role === "owner" ? process.pid : (await readJson(join(root, "owner.ready.json"))).pid;
    const ownerAlive = alive(ownerPid);
    local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot,
      ...(accepted ? { agentLoopFactory: () => ({ snapshotFileState: () => ({}),
        async *run() { executions++; throw new Error("Accepted-boundary probe must not execute the loop"); } }),
        ...(kind === "native" ? { sessionReplacementPort: { ...nodeProjectSessionReplacementPort,
          async finalize(input) { await beforeFinalize(input); return nodeProjectSessionReplacementPort.finalize(input); },
        } } : {}) } : {}),
      ...(adapter ? { nativeSessionStorage: adapter } : {}) });
    server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0,
      token: "audit-replacement-process-token" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client), startupCalls = calls.splice(0);
    const afterStartup = await snapshot(kind, root);
    if (role === "owner") {
      const before = ids(await remote.listSessions({ projectKey: projectRoot }));
      assert.deepEqual(before, [sessionId]);
      const replacement = await remote.replaceLastTurn({ projectKey: projectRoot, sessionKey: sessionId,
        expectedTurnId: "original-turn", replacementTurnId: replacementRun });
      assert.ok(replacement.transactionId);
      const prepared = await snapshot(kind, root), transactions = pending(prepared, kind);
      assert.equal(transactions.length, 1);
      assert.equal(transactions[0].owner.pid, process.pid);
      preparedReport = { kind, pid: process.pid, before, replacement, prepared };
      if (accepted) {
        await saveJson(join(root, "owner.prepared.json"), preparedReport);
        const events = [];
        for await (const event of remote.submitTurn(submitInput(projectRoot))) events.push(event);
        throw new Error(`Submit unexpectedly ended before finalize gate: ${JSON.stringify(events)}`);
      } else {
        await saveJson(join(root, "owner.ready.json"), preparedReport);
        await new Promise(() => {});
      }
    } else {
      assert.equal(ownerAlive, phase === "live");
      const beforeRead = ids(await remote.listSessions({ projectKey: projectRoot }));
      const catalogCalls = calls.splice(0);
      const beforeHistory = await snapshot(kind, root);
      const history = await remote.readSessionMessages({ projectKey: projectRoot, sessionKey: sessionId });
      const historyCalls = calls.splice(0);
      const afterHistory = await snapshot(kind, root);
      const afterRead = ids(await remote.listSessions({ projectKey: projectRoot }));
      const historyHasOriginal = history.messages.some(message => message.text === prompt);
      const historyHasReplacement = history.messages.some(message => message.text === replacementPrompt);
      const recovered = phase === "dead";
      assert.deepEqual(beforeRead, accepted || (kind === "native" && recovered) ? [sessionId] : []);
      assert.equal(historyHasOriginal, accepted ? false : recovered);
      assert.equal(historyHasReplacement, accepted);
      assert.deepEqual(afterRead, accepted || recovered ? [sessionId] : []);
      assert.equal(pending(beforeStartup, kind).length, 1);
      assert.equal(pending(afterStartup, kind).length, kind === "native" && recovered ? 0 : 1);
      assert.equal(pending(afterHistory, kind).length, recovered ? 0 : 1);
      if (kind === "async") {
        assert.deepEqual(startupCalls, []);
        assert.deepEqual(catalogCalls, ["list", "read"]);
        assert.deepEqual(historyCalls, ["recover", "recover", "read", "list", "read"]);
        if (accepted) {
          assert.deepEqual(afterHistory.records, beforeStartup.records);
        } else if (recovered) {
          const seed = await readJson(join(root, "seed.json"));
          assert.deepEqual(afterHistory.records, seed.records);
        } else assert.deepEqual(afterHistory, beforeStartup);
      } else if (accepted) {
        assert.deepEqual(transcriptEntries(afterHistory, kind), transcriptEntries(beforeStartup, kind));
      } else if (recovered) {
        assert.deepEqual(afterHistory.files, (await readJson(join(root, "seed.json"))).files);
      } else assert.deepEqual(afterHistory.files, beforeStartup.files);
      let replay, registry;
      if (accepted) {
        const entries = transcriptEntries(afterHistory, kind);
        assert.equal(entries.filter(entry => entry.type === "accepted_input" && entry.turnId === replacementRun).length, 1);
        assert.equal(entries.some(entry => entry.type === "turn_result" && entry.turnId === replacementRun), false);
        const record = await remote.runGet(submitInput(projectRoot));
        assert.equal(record.state, recovered ? "interrupted" : "running");
        assert.equal(record.result, undefined);
        const savedEvents = await remote.runEvents(submitInput(projectRoot));
        assert.deepEqual(savedEvents.events.map(item => item.event.type), ["turn_started"]);
        if (recovered) {
          const events = [];
          for await (const event of remote.submitTurn(submitInput(projectRoot))) events.push(event);
          assert.deepEqual(events, savedEvents.events.map(item => item.event));
          assert.deepEqual(transcriptEntries(await snapshot(kind, root), kind), entries);
          replay = { state: record.state, events: events.length, executions,
            eventTypes: events.map(event => event.type),
            reattachState: (await remote.runReattach(submitInput(projectRoot))).state };
        } else replay = { state: record.state, executions };
        assert.equal(executions, 0);
        registry = await readJson(join(projectRoot, "runs", "registry.json"));
      }
      const result = { kind, phase, scenario, observerPid: process.pid, ownerPid, ownerAlive, beforeRead,
        historyHasOriginal, historyHasReplacement, replay, afterRead, startupCalls, catalogCalls, historyCalls,
        pendingBeforeStartup: pending(beforeStartup, kind).length,
        pendingAfterStartup: pending(afterStartup, kind).length,
        pendingBeforeHistory: pending(beforeHistory, kind).length,
        pendingAfterHistory: pending(afterHistory, kind).length };
      await saveJson(join(root, `${phase}.report.json`), { result, beforeStartup, afterStartup, beforeHistory, afterHistory, history, registry });
      console.log(JSON.stringify(result));
    }
  } finally {
    client?.close();
    await server?.close();
    await local?.dispose();
    for (const storage of new Set(storages)) await storage.dispose().catch(() => undefined);
  }
}

function submitInput(projectRoot) {
  return { sessionKey: sessionId, projectKey: projectRoot, channelKey: "test", runId: replacementRun,
    message: replacementPrompt, timeoutMs: 25000 };
}

function transcriptEntries(state, kind) {
  if (kind === "async") return Object.values(state.records).flat();
  return Object.entries(state.files).filter(([name]) => name.endsWith(".jsonl"))
    .flatMap(([, body]) => body.trim().split("\n").filter(Boolean).map(line => JSON.parse(line)));
}

async function main() {
  const artifacts = fileURLToPath(new URL("./artifacts/replacement-process-recovery/", import.meta.url));
  await mkdir(artifacts, { recursive: true });
  const root = await mkdtemp(join(artifacts, "run-")), workers = [], results = [];
  const scenario = process.argv.includes("--accepted-only") ? "accepted" : "prepared";
  const launch = (kind, role, caseRoot, phase = "") => {
    const argv = ["--import", "tsx", self, "--worker", kind, role, caseRoot, phase, scenario];
    const child = spawn(process.execPath, argv, { cwd: repo, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    const item = { kind, role, phase, pid: child.pid, argv, child, stdout: "", stderr: "", terminal: false };
    item.closed = new Promise(resolve => {
      child.once("error", error => { item.error = error.message; });
      child.once("close", (code, signal) => { item.terminal = true; item.exit = { code, signal }; resolve(item.exit); });
    });
    child.stdout.on("data", chunk => { item.stdout += String(chunk); });
    child.stderr.on("data", chunk => { item.stderr += String(chunk); });
    item.watchdog = setTimeout(() => { item.timedOut = true; child.kill("SIGKILL"); }, 35000);
    item.closed.then(() => clearTimeout(item.watchdog));
    workers.push(item);
    return item;
  };
  let failure;
  try {
    await saveJson(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      execPath: process.execPath, head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      scenario, limits: "Current source, local file-backed fixture and loopback WebSocket; no model, fsync, in-write kill or concurrent recovery claim." });
    for (const kind of ["async", "native"]) {
      const caseRoot = join(root, kind);
      await mkdir(caseRoot);
      const owner = launch(kind, "owner", caseRoot);
      let ready = false;
      for (let attempt = 0; attempt < 1800; attempt += 1) {
        try { await stat(join(caseRoot, "owner.ready.json")); ready = true; break; }
        catch (error) { if (error.code !== "ENOENT") throw error; }
        assert.equal(owner.terminal, false, `${kind} owner exited before marker: ${owner.stderr}`);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.equal(ready, true, `${kind} owner marker timeout`);
      const live = launch(kind, "observer", caseRoot, "live");
      assert.deepEqual(await live.closed, { code: 0, signal: null }, live.stderr);
      assert.equal(alive(owner.pid), true);
      assert.equal(owner.child.kill("SIGKILL"), true);
      assert.deepEqual(await owner.closed, { code: null, signal: "SIGKILL" });
      assert.equal(alive(owner.pid), false);
      const dead = launch(kind, "observer", caseRoot, "dead");
      assert.deepEqual(await dead.closed, { code: 0, signal: null }, dead.stderr);
      for (const phase of ["live", "dead"]) results.push((await readJson(join(caseRoot, `${phase}.report.json`))).result);
    }
    assert.equal(workers.length, 6);
    assert.equal(workers.every(item => item.terminal && !item.timedOut && !item.error), true);
    assert.equal(workers.every(item => !alive(item.pid)), true);
  } catch (error) { failure = error; }
  finally {
    for (const item of workers) if (!item.terminal) item.child.kill("SIGKILL");
    await Promise.all(workers.map(item => item.closed));
    await saveJson(join(root, "workers.json"), workers.map(({ child, closed, watchdog, ...item }) => item));
    await saveJson(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", results, error: failure?.stack });
    console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", cases: results.length,
      workers: workers.length, allTerminal: workers.every(item => item.terminal) }));
  }
  if (failure) throw failure;
}

if (process.argv[2] === "--worker") await worker(...process.argv.slice(3));
else await main();
