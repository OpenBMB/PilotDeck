import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseModelConfig } from "../../../../src/model/config/parseModelConfig.ts";
import { createModelRuntime } from "../../../../src/model/ModelRuntime.ts";
import { parseRouterConfig } from "../../../../src/router/config/parseRouterConfig.ts";
import { createRouterRuntime } from "../../../../src/router/RouterRuntime.ts";
import { createRouterModelInvokerPort } from "../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts";
import { JsonlInvocationLogSink, invocationLogPath } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-router-role-"));
let ssh, sshExit;
const results = [];
const optionalRead = path => readFile(path, "utf8").catch(error => { if (error.code === "ENOENT") return ""; throw error; });
try {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  let sshError = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10",
    "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => { ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", (code, signal) => resolve({ code, signal })); });
  ssh.stderr.on("data", chunk => { sshError += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let index = 0; index < 60; index++) {
    try { const response = await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) { ready = true; break; } } catch {}
    if (ssh.exitCode !== null) throw new Error(`ssh exited: ${sshError}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, sshError);
  const modelConfig = parseModelConfig({ providers: { audit: {
    protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true, supportsToolUse: true } } },
  } } });
  const request = { provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 32,
    messages: [{ role: "user", content: [{ type: "text", text: "Do not call tools. Reply with exactly C_ROLE_ADMISSION_OK." }] }],
    tools: [{ name: "audit_tool", description: "Unused audit tool", inputSchema: { type: "object", properties: {} } }] };
  for (const explicit of [false, true]) {
    const name = explicit ? "explicit-control" : "heuristic-rejected";
    const caseRoot = join(root, name), statsPath = join(caseRoot, "stats.jsonl");
    const parsed = parseRouterConfig({ enabled: true, scenarios: { default: "audit/Qwen3.5-27B" },
      autoOrchestrate: { enabled: false, triggerTiers: [], slimSystemPrompt: false, subagentMaxTokens: 1 },
      tokenSaver: { enabled: false }, stats: { enabled: true },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 },
      transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    }, modelConfig);
    assert.deepEqual(parsed.diagnostics, []);
    let providerFetchCalls = 0;
    const wire = [], captures = [], appendWrites = [], nativeAttempts = [];
    const modelRuntime = createModelRuntime(modelConfig, { fetch: async (...args) => {
      providerFetchCalls++;
      const response = await fetch(...args);
      const observation = { requestBody: args[1].body, status: response.status };
      wire.push(observation);
      captures.push(response.clone().text().then(body => { observation.responseBody = body; }));
      return response;
    } });
    const router = createRouterRuntime({ ...parsed.config, stats: { ...parsed.config.stats,
      filePath: join(caseRoot, "stats.json") } }, { modelRuntime });
    const observedRouter = { ...router, execute(decision, input, context) {
      return router.execute(decision, input, { ...context, onAttemptAccounting(attempt) {
        nativeAttempts.push(structuredClone(attempt)); context.onAttemptAccounting?.(attempt);
      } });
    } };
    const adapter = createRouterModelInvokerPort(observedRouter, { isMainAgent: true, projectPath: caseRoot });
    const sink = new JsonlInvocationLogSink({ root: caseRoot }), counts = { stage: 0, append: 0 };
    const context = { sessionId: `c-role-${name}`, turnId: `c-role-${name}:turn`, runId: `c-role-${name}:run`,
      invocationId: `c-role-${name}:model:1`, workspaceId: "c-role-workspace",
      invocationLogSink: { stage(record) { counts.stage++; return sink.stage(record); },
        append(record) { counts.append++; const write = sink.append(record); appendWrites.push(write); return write; } },
      ...(explicit ? { metadata: { explicitProvider: "audit", explicitModel: "Qwen3.5-27B" } } : {}) };
    try {
      const prepared = await adapter.prepare({ request, context });
      const events = [];
      for await (const event of adapter.stream({ prepared, context })) events.push(event);
      const accounting = await adapter.settleInvocation({ prepared, context });
      assert.deepEqual(await adapter.settleInvocation({ prepared, context }), accounting);
      await Promise.all(appendWrites); await Promise.all(captures);
      const rawPath = invocationLogPath({ root: caseRoot }, context.workspaceId, context.sessionId);
      const raw = await optionalRead(rawPath), stats = await optionalRead(statsPath);
      const receipts = raw.trim() ? raw.trim().split("\n").map(JSON.parse) : [];
      const records = stats.trim() ? stats.trim().split("\n").map(JSON.parse) : [];
      const pending = await readdir(join(dirname(rawPath), ".pending")).catch(error => {
        if (error.code === "ENOENT") return []; throw error;
      });
      assert.equal(prepared.opaque.isSubagent, !explicit);
      assert.equal(prepared.opaque.orchestrating, false);
      assert.equal(providerFetchCalls, explicit ? 1 : 0);
      assert.deepEqual(counts, { stage: explicit ? 1 : 0, append: explicit ? 1 : 0 });
      assert.equal(pending.length, 0);
      assert.equal(nativeAttempts.length, explicit ? 1 : 0);
      assert.equal(receipts.length, explicit ? 1 : 0);
      assert.equal(records.length, explicit ? 1 : 0);
      if (!explicit) {
        assert.equal(events.length, 1);
        assert.equal(events[0].error.code, "subagent_budget_exceeded");
        assert.equal(accounting.coverage, "single_attempt_estimate");
        assert.equal(accounting.attempts[0].status, "failed");
        assert.equal(accounting.attempts[0].usageSource, "estimated");
        assert.ok(accounting.knownCostUsd > 0);
        assert.equal(router.stats.snapshot().totalRequests, 0);
      } else {
        assert.equal(events.some(event => event.type === "error"), false);
        const usage = events.find(event => event.type === "usage")?.usage;
        const frames = wire[0].responseBody.split(/\r?\n/).filter(line => line.startsWith("data:"))
          .map(line => line.slice(5).trim()).filter(data => data && data !== "[DONE]").map(JSON.parse);
        const reported = frames.find(frame => frame.usage)?.usage;
        assert.ok(reported?.total_tokens > 0);
        const normalizedUsage = JSON.parse(JSON.stringify(usage));
        assert.deepEqual(normalizedUsage, { inputTokens: reported.prompt_tokens, outputTokens: reported.completion_tokens,
          totalTokens: reported.total_tokens });
        assert.equal(wire[0].status, 200);
        assert.equal(receipts[0].requestBody, wire[0].requestBody);
        assert.equal(receipts[0].responseBody, wire[0].responseBody);
        assert.equal(receipts[0].responseComplete, true);
        assert.equal(receipts[0].outcome, "success");
        assert.equal(receipts[0].logicalCallId, context.invocationId);
        assert.deepEqual(accounting.attempts[0].usage, usage);
        assert.equal(accounting.coverage, "attempts");
        assert.equal(records[0].attemptId, accounting.attempts[0].attemptId);
        assert.equal(records[0].invocationId, context.invocationId);
        assert.equal(records[0].role, "main");
        assert.deepEqual(records[0].usage, normalizedUsage);
        assert.equal(records[0].cost.total, accounting.knownCostUsd);
        const source = `import {readFile} from "node:fs/promises";
          import {TokenStatsCollector} from "./src/router/stats/TokenStatsCollector.ts";
          const [statsPath,sessionId,rawPath]=process.argv.slice(1);
          const before=await readFile(statsPath,"utf8"),raw=await readFile(rawPath,"utf8");
          const collector=new TokenStatsCollector({enabled:true,filePath:statsPath});
          try{console.log(JSON.stringify({pid:process.pid,session:collector.sessionSnapshot(sessionId),
            models:collector.modelUsageSnapshot(sessionId),filesUnchanged:before===await readFile(statsPath,"utf8")&&raw===await readFile(rawPath,"utf8")}));}
          finally{collector.dispose();}`;
        const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
          statsPath, context.sessionId, rawPath], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
        let output = "", error = "";
        child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
        const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
        let code; try { code = await exit; } finally { clearTimeout(timer); }
        assert.equal(code, 0, error);
        const cold = JSON.parse(output);
        assert.equal(cold.filesUnchanged, true);
        assert.deepEqual(cold.session.requestLog, records);
        assert.deepEqual(cold.session, JSON.parse(JSON.stringify(router.stats.sessionSnapshot(context.sessionId))));
        assert.deepEqual(cold.models, router.stats.modelUsageSnapshot(context.sessionId));
        assert.equal(await readFile(rawPath, "utf8"), raw);
        results.push({ name, decision: prepared.opaque, providerFetchCalls, counts, nativeAttempts, accounting,
          receipt: { requestLogId: receipts[0].requestLogId, caller: receipts[0].caller, responseComplete: true,
            requestAndResponseMatchWire: true }, cold });
      }
      if (!explicit) results.push({ name, decision: prepared.opaque, providerFetchCalls, counts,
        nativeAttempts, accounting, error: events[0].error, receiptCount: receipts.length, statsCount: records.length });
    } finally { await router.shutdown(); }
  }
  console.log(JSON.stringify({ pid: process.pid, root, results,
    scope: "Real ModelRuntime and native token meter, production sink and stats; one rejected before send plus one real explicit-model control; collector cold read while original Router lives; no Loop/Gateway/ACP/crash/old settlement restore/billed cost" }, null, 2));
} finally {
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) ssh.kill("SIGTERM");
  if (sshExit) await sshExit;
  await rm(root, { recursive: true, force: true });
}
