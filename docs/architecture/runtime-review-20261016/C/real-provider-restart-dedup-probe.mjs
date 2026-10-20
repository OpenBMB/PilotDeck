import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const concurrent = process.argv.includes("--concurrent");
const distinctIds = process.argv.includes("--distinct-ids");
const killBeforeAppend = process.argv.includes("--kill-before-append");
const killAfterAppend = process.argv.includes("--kill-after-append");
const killAppend = killBeforeAppend || killAfterAppend;
assert.ok(!(killBeforeAppend && killAfterAppend), "Choose one append kill phase");
assert.ok(!killAppend || (!concurrent && !distinctIds), "Kill append is independent of dedup modes");
assert.equal(distinctIds && !concurrent, false, "--distinct-ids requires --concurrent");
const root = await mkdtemp(join(tmpdir(), "c-real-provider-restart-dedup-"));
const children = [];
let ssh;
let sshExit;
const fixedRequestLogId = "real-restart-dedup-request-log";
const childSource = `
import { readFile } from "node:fs/promises";
import { parseModelConfig } from ${JSON.stringify(new URL("../../../../src/model/config/parseModelConfig.ts", import.meta.url).href)};
import { createModelRuntime } from ${JSON.stringify(new URL("../../../../src/model/ModelRuntime.ts", import.meta.url).href)};
import { JsonlInvocationLogSink, invocationLogPath } from ${JSON.stringify(new URL("../../../../src/storage/invocationStorage.ts", import.meta.url).href)};
const base = process.env.C_DEDUP_BASE;
const storageRoot = process.env.C_DEDUP_ROOT;
const fixedRequestLogId = process.env.C_DEDUP_REQUEST_LOG_ID;
const concurrent = process.env.C_DEDUP_CONCURRENT === "1";
const killBeforeAppend = process.env.C_DEDUP_KILL_BEFORE_APPEND === "1";
const appendOperations = [];
const releaseAppend = concurrent || killBeforeAppend ? new Promise(resolve => {
  process.on("message", message => { if (message.type === "release-append") resolve(); });
}) : Promise.resolve();
const config = parseModelConfig({ providers: { audit: {
  protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
  retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  extraBody: { chat_template_kwargs: { enable_thinking: false } },
  models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
} } });
const rawSink = new JsonlInvocationLogSink({ root: storageRoot });
const sink = {
  stage(record) {
    rawSink.stage(killBeforeAppend ? record : { ...record, requestLogId: fixedRequestLogId });
    process.send?.({ type: "staged", requestId: record.requestId, requestLogId: killBeforeAppend ? record.requestLogId : fixedRequestLogId });
  },
  append(record) {
    const operation = (async () => {
      process.send?.({ type: "append-held", requestId: record.requestId,
        requestLogId: killBeforeAppend ? record.requestLogId : fixedRequestLogId,
        outcome: record.outcome, responseComplete: record.responseComplete, httpStatus: record.httpStatus,
        responseBytes: record.responseBytes, rawUsage: record.responseBody ? JSON.parse(record.responseBody).usage : null });
      await releaseAppend;
      await rawSink.append(killBeforeAppend ? record : { ...record, requestLogId: fixedRequestLogId });
      process.send?.({ type: "appended", requestId: record.requestId });
    })();
    appendOperations.push(operation);
    return operation;
  },
};
const runtime = createModelRuntime(config);
const result = await runtime.complete({
  provider: "audit", model: "Qwen3.5-27B",
  messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_REAL_RESTART_DEDUP_OK." }] }],
  maxOutputTokens: 32,
}, { invocation: { sink, context: {
  workspaceId: "c-dedup-workspace", sessionId: "c-dedup-session", turnId: "c-dedup-turn",
  runId: "c-dedup-run", logicalCallId: "c-dedup-run:model:1", caller: "agent",
} } });
process.send?.({ type: "model-completed", usage: result.usage ?? null });
await Promise.all(appendOperations);
if (killBeforeAppend) await new Promise(() => {});
const path = invocationLogPath({ root: storageRoot }, "c-dedup-workspace", "c-dedup-session");
const lines = (await readFile(path, "utf8")).trim().split("\\n").filter(Boolean).map(line => JSON.parse(line));
console.log(JSON.stringify({ resultUsage: result.usage ?? null, localReceiptCount: lines.length, requestLogIds: lines.map(line => line.requestLogId) }));
if (process.connected) process.disconnect();
`;

function runChild(base, requestLogId = fixedRequestLogId) {
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module"], {
    env: { ...process.env, C_DEDUP_BASE: base, C_DEDUP_ROOT: root, C_DEDUP_REQUEST_LOG_ID: requestLogId,
      C_DEDUP_CONCURRENT: concurrent ? "1" : "0", C_DEDUP_KILL_BEFORE_APPEND: killAppend ? "1" : "0" },
    stdio: ["pipe", "pipe", "pipe", "ipc"],
  });
  const events = [];
  child.on("message", message => { events.push(message); });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const exit = new Promise(resolve => {
    child.once("error", error => resolve({ error: error.message }));
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  child.stdin.end(childSource);
  const handle = { child, exit, events, get stdout() { return stdout; }, get stderr() { return stderr; } };
  children.push(handle);
  return handle;
}

async function waitForEvent(handle, type) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const event = handle.events.find(event => event.type === type);
    if (event) return event;
    assert.equal(handle.child.exitCode, null, `child exited before ${type}: ${handle.stderr}`);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${type}: ${handle.stderr}`);
}

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => {
    ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", resolve);
  });
  ssh.stderr.on("data", chunk => { sshStderr += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) { ready = true; break; }
    } catch {}
    if (ssh.exitCode !== null) throw new Error(`ssh exited: ${sshStderr}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `real provider unavailable: ${sshStderr}`);
  const first = runChild(base);
  if (killAppend) {
    const held = await waitForEvent(first, "append-held");
    const completed = await waitForEvent(first, "model-completed");
    const llm = join(root, "workspaces", "c-dedup-workspace", "sessions", "c-dedup-session", "llm");
    const pendingPath = join(llm, ".pending", `${held.requestLogId}.json`);
    const stagedText = await readFile(pendingPath, "utf8"), staged = JSON.parse(stagedText);
    assert.equal(staged.requestId, held.requestId);
    assert.equal(held.httpStatus, 200); assert.equal(held.responseComplete, true);
    assert.equal(held.outcome, "success"); assert.ok(held.rawUsage.total_tokens > 0);
    assert.equal(completed.usage.totalTokens, held.rawUsage.total_tokens);
    assert.equal(first.events.some(e => e.type === "appended"), false);
    if (killAfterAppend) {
      first.child.send({ type: "release-append" });
      await waitForEvent(first, "appended");
    }
    first.child.kill("SIGKILL");
    const status = await first.exit;
    assert.deepEqual(status, { code: null, signal: "SIGKILL" });
    const readerSource = `
      import { readFile, readdir } from "node:fs/promises";
      import { JsonlInvocationLogSink } from ${JSON.stringify(new URL("../../../../src/storage/invocationStorage.ts", import.meta.url).href)};
      const [root, pendingPath, llm] = process.argv.slice(1);
      let fetchCalls = 0; globalThis.fetch = async () => { fetchCalls++; throw Error("cold reader must not send"); };
      const readPending = () => readFile(pendingPath, "utf8").catch(e => { if (e.code === "ENOENT") return null; throw e; });
      const before = await readPending();
      const sink = new JsonlInvocationLogSink({ root });
      const after = await readPending();
      const receipts = await readFile(llm + "/invocations.jsonl", "utf8").catch(e => { if (e.code === "ENOENT") return ""; throw e; });
      const records = receipts.trim() ? receipts.trim().split("\\n").map(JSON.parse) : [];
      console.log(JSON.stringify({ unchanged: before === after, pending: JSON.parse(after),
        receiptCount: records.length, receipts: records.map(r => ({ requestLogId: r.requestLogId, requestId: r.requestId,
          outcome: r.outcome, responseComplete: r.responseComplete, httpStatus: r.httpStatus,
          responseBytes: r.responseBytes, rawUsage: JSON.parse(r.responseBody).usage })),
        pendingFiles: await readdir(llm + "/.pending"), fetchCalls, sinkMethods: Object.getOwnPropertyNames(Object.getPrototypeOf(sink)) }));
    `;
    const reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", readerSource,
      root, pendingPath, llm], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    const exit = new Promise(resolve => { reader.once("error", error => resolve({ error: error.message }));
      reader.once("close", (code, signal) => resolve({ code, signal })); });
    const readerHandle = { child: reader, exit }; children.push(readerHandle);
    reader.stdout.on("data", chunk => { stdout += String(chunk); }); reader.stderr.on("data", chunk => { stderr += String(chunk); });
    const timer = setTimeout(() => reader.kill("SIGKILL"), 60_000);
    let readerStatus; try { readerStatus = await exit; } finally { clearTimeout(timer); }
    assert.deepEqual(readerStatus, { code: 0, signal: null }, stderr);
    const cold = JSON.parse(stdout.trim());
    assert.equal(cold.unchanged, true); assert.equal(cold.receiptCount, killAfterAppend ? 1 : 0); assert.equal(cold.fetchCalls, 0);
    assert.deepEqual(cold.pending, killAfterAppend ? null : staged);
    assert.deepEqual(cold.pendingFiles, killAfterAppend ? [] : [`${held.requestLogId}.json`]);
    if (killAfterAppend) {
      const { type, ...expected } = held;
      assert.deepEqual(cold.receipts, [expected]);
    } else {
      assert.equal(await readFile(pendingPath, "utf8"), stagedText);
      assert.deepEqual(await readdir(llm), [".pending"]);
    }
    console.log(JSON.stringify({ mode: killAfterAppend ? "kill-model-process-after-append" : "kill-model-process-before-append",
      held, completed, status, readerStatus,
      cold: { ...cold, pending: cold.pending ? { requestLogId: staged.requestLogId, requestId: staged.requestId,
        outcome: staged.outcome, responseComplete: staged.responseComplete,
        startedAt: staged.startedAt, completedAt: staged.completedAt,
        hasResponseBody: staged.responseBody !== undefined, hasResponseBytes: staged.responseBytes !== undefined,
        hasHttpStatus: staged.httpStatus !== undefined, accountingKeys: Object.keys(staged).filter(k => /usage|cost|settle/i.test(k)) } : null },
      scope: "real ModelRuntime.complete child SIGKILL after result at controlled append boundary; no Gateway crash, settlement restore or recovery API invocation" }, null, 2));
  } else {
  let concurrentEvidence;
  let second;
  if (concurrent) {
    const firstHeld = await waitForEvent(first, "append-held");
    const pendingPath = join(root, "workspaces", "c-dedup-workspace", "sessions", "c-dedup-session", "llm", ".pending", `${fixedRequestLogId}.json`);
    const firstPending = JSON.parse(await readFile(pendingPath, "utf8"));
    assert.equal(firstPending.requestId, firstHeld.requestId);
    const secondRequestLogId = distinctIds ? `${fixedRequestLogId}-second` : fixedRequestLogId;
    second = runChild(base, secondRequestLogId);
    const secondHeld = await waitForEvent(second, "append-held");
    const secondPendingPath = join(root, "workspaces", "c-dedup-workspace", "sessions", "c-dedup-session", "llm", ".pending", `${secondRequestLogId}.json`);
    const secondPending = JSON.parse(await readFile(secondPendingPath, "utf8"));
    assert.notEqual(firstHeld.requestId, secondHeld.requestId);
    assert.equal(secondPending.requestId, secondHeld.requestId);
    const originalPendingAfterSecondStage = JSON.parse(await readFile(pendingPath, "utf8"));
    assert.equal(originalPendingAfterSecondStage.requestId, distinctIds ? firstHeld.requestId : secondHeld.requestId);
    first.child.send({ type: "release-append" });
    await waitForEvent(first, "appended");
    const pendingAfterFirstAppend = await readFile(secondPendingPath, "utf8").then(() => "present", error => {
      if (error.code === "ENOENT") return "missing";
      throw error;
    });
    assert.equal(second.events.some(event => event.type === "appended"), false);
    assert.equal(pendingAfterFirstAppend, distinctIds ? "present" : "missing");
    concurrentEvidence = {
      firstRequestId: firstHeld.requestId,
      secondRequestId: secondHeld.requestId,
      firstPendingRequestId: firstPending.requestId,
      secondPendingRequestId: secondPending.requestId,
      originalPendingAfterSecondStage: originalPendingAfterSecondStage.requestId,
      pendingAfterFirstAppend,
      secondAppendStillHeld: true,
    };
    second.child.send({ type: "release-append" });
  }
  const firstStatus = await first.exit;
  assert.deepEqual(firstStatus, { code: 0, signal: null }, first.stderr);
  second ??= runChild(base);
  const secondStatus = await second.exit;
  assert.deepEqual(secondStatus, { code: 0, signal: null }, second.stderr);
  const path = join(root, "workspaces", "c-dedup-workspace", "sessions", "c-dedup-session", "llm", "invocations.jsonl");
  const lines = (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  console.log(JSON.stringify({
    provider: "audit/Qwen3.5-27B",
    childProcesses: 2,
    mode: concurrent ? (distinctIds ? "concurrent-distinct-id-control" : "concurrent-pending-overwrite") : "sequential-restart-replay",
    concurrentEvidence,
    children: children.map(handle => JSON.parse(handle.stdout.trim())),
    receiptCount: lines.length,
    requestLogIds: lines.map(line => line.requestLogId),
    outcomes: lines.map(line => ({ outcome: line.outcome, responseComplete: line.responseComplete, hasUsage: line.usage !== undefined, hasCostUsd: line.costUsd !== undefined })),
    sameRequestLogId: lines.every(line => line.requestLogId === fixedRequestLogId),
  }, null, 2));
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map(line => line.requestLogId), [fixedRequestLogId, distinctIds ? `${fixedRequestLogId}-second` : fixedRequestLogId]);
  assert.equal(lines.every(line => line.outcome === "success" && line.responseComplete === true), true);
  }
} finally {
  for (const handle of children) {
    if (handle.child.exitCode === null && handle.child.signalCode === null) handle.child.kill("SIGKILL");
    await handle.exit;
  }
  if (ssh && ssh.exitCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2_000);
    await sshExit;
    clearTimeout(timer);
  }
  await rm(root, { recursive: true, force: true });
}
