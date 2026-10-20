import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentSessionWithStorage } from "../../../../src/agent/session/createAgentSession.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { JsonlTranscriptWriter } from "../../../../src/session/transcript/JsonlTranscriptWriter.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.ts";

const base = dirname(fileURLToPath(import.meta.url));
const repo = resolve(base, "../../../..");
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(resolve => setImmediate(resolve));
const status = () => execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" });
async function body(path) { try { return await readFile(path, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; } }
function childSidecars() {
  return execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).trim().split("\n")
    .map(line => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
    .filter(match => Number(match[2]) === process.pid && match[3].includes("pilotdeck-agent-loop-sidecar.ts"))
    .map(match => ({ pid: Number(match[1]), argv: match[3] }));
}
function check(report) {
  assert.equal(report.modelCalls, 1);
  assert.equal(report.sidecars.length, 1);
  assert.match(report.sidecars[0].argv, /pilotdeck-agent-loop-sidecar\.ts/);
  assert.equal(report.result, "success");
  assert.equal(report.resultsBefore, 1);
  assert.equal(report.beforeEntries.filter(entry => entry.type === "turn_result" && entry.result.type === "success").length, 1);
  assert.equal(report.beforeEntries.filter(entry => entry.type === "session_metadata" && entry.metadata.aiTitle).length, 0);
  assert.equal(report.titleCalls, 1);
  assert.equal(report.disposedHandle, report.kind !== "session-native");
  assert.equal(report.signalAborted, report.kind === "session-native");
  assert.equal(report.afterDelete, null);
  assert.equal(report.afterRelease !== null, report.kind === "handle-transcript");
  assert.equal(report.lateMetadata.length, report.kind === "session-native" ? 0 : 1);
  assert.equal(report.finalDiagnostics.length, 0);
  assert.equal(report.finalDiskEntries, report.kind === "handle-transcript" ? 1 : 0);
  if (report.kind === "handle-transcript") assert.equal(report.lateMetadata[0].metadata.aiTitle, "obsolete generated title");
  if (report.kind !== "session-native") {
    assert.equal(report.saveFinished, true);
    assert.equal(report.lateMetadata[0].sequence, report.beforeEntries.at(-1).sequence + 1);
    assert.equal(report.lateMetadata[0].parentEntryId, report.beforeEntries.at(-1).entryId);
  }
  if (report.kind === "handle-native-inflight") assert.equal(report.saveEnteredBeforeDispose, true);
  assert.equal(report.finalModelCalls, 1);
  assert.equal(report.sidecarsGone, true);
}
async function runCase(root, kind) {
  await mkdir(root, { recursive: true });
  const sessionId = `web:title-${kind}`, title = deferred(), saveEntered = deferred(), releaseSave = deferred();
  const storage = kind === "handle-transcript" ? undefined : createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const path = storage?.transcriptPath ?? join(root, "transcript.jsonl");
  const transcript = storage?.transcript ?? new JsonlTranscriptWriter({ path });
  const originalRecord = transcript.recordSessionMetadata.bind(transcript);
  let titleCalls = 0, modelCalls = 0, titleSignal, saveFinished;
  const finished = deferred(), sidecars = [];
  transcript.recordSessionMetadata = async (...args) => {
    if (args[2].aiTitle === "obsolete generated title") {
      saveEntered.resolve();
      if (kind === "handle-native-inflight") await releaseSave.promise;
      try { return await originalRecord(...args); } finally { saveFinished = true; finished.resolve(); }
    }
    return originalRecord(...args);
  };
  const created = createAgentSessionWithStorage({ sessionId, ...(storage ? { storage } : { transcript }), collectFileArtifacts: false,
    config: { agentLoop: { preset: "legacy" }, cwd: root, provider: "test", model: "test",
      permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: root,
        additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } },
    sessionTitleProvider: { providerId: "audit-gated-title", async generate(input) { titleCalls++; titleSignal = input.signal; return await title.promise; } },
    dependencies: { router: {}, tools: { registry: new ToolRegistry() }, ports: { model: {
      async prepare({ request }) { return { request, provider: "test", model: "test" }; },
      async *stream() {
        modelCalls++; sidecars.push(...childSidecars());
        yield { type: "text_delta", text: "completed before title" };
        yield { type: "message_end", finishReason: "stop" };
      },
    } } },
  });
  try {
    const events = [];
    for await (const event of created.handle.submit({ type: "text", text: "task with delayed title" }, { turnId: "original" })) events.push(event);
    const before = await readTranscript(path);
    assert.equal(titleCalls, 1);
    if (kind === "handle-native-inflight") { title.resolve("obsolete generated title"); await saveEntered.promise; }
    if (kind === "session-native") await created.session.dispose();
    else await created.handle.dispose();
    const signalAborted = titleSignal.aborted;
    await unlink(path);
    const afterDelete = await body(path);
    title.resolve("obsolete generated title"); releaseSave.resolve();
    if (kind !== "session-native") await finished.promise;
    for (let i = 0; i < 3; i++) await tick();
    const afterRelease = await body(path);
    const inMemory = storage ? await storage.events.read() : await readTranscript(path);
    const finalDisk = afterRelease === null ? { entries: [], diagnostics: [] } : await readTranscript(path);
    const report = { kind, path, modelCalls, titleCalls, sidecars,
      result: events.find(event => event.type === "turn_completed")?.result.type,
      resultsBefore: before.entries.filter(entry => entry.type === "turn_result").length,
      disposedHandle: created.handle.state === "disposed",
      signalAborted, saveEnteredBeforeDispose: kind === "handle-native-inflight", saveFinished: saveFinished ?? false,
      afterDelete, afterRelease,
      lateMetadata: inMemory.entries.filter(entry => entry.type === "session_metadata" && entry.metadata.aiTitle === "obsolete generated title"),
      finalDiagnostics: finalDisk.diagnostics, finalDiskEntries: finalDisk.entries.length,
      finalModelCalls: modelCalls, sidecarsGone: sidecars.every(row => { try { process.kill(row.pid, 0); return false; } catch (error) { if (error.code === "ESRCH") return true; throw error; } }),
      beforeEntries: before.entries, inMemoryEntries: inMemory.entries,
    };
    await save(join(root, "report.json"), report);
    check(report);
    return { kind, signalAborted, recreated: afterRelease !== null, lateMetadata: report.lateMetadata.length };
  } finally {
    title.resolve(null); releaseSave.resolve();
    await created.session.dispose(); await created.handle.dispose(); await storage?.dispose();
  }
}
async function verify(root) {
  const provenance = await load(join(root, "provenance.json"));
  assert.equal(status(), provenance.sourceStatus);
  const cases = ["session-native", "handle-native", "handle-transcript", "handle-native-inflight"];
  for (const kind of cases) {
    const report = await load(join(root, kind, "report.json")); check(report);
    assert.equal(await body(report.path), report.afterRelease);
  }
  const issues = await readFile(join(base, "issues.md"), "utf8");
  const rows = issues.split("\n").filter(line => /^\| A-[A-Z0-9-]+ \|/.test(line));
  assert.equal(rows.length, 26);
  assert.equal(rows.filter(line => line.includes("reproduced-open")).length, 17);
  assert.equal(rows.filter(line => line.includes("conditional-contract-gap")).length, 9);
  return { pass: true, cases: 4, sourceStatusUnchanged: true, issueRows: 26, reproducedOpen: 17, conditionalContractGap: 9 };
}
if (process.argv[2] === "--verify") {
  console.log(JSON.stringify(await verify(resolve(process.argv[3]))));
} else {
  const artifacts = join(base, "artifacts", "title-factory-disposal"); await mkdir(artifacts, { recursive: true });
  const root = await mkdtemp(join(artifacts, "run-"));
  await save(join(root, "provenance.json"), { node: process.version, sourceStatus: status(), head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim() });
  const timer = setTimeout(() => { console.error("audit watchdog"); process.exit(2); }, 30000); timer.unref();
  try {
    const summary = [];
    for (const kind of ["session-native", "handle-native", "handle-transcript", "handle-native-inflight"]) {
      const caseRoot = join(root, kind);
      summary.push(await runCase(caseRoot, kind));
    }
    await save(join(root, "verification.json"), await verify(root));
    console.log(JSON.stringify({ root, summary, pass: true }));
  } catch (error) { await save(join(root, "failure.json"), { message: error.message, stack: error.stack }); throw error; }
  finally { clearTimeout(timer); }
}
