import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-provider-crash-window-"));
const marker = join(root, "child-marker");
let ssh;

const invocationStorageUrl = new URL("../../../../src/storage/invocationStorage.ts", import.meta.url).href;
const modelConfigUrl = new URL("../../../../src/model/config/parseModelConfig.ts", import.meta.url).href;
const modelRuntimeUrl = new URL("../../../../src/model/ModelRuntime.ts", import.meta.url).href;
const childSource = `
import { writeFile } from "node:fs/promises";
import { parseModelConfig } from ${JSON.stringify(modelConfigUrl)};
import { createModelRuntime } from ${JSON.stringify(modelRuntimeUrl)};
import { JsonlInvocationLogSink } from ${JSON.stringify(invocationStorageUrl)};
const base = process.env.C_CRASH_BASE;
const storageRoot = process.env.C_CRASH_ROOT;
const marker = process.env.C_CRASH_MARKER;
const rawSink = new JsonlInvocationLogSink({ root: storageRoot });
const sink = {
  stage(record) {
    rawSink.stage(record);
    return writeFile(marker + ".staged", JSON.stringify(record));
  },
  append(record) {
    void writeFile(marker + ".append-started", JSON.stringify({ requestLogId: record.requestLogId }));
    return new Promise(() => {});
  },
};
const config = parseModelConfig({ providers: { audit: {
  protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
  retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  extraBody: { chat_template_kwargs: { enable_thinking: false } },
  models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
} } });
const runtime = createModelRuntime(config);
const result = await runtime.complete({
  provider: "audit", model: "Qwen3.5-27B",
  messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_CRASH_WINDOW_OK." }] }],
  maxOutputTokens: 32,
}, { invocation: { sink, context: {
  workspaceId: "c-crash-workspace", sessionId: "c-crash-session", turnId: "c-crash-turn",
  runId: "c-crash-run", logicalCallId: "c-crash-run:model:1", caller: "agent",
} } });
await writeFile(marker + ".provider-complete", JSON.stringify({
  finishReason: result.finishReason ?? null,
  usage: result.usage ?? null,
}));
setInterval(() => {}, 60_000);
`;

function runChild(base) {
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module"], {
    env: { ...process.env, C_CRASH_BASE: base, C_CRASH_ROOT: root, C_CRASH_MARKER: marker },
    stdio: ["pipe", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const exit = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  child.stdin.end(childSource);
  return { child, exit, get stderr() { return stderr; } };
}

async function waitFor(path) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      await access(path);
      return;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  throw new Error(`timed out waiting for ${path}`);
}

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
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

  const child = runChild(base);
  await waitFor(marker + ".provider-complete");
  await waitFor(marker + ".append-started");
  child.child.kill("SIGKILL");
  const status = await child.exit;
  assert.deepEqual(status, { code: null, signal: "SIGKILL" }, child.stderr);

  const workspaceRoot = join(root, "workspaces", "c-crash-workspace", "sessions", "c-crash-session", "llm");
  const invocationPath = join(workspaceRoot, "invocations.jsonl");
  const pendingPath = join(workspaceRoot, ".pending");
  const pendingFiles = await readdir(pendingPath);
  const jsonl = await readFile(invocationPath, "utf8").catch(() => "");
  const pendingRecord = JSON.parse(await readFile(join(pendingPath, pendingFiles[0]), "utf8"));
  const providerResult = JSON.parse(await readFile(marker + ".provider-complete", "utf8"));

  // A fresh sink instance is the post-restart reader. Construction itself does
  // not scan or reconcile the durable .pending record.
  const { JsonlInvocationLogSink } = await import(invocationStorageUrl);
  new JsonlInvocationLogSink({ root });
  const afterRestartJsonl = await readFile(invocationPath, "utf8").catch(() => "");
  const afterRestartPending = await readdir(pendingPath);
  const output = {
    provider: "audit/Qwen3.5-27B",
    childExit: status,
    providerCompleted: providerResult,
    staged: {
      requestLogId: pendingRecord.requestLogId,
      outcome: pendingRecord.outcome,
      responseComplete: pendingRecord.responseComplete,
    },
    beforeRestart: { jsonlLines: jsonl.split("\\n").filter(Boolean).length, pendingFiles },
    afterFreshSink: { jsonlLines: afterRestartJsonl.split("\\n").filter(Boolean).length, pendingFiles: afterRestartPending },
    recovery: "none-on-construction",
  };
  console.log(JSON.stringify(output, null, 2));
  assert.equal(providerResult.usage?.totalTokens > 0, true);
  assert.equal(output.beforeRestart.jsonlLines, 0);
  assert.equal(output.afterFreshSink.jsonlLines, 0);
  assert.equal(output.afterFreshSink.pendingFiles.length, 1);
  assert.equal(pendingRecord.responseComplete, false);
} finally {
  if (ssh && ssh.exitCode === null) {
    ssh.kill("SIGTERM");
    await Promise.race([
      new Promise(resolve => ssh.once("exit", resolve)),
      new Promise(resolve => setTimeout(() => { ssh.kill("SIGKILL"); resolve(); }, 2_000)),
    ]);
  }
  await rm(root, { recursive: true, force: true });
}
