import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createGatewayAsyncTranscriptStorageAdapter } from "../../../../src/gateway/storage/AsyncTranscriptStorageAdapter.ts";
import { ToolResultBudget } from "../../../../src/context/budget/ToolResultBudget.ts";
import { FileHistoryStore } from "../../../../src/session/filesystem/FileHistoryStore.ts";
import { restoreBackup } from "../../../../src/session/filesystem/restoreBackup.ts";
import { forkWebSession } from "../../../../src/web/server/forkSession.ts";
import { readSubagentWebMessages } from "../../../../src/web/server/readSessionMessages.ts";

const script = fileURLToPath(import.meta.url);
const base = dirname(script), repo = resolve(base, "../../../..");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const sourceId = "web:nested-aux-source", childId = "child-agent";
const payload = label => `${label} durable payload\n${"payload ".repeat(80)}`;
const text = value => ({ role: "user", content: [{ type: "text", text: value }] });
const exists = async path => readFile(path).then(() => true).catch(error => {
  if (error.code === "ENOENT") return false;
  throw error;
});

async function makeAdapter(root, phase) {
  const statePath = join(root, "host-store.json");
  const trace = async (op, key, name) => appendFile(join(root, `${phase}.store-calls.jsonl`),
    JSON.stringify({ op, path: key.transcriptPath, ...(name ? { name } : {}) }) + "\n");
  const change = async fn => {
    const state = await load(statePath);
    fn(state);
    await save(statePath, state);
  };
  const blobs = table => ({
    async write(key, name, bytes) {
      await trace(`${table}.write`, key, name);
      await change(state => { (state[table][key.transcriptPath] ??= {})[name] = Buffer.from(bytes).toString("base64"); });
    },
    async read(key, name) {
      await trace(`${table}.read`, key, name);
      const encoded = (await load(statePath))[table][key.transcriptPath]?.[name];
      return encoded === undefined ? undefined : Buffer.from(encoded, "base64");
    },
    async delete(key, name) {
      await change(state => { delete state[table][key.transcriptPath]?.[name]; });
    },
    async deleteAll(key) {
      await change(state => { delete state[table][key.transcriptPath]; });
    },
  });
  const adapter = createGatewayAsyncTranscriptStorageAdapter({ store: {
    async append(key, entry) {
      await trace("append", key);
      await change(state => { (state.transcripts[key.transcriptPath] ??= []).push(entry); });
    },
    async read(key) {
      await trace("read", key);
      return { entries: (await load(statePath)).transcripts[key.transcriptPath] ?? [], diagnostics: [] };
    },
    async replace(key, entries) {
      await trace("replace", key);
      await change(state => { state.transcripts[key.transcriptPath] = entries; });
    },
    toolResultArtifacts: blobs("artifacts"),
    fileHistoryBackups: blobs("backups"),
  } });
  const storages = [];
  return {
    storage(sessionId) {
      const storage = adapter.createSessionStorage({ projectRoot: join(root, "project"), pilotHome: join(root, "home"), sessionId });
      storages.push(storage);
      return storage;
    },
    close: () => Promise.all(storages.map(storage => storage.dispose())),
  };
}

async function seed(root) {
  const adapter = await makeAdapter(root, "seed"), source = adapter.storage(sourceId);
  const child = source.createSidechainStorage({ sessionId: "child-session", subagentId: childId });
  try {
    await source.transcript.recordAcceptedInput(sourceId, "parent-turn", [text("Keep child payloads through the fork")]);
    await source.transcript.recordSubagentStarted(sourceId, "parent-turn", {
      subagentId: childId, subagentType: "general-purpose", prompt: "child auxiliary payloads",
      transcriptRelativePath: source.transcript.relativeSubagentPath(childId), subagentSessionId: "child-session",
    });
    const reports = [];
    for (const [label, storage, sessionId, turnId] of [
      ["primary", source, sourceId, "parent-turn"], ["child", child, "child-session", "child-turn"],
    ]) {
      if (label === "child") await storage.transcript.recordAcceptedInput(sessionId, turnId, [text("Child input")]);
      const callId = `${label}-call`;
      await storage.transcript.recordDurableMessage(sessionId, turnId, {
        role: "assistant", content: [{ type: "tool_call", id: callId, name: "audit_payload", arguments: {} }],
      });
      const budget = new ToolResultBudget({ toolResultsDir: storage.toolResultsDir,
        artifactStorage: storage.toolResultArtifactStorage, maxResultSizeChars: 64, maxResultSizeTokens: 20, previewBytes: 32 });
      const message = await budget.applyToMessage({ role: "user", content: [{
        type: "tool_result", toolCallId: callId, content: [{ type: "text", text: payload(label) }],
      }] }, { turnId });
      await storage.transcript.recordDurableMessage(sessionId, turnId, message);
      const reference = message.content.find(block => block.type === "tool_result_reference");
      assert.ok(reference);
      assert.equal(await readFile(reference.path, "utf8"), payload(label));
      const filePath = join(root, "project", `${label}.txt`);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, `${label} before edit\n`);
      const history = new FileHistoryStore({ backupDir: storage.fileHistoryDir,
        backupStorage: storage.fileHistoryBackupStorage,
        onSnapshotRecorded: snapshot => storage.transcript.recordFileSnapshot(sessionId, turnId, snapshot) });
      await history.trackEdit(filePath, turnId);
      await storage.transcript.recordDurableMessage(sessionId, turnId, {
        role: "assistant", content: [{ type: "text", text: `${label} answer` }],
      });
      const backup = history.getState().snapshots[0].trackedFileBackups[filePath];
      const backupBytes = storage.fileHistoryBackupStorage
        ? await storage.fileHistoryBackupStorage.read(backup.backupFileName)
        : await readFile(join(storage.fileHistoryDir, backup.backupFileName));
      assert.equal(Buffer.from(backupBytes).toString(), `${label} before edit\n`);
      reports.push({ label, transcriptPath: storage.transcriptPath, toolResultsDir: storage.toolResultsDir,
        fileHistoryDir: storage.fileHistoryDir, reference, backup, filePath,
        artifactPort: Boolean(storage.toolResultArtifactStorage), backupPort: Boolean(storage.fileHistoryBackupStorage),
        generatedArtifact: await readFile(reference.path, "utf8"), generatedBackup: Buffer.from(backupBytes).toString() });
    }
    await save(join(root, "seed.json"), reports);
  } finally { await child.dispose(); await adapter.close(); }
}

async function fork(root) {
  const adapter = await makeAdapter(root, "fork");
  try {
    const source = adapter.storage(sourceId), read = await source.readTranscript();
    const point = read.entries.findLast(entry => entry.type === "assistant_message");
    const result = await forkWebSession({ sessionKey: sourceId, fromEntryId: point.entryId, resumeAt: true }, {
      projectRoot: join(root, "project"), pilotHome: join(root, "home"), storageForSession: id => adapter.storage(id),
    });
    const target = adapter.storage(result.newSessionKey);
    const history = await readSubagentWebMessages({ sessionKey: result.newSessionKey, subagentId: childId }, {
      projectRoot: join(root, "project"), pilotHome: join(root, "home"), storage: target,
    });
    assert.ok(history.messages.some(message => message.text === "child answer"));
    const seeds = await load(join(root, "seed.json"));
    const sourceLocalPayloads = await Promise.all(seeds.map(async seed => ({ label: seed.label,
      artifact: await readFile(seed.reference.path, "utf8"),
      backupLocal: await exists(join(seed.fileHistoryDir, seed.backup.backupFileName)) })));
    await save(join(root, "fork.json"), { ...result, transcriptPath: target.transcriptPath, history, sourceLocalPayloads });
  } finally { await adapter.close(); }
}

async function reopen(root) {
  const adapter = await makeAdapter(root, "reopen"), forked = await load(join(root, "fork.json"));
  const seeds = await load(join(root, "seed.json"));
  try {
    // Only disposable workspace cache is removed; the host store remains intact.
    await rm(join(root, "project", ".pilotdeck"), { recursive: true, force: true });
    const source = adapter.storage(sourceId), target = adapter.storage(forked.newSessionKey);
    await target.restore();
    const child = target.createSidechainStorage({ sessionId: "child-session", subagentId: childId });
    try {
      const targetRead = await target.readTranscript();
      const start = targetRead.entries.find(entry => entry.type === "subagent_started");
      const childPath = resolve(dirname(target.transcriptPath), start.transcriptRelativePath);
      assert.equal(childPath, child.transcriptPath);
      const childRead = await target.readTranscriptAtPath(childPath);
      const results = [];
      for (const [label, storage, entries] of [["primary", target, targetRead.entries], ["child", child, childRead.entries]]) {
        const seed = seeds.find(item => item.label === label);
        const messages = entries.flatMap(entry => entry.messages ?? (entry.message ? [entry.message] : []));
        const reference = messages.flatMap(message => message.content).find(block => block.type === "tool_result_reference");
        const snapshot = entries.find(entry => entry.type === "file_snapshot_recorded");
        assert.ok(reference && snapshot);
        assert.notEqual(reference.path, seed.reference.path);
        const budget = new ToolResultBudget({ toolResultsDir: storage.toolResultsDir, artifactStorage: storage.toolResultArtifactStorage });
        await budget.hydrateReferences(messages);
        const materialized = await exists(reference.path);
        if (materialized) assert.equal(await readFile(reference.path, "utf8"), payload(label));
        const backup = snapshot.trackedFileBackups[seed.filePath];
        const rewindPath = join(root, "project", `${label}-rewind.txt`);
        await writeFile(rewindPath, "after edit\n");
        const rewind = await restoreBackup({ filePath: rewindPath, backup,
          backupDir: storage.fileHistoryDir, backupStorage: storage.fileHistoryBackupStorage });
        results.push({ label, reference, artifactPort: Boolean(storage.toolResultArtifactStorage),
          backupPort: Boolean(storage.fileHistoryBackupStorage), materialized, rewind,
          rewindText: await readFile(rewindPath, "utf8"), transcriptEntries: entries.length });
      }
      const sourceBytes = (await source.readTranscript()).entries;
      const sourceChildBytes = (await source.readTranscriptAtPath(seeds[1].transcriptPath)).entries;
      const childSourceBackup = await readFile(join(seeds[1].fileHistoryDir, seeds[1].backup.backupFileName), "utf8");
      await save(join(root, "reopen.json"), { results, targetRead, childRead, sourceBytes, sourceChildBytes, childSourceBackup });
    } finally { await child.dispose(); }
  } finally { await adapter.close(); }
}

async function verify(root) {
  assert.ok(root.startsWith(join(base, "artifacts/nested-auxiliary-fork/")));
  const seed = await load(join(root, "seed.json")), forked = await load(join(root, "fork.json"));
  const reopened = await load(join(root, "reopen.json")), state = await load(join(root, "host-store.json"));
  const workers = await load(join(root, "workers.json"));
  const seededStore = await load(join(root, "seed.host-store.json"));
  const forkedStore = await load(join(root, "fork.host-store.json"));
  assert.deepEqual(workers.map(worker => worker.exit), Array.from({ length: 3 }, () => ({ code: 0, signal: null })));
  for (const worker of workers) {
    assert.equal(worker.timedOut, false);
    assert.throws(() => process.kill(worker.pid, 0), error => error.code === "ESRCH");
  }
  assert.equal(seed[0].artifactPort, true); assert.equal(seed[0].backupPort, true);
  assert.equal(seed[1].artifactPort, false); assert.equal(seed[1].backupPort, false);
  for (const item of seed) {
    assert.equal(item.generatedArtifact, payload(item.label));
    assert.equal(item.generatedBackup, `${item.label} before edit\n`);
    for (const table of ["transcripts", "artifacts", "backups"]) {
      assert.deepEqual(state[table][item.transcriptPath], seededStore[table][item.transcriptPath]);
    }
  }
  assert.deepEqual(state, forkedStore);
  assert.equal(reopened.childSourceBackup, "child before edit\n");
  assert.deepEqual(forked.sourceLocalPayloads, [
    { label: "primary", artifact: payload("primary"), backupLocal: false },
    { label: "child", artifact: payload("child"), backupLocal: true },
  ]);
  assert.deepEqual(reopened.results.map(item => [item.label, item.materialized, item.rewind.outcome, item.rewindText]), [
    ["primary", true, "restored", "primary before edit\n"], ["child", false, "missing", "after edit\n"],
  ]);
  assert.deepEqual(reopened.targetRead.diagnostics, []); assert.deepEqual(reopened.childRead.diagnostics, []);
  assert.deepEqual(reopened.sourceBytes, state.transcripts[seed[0].transcriptPath]);
  assert.deepEqual(reopened.sourceChildBytes, state.transcripts[seed[1].transcriptPath]);
  assert.ok(forked.history.messages.some(message => message.text === "child answer"));
  assert.deepEqual(Object.keys(state.artifacts[seed[1].transcriptPath] ?? {}), []);
  assert.deepEqual(Object.keys(state.backups[seed[1].transcriptPath] ?? {}), []);
  const targetChildPath = resolve(dirname(forked.transcriptPath),
    reopened.targetRead.entries.find(entry => entry.type === "subagent_started").transcriptRelativePath);
  for (const table of ["artifacts", "backups"]) {
    assert.deepEqual(Object.keys(state[table][targetChildPath] ?? {}), []);
    assert.equal(Object.keys(state[table][forked.transcriptPath]).length, 1);
  }
  for (const phase of ["seed", "fork", "reopen"]) {
    const calls = (await readFile(join(root, `${phase}.store-calls.jsonl`), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(calls.some(call => call.path === seed[1].transcriptPath && /^(artifacts|backups)\./.test(call.op)), false);
  }
  const provenance = await load(join(root, "provenance.json"));
  assert.equal(execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }), provenance.sourceStatus);
  const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => line.startsWith("| A-"));
  assert.deepEqual([rows.length, rows.filter(line => line.includes("reproduced-open")).length,
    rows.filter(line => line.includes("conditional-contract-gap")).length], [26, 17, 9]);
  for (const name of ["nested-auxiliary-fork.mjs", "README.md", "coverage.md", "behavior-review.md",
    "m04-review.md", "issues.md", "evidence.md"]) {
    assert.equal(/[^\S\r\n]+$/m.test(await readFile(join(base, name), "utf8")), false, name);
  }
  const result = { status: "PASS", workers: 3, forkSucceeded: true, childHistoryReadable: true,
    primaryColdArtifactAndRewind: "PASS", childColdArtifact: "missing", childColdRewind: "missing",
    productionPayloadGeneration: true, hostStorePreseed: false, sourceHostBytesUnchanged: true,
    reopenHostBytesUnchanged: true, sourceChildBackupUnchanged: true,
    sourceTestsUnchanged: true, scopedWhitespace: true, ledger: [26, 17, 9] };
  await save(join(root, "verification.json"), result);
  console.log(JSON.stringify({ root, ...result }));
}

async function runWorker(root, phase) {
  const child = spawn(process.execPath, ["--import", "tsx", script, "--worker", root, phase], { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "";
  child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
  const terminal = new Promise((resolveWorker, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => resolveWorker({ code, signal }));
  });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, 30000);
  let exit;
  try { exit = await terminal; } finally { clearTimeout(timer); }
  await writeFile(join(root, `${phase}.stdout.log`), stdout);
  await writeFile(join(root, `${phase}.stderr.log`), stderr);
  return { phase, pid: child.pid, exit, timedOut };
}

if (process.argv[2] === "--worker") {
  const [, , , root, phase] = process.argv;
  await ({ seed, fork, reopen })[phase](root);
} else if (process.argv[2] === "--verify") {
  await verify(resolve(process.argv[3]));
} else {
  const parent = join(base, "artifacts/nested-auxiliary-fork");
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, "run-"));
  await save(join(root, "host-store.json"), { transcripts: {}, artifacts: {}, backups: {} });
  await save(join(root, "provenance.json"), { node: process.version, cwd: repo,
    head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
    sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }) });
  const workers = [];
  for (const phase of ["seed", "fork", "reopen"]) {
    workers.push(await runWorker(root, phase));
    await save(join(root, "workers.json"), workers);
    assert.deepEqual(workers.at(-1).exit, { code: 0, signal: null }, `${phase}: see retained worker logs at ${root}`);
    await save(join(root, `${phase}.host-store.json`), await load(join(root, "host-store.json")));
  }
  await verify(root);
}
