import assert from "node:assert/strict";
import { createServer } from "node:net";
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-real-router-settlement-"));
let ssh;
let sshExit;
let statsRouter;
const retentionChildren = [];
const includeUsage = process.argv.includes("--include-usage");
const checkConcurrency = process.argv.includes("--settlement-concurrency");
const repeatInvocation = process.argv.includes("--repeat-invocation");
const repeatStatsCold = process.argv.includes("--repeat-stats-cold");
const dispatcherReentry = process.argv.includes("--dispatcher-reentry");
const delayedClose = process.argv.includes("--delayed-close");
const settlementIdentity = process.argv.includes("--settlement-identity");
const settlementRestart = process.argv.includes("--settlement-restart");
const statsWriteError = process.argv.includes("--stats-write-error");
const statsWriteControl = process.argv.includes("--stats-write-control");
const statsWriteMode = statsWriteError || statsWriteControl;
const configuredCostCold = process.argv.includes("--configured-cost-cold");
assert.ok(!configuredCostCold || (includeUsage && statsWriteControl && !settlementRestart),
  "Configured cost cold requires independent --include-usage --stats-write-control");
const auditModelPricing = configuredCostCold ? { "audit/Qwen3.5-27B": { input: 2, output: 7, unit: "$/百万 Token" } } : undefined;
const responsesProtocol = process.argv.includes("--responses-protocol");
const incompleteControl = process.argv.includes("--responses-incomplete-control");
const cancelAfterUsage = process.argv.includes("--cancel-after-usage");
const statsTail = process.argv.find(arg => arg.startsWith("--stats-tail="))?.slice("--stats-tail=".length);
const statsTailHistory = process.argv.includes("--stats-tail-history");
const statsTailRetention = process.argv.includes("--stats-tail-retention");
const statsRetentionLock = process.argv.find(arg => arg.startsWith("--stats-retention-lock="))?.split("=")[1];
const statsRetentionGateway = process.argv.includes("--stats-retention-gateway");
assert.ok(!statsRetentionGateway || statsRetentionLock, "Retention Gateway requires --stats-retention-lock=control|overlap");
assert.ok(!statsRetentionLock || (["control", "overlap"].includes(statsRetentionLock)
  && includeUsage && statsWriteControl && ![statsTail, statsTailHistory, statsTailRetention,
    configuredCostCold, responsesProtocol, settlementRestart, repeatInvocation, checkConcurrency,
    dispatcherReentry, delayedClose, settlementIdentity, cancelAfterUsage].some(Boolean)),
  "Retention lock requires independent --include-usage --stats-write-control and control|overlap");
assert.ok(!statsTailRetention || statsTailHistory, "Stats tail retention requires --stats-tail-history");
const tailRetentionMs = statsTailRetention || statsRetentionLock ? 24 * 60 * 60 * 1000 : undefined;
assert.ok(!statsTailHistory || (includeUsage && statsWriteControl && !statsTail
  && ![configuredCostCold, responsesProtocol, settlementRestart, repeatInvocation, checkConcurrency,
    dispatcherReentry, delayedClose, settlementIdentity, cancelAfterUsage].some(Boolean)),
  "Stats tail history requires independent --include-usage --stats-write-control");
assert.ok(!statsTail || (["unterminated", "newline"].includes(statsTail) && includeUsage && statsWriteControl
  && ![configuredCostCold, responsesProtocol, settlementRestart, repeatInvocation, checkConcurrency,
    dispatcherReentry, delayedClose, settlementIdentity, cancelAfterUsage].some(Boolean)),
  "Stats tail requires independent --include-usage --stats-write-control and unterminated|newline");
assert.ok(!configuredCostCold || ![repeatInvocation, repeatStatsCold, dispatcherReentry, delayedClose,
  settlementIdentity, responsesProtocol, incompleteControl, cancelAfterUsage].some(Boolean),
  "Configured cost cold uses the single OpenAI-compatible call control");
assert.ok(!cancelAfterUsage || (responsesProtocol && includeUsage && statsWriteControl && !settlementRestart && !incompleteControl),
  "Cancel after usage requires independent Responses stats control without restart/incomplete mode");
assert.ok(!incompleteControl || responsesProtocol, "Incomplete control requires --responses-protocol");
assert.ok(!responsesProtocol || (includeUsage && statsWriteControl && (settlementRestart || cancelAfterUsage)),
  "Responses protocol requires --include-usage --stats-write-control --settlement-restart");
assert.ok(!(statsWriteError && statsWriteControl), "Choose one stats write mode");
assert.ok(!statsWriteMode || includeUsage, "Stats write mode requires --include-usage");
assert.ok([checkConcurrency, repeatInvocation, dispatcherReentry, delayedClose, settlementIdentity,
  settlementRestart && !responsesProtocol, statsWriteMode].filter(Boolean).length <= 1, "Choose one settlement mode");
assert.ok(!settlementRestart || includeUsage, "Settlement restart requires --include-usage");
assert.ok(!repeatStatsCold || (repeatInvocation && includeUsage && !statsWriteMode && !settlementRestart),
  "Repeat stats cold requires --repeat-invocation --include-usage without other stats modes");
assert.ok(!includeUsage || ![checkConcurrency, repeatInvocation && !repeatStatsCold, dispatcherReentry, delayedClose, settlementIdentity].some(Boolean),
  "Include usage uses the single-call settlement mode");

try {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));

  let sshStderr = "";
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  sshExit = new Promise(resolve => {
    ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", (code, signal) => resolve({ code, signal }));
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

  const { parseModelConfig } = await import("../../../../src/model/config/parseModelConfig.ts");
  const { createModelRuntime } = await import("../../../../src/model/ModelRuntime.ts");
  const { createRouterRuntime } = await import("../../../../src/router/index.ts");
  const { createRouterModelInvokerPort } = await import("../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts");
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");

  const modelConfig = parseModelConfig({ providers: { audit: {
    protocol: responsesProtocol ? "openai-responses" : "openai", url: base, apiKey: "not-used", timeoutMs: 45_000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false },
      ...(includeUsage && !responsesProtocol ? { stream_options: { include_usage: true } } : {}) },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } },
  } } });
  let providerFetchCalls = 0;
  const wire = [], captures = [];
  const modelRuntime = createModelRuntime(modelConfig, { fetch: async (...args) => {
    providerFetchCalls += 1;
    const response = await fetch(...args);
    if (responsesProtocol || repeatStatsCold || statsTailHistory || statsRetentionLock) {
      const observation = { url: String(args[0]), requestBody: args[1].body, status: response.status };
      wire.push(observation);
      if (incompleteControl) {
        observation.responseBody = await response.text();
        const originalFrames = [];
        let terminalChanges = 0;
        observation.deliveredBody = observation.responseBody.split(/\r?\n/).map(line => {
          if (line === "event: response.completed") return "event: response.incomplete";
          if (!line.startsWith("data:")) return line;
          const data = line.slice(5).trimStart();
          if (!data || data === "[DONE]") return line;
          const frame = JSON.parse(data);
          originalFrames.push(frame);
          if (frame.type !== "response.completed") return line;
          assert.equal(frame.response.status, "incomplete");
          assert.ok(frame.response.usage.total_tokens > 0);
          terminalChanges++;
          return "data: " + JSON.stringify({ ...frame, type: "response.incomplete" });
        }).join("\n");
        assert.equal(terminalChanges, 1);
        const deliveredFrames = observation.deliveredBody.split(/\r?\n/).filter(line => line.startsWith("data:"))
          .map(line => line.slice(5).trimStart()).filter(data => data && data !== "[DONE]").map(JSON.parse);
        assert.deepEqual(deliveredFrames.map(frame => frame.type === "response.incomplete"
          ? { ...frame, type: "response.completed" } : frame), originalFrames);
        observation.control = { terminalChanges, onlyTerminalTypeChanged: true, frameCount: originalFrames.length,
          terminal: originalFrames.find(frame => frame.type === "response.completed"),
          upstreamBytes: Buffer.byteLength(observation.responseBody), deliveredBytes: Buffer.byteLength(observation.deliveredBody) };
        return new Response(observation.deliveredBody, { status: response.status, headers: response.headers });
      }
      captures.push(response.clone().text().then(body => { observation.responseBody = body; }));
    }
    return response;
  } });
  const statsDir = join(root, statsRetentionGateway ? "router" : "router-stats"), statsPath = join(statsDir, "stats.jsonl");
  if (statsWriteError) await mkdir(statsPath, { recursive: true });
  const tailPrefix = statsTail ? '{"sessionId":"c-audit-incomplete-tail",' + (statsTail === "newline" ? "\n" : "") : undefined;
  if (statsTail) { await mkdir(statsDir, { recursive: true }); await writeFile(statsPath, tailPrefix); }
  const router = createRouterRuntime({
    enabled: true,
    scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 },
    stats: { enabled: statsWriteMode || repeatStatsCold, filePath: join(statsDir, "stats.json"),
      ...(statsTailRetention || statsRetentionLock ? { retentionMs: tailRetentionMs } : {}),
      ...(configuredCostCold ? { modelPricing: auditModelPricing } : {}) },
  }, { modelRuntime });
  if (statsWriteMode || repeatStatsCold) statsRouter = router;
  const portAdapter = createRouterModelInvokerPort(router);
  const workspaceId = "c-router-settlement-workspace";
  const sessionId = "c-router-settlement-session";
  const invocationId = "c-router-settlement:model:1";
  const sink = new JsonlInvocationLogSink({ root });
  const sinkCounts = { stage: 0, append: 0 };
  const appendWrites = [];
  const countedSink = {
    stage(input) { sinkCounts.stage += 1; return sink.stage(input); },
    append(input) { sinkCounts.append += 1; const write = sink.append(input); appendWrites.push(write); return write; },
  };
  const context = {
    sessionId, turnId: "turn", runId: "run", invocationId,
    workspaceId, invocationLogSink: countedSink,
    modelOverride: { provider: "audit", model: "Qwen3.5-27B" },
  };
  const request = {
    provider: "audit", model: "Qwen3.5-27B", stream: true, maxOutputTokens: 32,
    messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_ROUTER_SETTLEMENT_OK." }] }],
  };

  if (statsRetentionLock) {
    async function waitForFile(path) {
      const deadline = Date.now() + 12000;
      for (;;) {
        try { await readFile(path); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
        if (Date.now() > deadline) throw new Error(`Retention gate timed out: ${path}`);
        await new Promise(resolve => setTimeout(resolve, 2));
      }
    }
    function launch(args, env) {
      const child = spawn(process.execPath, ["--import", "tsx", ...args],
        { cwd: process.cwd(), env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
      let output = "", error = "";
      const result = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("close", (code, signal) => {
          clearTimeout(timer);
          if (code !== 0) reject(new Error(`Retention child ${child.pid}: ${code}/${signal}: ${error}`));
          else { try { resolve(JSON.parse(output)); } catch (failure) { reject(failure); } }
        });
      });
      result.catch(() => {});
      child.stdout.on("data", chunk => { output += chunk; });
      child.stderr.on("data", chunk => { error += chunk; });
      const timer = setTimeout(() => child.kill("SIGKILL"), 60000);
      retentionChildren.push({ child, result });
      return result;
    }
    const results = [], preparedCalls = [];
    let compactPromise, compact;
    for (let index = 0; index < 2; index++) {
      if (index === 1) {
        const [first] = (await readFile(statsPath, "utf8")).trim().split("\n").map(JSON.parse);
        const expired = { ...first, invocationId: "synthetic-expired-sentinel", attemptId: "synthetic-expired-sentinel",
          startedAt: "2000-01-01T00:00:00.000Z", endedAt: "2000-01-01T00:00:01.000Z" };
        await appendFile(statsPath, JSON.stringify(expired) + "\n");
        compactPromise = launch(["docs/architecture/runtime-review-20261016/C/stats-retention-lock-probe.mjs", "compact", statsDir]);
        await waitForFile(join(statsDir, "compaction-paused"));
        if (statsRetentionLock === "control") {
          await writeFile(join(statsDir, "release-compaction"), "");
          compact = await compactPromise;
        }
      }
      const callContext = { ...context, invocationId: `${invocationId}:lock:${index + 1}`, turnId: `lock-turn-${index + 1}` };
      const prepared = await portAdapter.prepare({ request, context: callContext });
      const events = [];
      for await (const event of portAdapter.stream({ prepared, context: callContext })) events.push(event);
      const accounting = await portAdapter.settleInvocation({ prepared, context: callContext });
      assert.deepEqual(await portAdapter.settleInvocation({ prepared, context: callContext }), accounting);
      assert.equal(accounting.attempts.length, 1);
      assert.deepEqual(accounting.attempts[0].usage, events.find(event => event.type === "usage")?.usage);
      preparedCalls.push({ prepared, context: callContext });
      results.push({ context: callContext.invocationId, accounting, usage: events.find(event => event.type === "usage")?.usage });
    }
    await Promise.all(appendWrites); await Promise.all(captures);
    const live = JSON.parse(JSON.stringify({ global: router.stats.snapshot(),
      session: router.stats.sessionSnapshot(sessionId), models: router.stats.modelUsageSnapshot(sessionId) }));
    const diskBeforeRename = (await readFile(statsPath, "utf8")).trim().split("\n").map(JSON.parse);
    assert.ok(diskBeforeRename.some(record => record.attemptId === results[1].accounting.attempts[0].attemptId));
    let lockPresent;
    try { await readFile(statsPath + ".retention.lock"); lockPresent = true; }
    catch (error) { if (error.code !== "ENOENT") throw error; lockPresent = false; }
    assert.equal(lockPresent, statsRetentionLock === "overlap");
    if (statsRetentionLock === "overlap") {
      await writeFile(join(statsDir, "release-compaction"), "");
      compact = await compactPromise;
    }
    assert.equal(compact.paused, true);
    const settlementsAfterRename = [];
    for (const [index, input] of preparedCalls.entries()) {
      const settled = await portAdapter.settleInvocation(input);
      assert.deepEqual(settled, results[index].accounting);
      settlementsAfterRename.push(settled);
    }
    assert.deepEqual(JSON.parse(JSON.stringify({ global: router.stats.snapshot(),
      session: router.stats.sessionSnapshot(sessionId), models: router.stats.modelUsageSnapshot(sessionId) })), live);
    const rawPath = invocationLogPath({ root }, workspaceId, sessionId);
    const rawBefore = await readFile(rawPath, "utf8");
    const receipts = rawBefore.trim().split("\n").map(JSON.parse);
    assert.equal(providerFetchCalls, 2); assert.deepEqual(sinkCounts, { stage: 2, append: 2 });
    for (let index = 0; index < 2; index++) {
      assert.equal(wire[index].status, 200);
      assert.equal(receipts[index].requestBody, wire[index].requestBody);
      assert.equal(receipts[index].responseBody, wire[index].responseBody);
      assert.equal(receipts[index].responseComplete, true);
      assert.equal(receipts[index].logicalCallId, results[index].context);
      assert.equal(live.session.requestLog[index].attemptId, results[index].accounting.attempts[0].attemptId);
      assert.deepEqual(live.session.requestLog[index].usage, JSON.parse(JSON.stringify(results[index].usage)));
    }
    await router.shutdown();
    const journalBefore = await readFile(statsPath, "utf8");
    const source = `
      import { readFile } from "node:fs/promises";
      import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
      const [config, sessionId, path] = process.argv.slice(1);
      const before = await readFile(path,"utf8");
      const collector = new TokenStatsCollector(JSON.parse(config));
      try { console.log(JSON.stringify({pid:process.pid, global:collector.snapshot(),
        session:collector.sessionSnapshot(sessionId),models:collector.modelUsageSnapshot(sessionId),
        fileUnchanged:before===await readFile(path,"utf8")})); } finally { collector.dispose(); }
    `;
    const cold = await launch(["--input-type=module", "-e", source,
      JSON.stringify({ enabled: true, filePath: join(statsDir, "stats.json"), retentionMs: tailRetentionMs }), sessionId, statsPath]);
    const expectedRecords = statsRetentionLock === "control" ? live.session.requestLog : [live.session.requestLog[0]];
    assert.deepEqual(cold.session.requestLog, expectedRecords);
    assert.deepEqual(cold.session.aggregate, cold.global);
    assert.equal(cold.global.totalRequests, expectedRecords.length);
    assert.equal(cold.models[0].totalTokens, expectedRecords.reduce((total, record) => total + record.usage.totalTokens, 0));
    assert.ok(Math.abs(cold.global.totalCost - expectedRecords.reduce((total, record) => total + record.cost.total, 0)) < 1e-12);
    if (statsRetentionLock === "control") {
      assert.deepEqual(cold.global, live.global); assert.deepEqual(cold.models, live.models);
    }
    assert.equal(cold.fileUnchanged, true);
    assert.equal(await readFile(statsPath, "utf8"), journalBefore);
    assert.equal(await readFile(rawPath, "utf8"), rawBefore);
    let gatewayObservation;
    if (statsRetentionGateway) {
      await writeFile(join(root, "pilotdeck.yaml"), ["schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B",
        "router:", "  enabled: true", "  stats:", "    enabled: true", `    retentionMs: ${tailRetentionMs}`,
        "model:", "  providers:", "    audit:", "      protocol: openai", "      url: http://127.0.0.1:1/v1",
        "      apiKey: not-used", "      models:", "        Qwen3.5-27B: {}", ""].join("\n"));
      const gatewaySource = `
        const [root,sessionId]=process.argv.slice(1);
        let fetchCalls=0,titleCalls=0;
        globalThis.fetch=()=>{fetchCalls++;throw Error("Gateway cold query must not send");};
        const {createLocalGateway}=await import("./src/cli/createLocalGateway.ts");
        const local=createLocalGateway({projectRoot:root,pilotHome:root,env:{...process.env},builtinPlugins:[],
          sessionTitleProviderFactory:()=>({providerId:"c-suppress-title",generate:async()=>{titleCalls++;return null;}})});
        try {const usage=await local.gateway.usageSnapshot({projectKey:root,sessionKey:sessionId});
          const models=await local.gateway.modelUsageSnapshot({projectKey:root,sessionKey:sessionId});
          console.log(JSON.stringify({pid:process.pid,usage,models,fetchCalls,titleCalls}));}
        finally {await local.dispose();}
      `;
      gatewayObservation = await launch(["--input-type=module", "-e", gatewaySource, root, sessionId],
        { ...process.env, PILOT_HOME: root });
      assert.equal(gatewayObservation.fetchCalls, 0); assert.equal(gatewayObservation.titleCalls, 0);
      assert.equal(gatewayObservation.usage.scope, "session"); assert.equal(gatewayObservation.models.scope, "session");
      const publicRecords = expectedRecords.map(record => ({
        ...(record.turnId ? { turnId: record.turnId } : {}), provider: record.provider, model: record.model,
        ...(record.role ? { role: record.role } : {}), usage: record.usage,
        ...(record.cost ? { cost: record.cost } : {}), ...(record.costSource ? { costSource: record.costSource } : {}),
        startedAt: record.startedAt, endedAt: record.endedAt,
      }));
      assert.deepEqual(gatewayObservation.usage.requests, publicRecords);
      const { perModelUsage, ...publicAggregate } = cold.session.aggregate;
      assert.ok(perModelUsage);
      assert.deepEqual(gatewayObservation.usage.aggregate, publicAggregate);
      assert.deepEqual(gatewayObservation.models.models, cold.models);
      assert.equal(await readFile(statsPath, "utf8"), journalBefore);
      assert.equal(await readFile(rawPath, "utf8"), rawBefore);
      gatewayObservation = { pid: gatewayObservation.pid, fetchCalls: 0, titleCalls: 0,
        scope: gatewayObservation.usage.scope, requests: gatewayObservation.usage.aggregate.totalRequests,
        totalTokens: gatewayObservation.models.models[0].totalTokens,
        estimatedCost: gatewayObservation.usage.aggregate.totalCost,
        turnIds: gatewayObservation.usage.requests.map(record => record.turnId),
        publicProjectionsEqualCold: true, rawAndStatsUnchanged: true };
    }
    console.log(JSON.stringify({ pid: process.pid, root, statsRetentionLock, retentionMs: tailRetentionMs,
      results, receipts: receipts.map(record => ({ requestLogId: record.requestLogId, requestId: record.requestId,
        logicalCallId: record.logicalCallId, outcome: record.outcome, responseComplete: record.responseComplete })),
      live: { requests: live.global.totalRequests, totalTokens: live.models[0].totalTokens, estimatedCost: live.global.totalCost },
      beforeRename: { lockPresent, attemptIds: diskBeforeRename.map(record => record.attemptId) },
      compact: { pid: compact.pid, paused: compact.paused, attemptIds: compact.diskIds },
      cold: { pid: cold.pid, requests: cold.global.totalRequests, totalTokens: cold.models[0].totalTokens,
        estimatedCost: cold.global.totalCost, attemptIds: cold.session.requestLog.map(record => record.attemptId) },
      settlementsAfterRenameEqual: true,
      settlementTokensAfterRename: settlementsAfterRename.reduce((sum, result) => sum + result.attempts[0].usage.totalTokens, 0),
      gatewayObservation, providerFetchCalls, sinkCounts, rawAndStatsUnchangedDuringColdRead: true,
      scope: "two real provider calls and actual Router retention append; controlled compaction pause/synthetic expired sentinel; optional independent Gateway public cold query only; no Gateway-originated turn, natural crash, ACP, old settlement restore or billed cost" }, null, 2));
  } else if (statsTailHistory) {
    const results = [];
    let firstJournal;
    const partial = '{"sessionId":"c-audit-incomplete-tail",';
    for (let index = 0; index < 3; index++) {
      if (index === 1) await appendFile(statsPath, partial);
      const callContext = { ...context, invocationId: `${invocationId}:${index + 1}`, turnId: `turn-${index + 1}` };
      const prepared = await portAdapter.prepare({ request, context: callContext });
      const events = [];
      for await (const event of portAdapter.stream({ prepared, context: callContext })) events.push(event);
      const accounting = await portAdapter.settleInvocation({ prepared, context: callContext });
      assert.deepEqual(await portAdapter.settleInvocation({ prepared, context: callContext }), accounting);
      assert.equal(accounting.attempts.length, 1);
      results.push({ context: { invocationId: callContext.invocationId, turnId: callContext.turnId }, accounting,
        usage: events.find(event => event.type === "usage")?.usage });
      if (index === 0) firstJournal = await readFile(statsPath, "utf8");
    }
    await Promise.all(appendWrites); await Promise.all(captures);
    const rawPath = invocationLogPath({ root }, workspaceId, sessionId);
    const rawBefore = await readFile(rawPath, "utf8");
    const receipts = rawBefore.trim().split("\n").map(JSON.parse);
    assert.equal(providerFetchCalls, 3); assert.equal(receipts.length, 3);
    const live = router.stats.sessionSnapshot(sessionId);
    assert.equal(live.aggregate.totalRequests, 3);
    for (let index = 0; index < 3; index++) {
      assert.equal(wire[index].status, 200);
      assert.equal(receipts[index].requestBody, wire[index].requestBody);
      assert.equal(receipts[index].responseBody, wire[index].responseBody);
      assert.equal(receipts[index].responseComplete, true);
      assert.equal(receipts[index].logicalCallId, results[index].context.invocationId);
      assert.deepEqual(live.requestLog[index].usage, results[index].usage);
      assert.equal(live.requestLog[index].attemptId, results[index].accounting.attempts[0].attemptId);
    }
    await router.shutdown();
    const journalBefore = await readFile(statsPath, "utf8");
    const persistedLive = JSON.parse(JSON.stringify(live));
    assert.ok(journalBefore.startsWith(firstJournal + partial));
    const lines = journalBefore.trim().split("\n");
    assert.equal(lines.length, 3);
    assert.deepEqual(JSON.parse(lines[0]), persistedLive.requestLog[0]);
    assert.deepEqual(JSON.parse(lines[1].slice(partial.length)), persistedLive.requestLog[1]);
    assert.throws(() => JSON.parse(lines[1]));
    assert.deepEqual(JSON.parse(lines[2]), persistedLive.requestLog[2]);
    const source = `
      import assert from "node:assert/strict";
      import { readFile } from "node:fs/promises";
      import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
      const [config, sessionId, path] = process.argv.slice(1);
      const before = await readFile(path,"utf8");
      const stats = new TokenStatsCollector(JSON.parse(config));
      try { console.log(JSON.stringify({ pid:process.pid, global:stats.snapshot(),session:stats.sessionSnapshot(sessionId),
        models:stats.modelUsageSnapshot(sessionId),fileUnchanged:before===await readFile(path,"utf8") })); }
      finally { stats.dispose(); }
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
      JSON.stringify({ enabled: true, filePath: join(statsDir, "stats.json"),
        ...(statsTailRetention ? { retentionMs: tailRetentionMs } : {}) }), sessionId, statsPath],
      { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    let output = "", error = "";
    child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    let code; try { code = await exit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, error);
    const cold = JSON.parse(output);
    assert.deepEqual(cold.session.requestLog, [persistedLive.requestLog[0], persistedLive.requestLog[2]]);
    assert.equal(cold.global.totalRequests, 2);
    for (const [key, usageKey] of [["totalInputTokens", "inputTokens"], ["totalOutputTokens", "outputTokens"]]) {
      assert.equal(cold.global[key], results[0].usage[usageKey] + results[2].usage[usageKey]);
    }
    const expectedCost = results[0].accounting.knownCostUsd + results[2].accounting.knownCostUsd;
    assert.ok(Math.abs(cold.global.totalCost - expectedCost) < 1e-12);
    assert.deepEqual(cold.session.aggregate, cold.global);
    assert.equal(cold.models[0].totalTokens, results[0].usage.totalTokens + results[2].usage.totalTokens);
    assert.ok(Math.abs(cold.models[0].totalCost - expectedCost) < 1e-12);
    assert.equal(cold.fileUnchanged, true);
    assert.equal(await readFile(statsPath, "utf8"), journalBefore);
    assert.equal(await readFile(rawPath, "utf8"), rawBefore);
    console.log(JSON.stringify({ statsTailHistory: { retentionMs: tailRetentionMs, results, receipts: receipts.map(record => ({
      requestLogId: record.requestLogId, logicalCallId: record.logicalCallId, responseComplete: record.responseComplete })),
      live, cold, childExitCode: code, providerFetchCalls, sinkCounts, physicalLines: lines.length,
      firstHistoryPreserved: true, middleCompleteRecordAttachedToPartial: true, lastCompleteRecordRecovered: true,
      rawAndStatsFilesUnchangedDuringColdRead: true,
      scope: "three real distinct invocations, controlled partial line inserted after first complete record; no actual write interruption, crash, Gateway or durable settlement restore" } }, null, 2));
  } else if (dispatcherReentry || delayedClose || settlementIdentity) {
    const { createSidecarDefaultModuleDispatcher } = await import("../../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts");
    const { createSidecarModuleComposition } = await import("../../../../src/agent/modules/transport/sidecarHostModulePorts.ts");
    const { HostSteerCommit } = await import("../../../../src/agent/modules/steer/HostSteerCommit.ts");
    const { HostToolCheckpoint } = await import("../../../../src/agent/modules/checkpoint/hostToolCheckpoint.ts");
    const { createDefaultPermissionContext } = await import("../../../../src/permission/index.ts");
    const { createHostModelInvokerPort } = await import("../../../../src/agent/modules/llm/hostModelInvokerPort.ts");
    let releaseCleanup;
    let enteredCleanup;
    const cleanupGate = new Promise(resolve => { releaseCleanup = resolve; });
    const cleanupEntered = new Promise(resolve => { enteredCleanup = resolve; });
    let delegateClosed = false;
    const observedBills = [];
    const model = {
      ...portAdapter,
      ...(delayedClose ? {
        async *stream(input) {
          const iterator = portAdapter.stream(input)[Symbol.asyncIterator]();
          try {
            while (true) {
              const next = await iterator.next();
              if (next.done) return;
              yield next.value;
            }
          } finally {
            enteredCleanup();
            await cleanupGate;
            if (iterator.return) {
              let next = await iterator.return();
              while (!next.done) next = await iterator.next();
            }
            delegateClosed = true;
          }
        },
      } : {}),
      async settleInvocation(input) {
        const bill = await portAdapter.settleInvocation(input);
        observedBills.push(structuredClone(bill));
        return bill;
      },
    };
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config: { provider: "audit", model: "Qwen3.5-27B", cwd: root, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
      input: { turn: { sessionId, turnId: "turn", messages: [] },
        host: { invocationLogSink: countedSink }, execution: { workspaceId } },
      steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
      capabilityResultObserver: { onCapabilityResults: async () => {} }, planTodoHandler: async () => ({}),
      modules: createSidecarModuleComposition({ model, toolExecution: { list: () => [], executeAll: async () => [] } }),
    });
    let sequence = 0;
    const call = operation => dispatcher.handlers.model({
      kind: "request", messageId: `message-${++sequence}`, method: "module_call", module: "model",
      runId: "run", operationId: "operation", requestId: `request-${sequence}`,
      payload: { operation, preparationId: invocationId, request },
    });
    try {
      if (delayedClose || settlementIdentity) {
        const moduleCalls = [];
        const host = createHostModelInvokerPort(async request => {
          const messageId = `host-message-${++sequence}`;
          const wireCall = { ...request, kind: "request", method: "module_call", messageId };
          moduleCalls.push({ operation: request.payload.operation, preparationId: request.payload.preparationId,
            invocationId: request.payload.context?.invocationId });
          const payload = await dispatcher.handlers.model(wireCall);
          return { kind: "response", messageId: `reply-${sequence}`, inReplyTo: messageId, ok: true, payload };
        }, { methods: ["prepare", "stream_next", "close_stream", "settle_invocation"] });
        const hostPrepared = await host.prepare({ request, context });
        if (settlementIdentity) {
          const events = [];
          for await (const event of host.stream({ prepared: hostPrepared, context })) events.push(event);
          assert.ok(events.some(event => event.type === "text_delta"));
          const first = await host.settleInvocation({ prepared: hostPrepared, context });
          const repeated = await host.settleInvocation({ prepared: hostPrepared, context });
          assert.deepEqual(repeated, first);
          const otherContext = { ...context, invocationId: `${invocationId}:different-call` };
          const other = await host.settleInvocation({ prepared: hostPrepared, context: otherContext });
          assert.equal(first.invocationId, invocationId);
          assert.deepEqual(other, first);
          assert.notEqual(other.invocationId, otherContext.invocationId);
          assert.equal(observedBills.length, 1);
          assert.equal(providerFetchCalls, 1);
          assert.deepEqual(sinkCounts, { stage: 1, append: 1 });
          console.log(JSON.stringify({ mode: "settlement-identity", provider: "audit/Qwen3.5-27B",
            transport: "production host port to production dispatcher source bridge; not stdio/TCP",
            requestedInvocationIds: [context.invocationId, otherContext.invocationId],
            returnedInvocationIds: [first.invocationId, other.invocationId],
            sameInvocationRepeatedEqual: true,
            foreignSettlementAccepted: true, nativeSettlementQueries: observedBills.length,
            providerFetchCalls, sinkCounts, settlement: other, moduleCalls }, null, 2));
        } else {
        const iterator = host.stream({ prepared: hostPrepared, context })[Symbol.asyncIterator]();
        let sawText = false;
        for (let pulls = 0; pulls < 100; pulls += 1) {
          const next = await iterator.next();
          assert.equal(next.done, false);
          if (next.value.type === "text_delta") { sawText = true; break; }
        }
        assert.equal(sawText, true);
        let hostReturnResolved = false;
        const closing = iterator.return().then(value => { hostReturnResolved = true; return value; });
        let cleanupTimer;
        try {
          await Promise.race([cleanupEntered, new Promise((_, reject) => {
            cleanupTimer = setTimeout(() => reject(new Error("cleanup gate not reached")), 5_000);
          })]);
          clearTimeout(cleanupTimer);
          const closeCall = moduleCalls.find(call => call.operation === "close_stream");
          assert.ok(closeCall);
          assert.equal(hostReturnResolved, false);
          const duplicate = await dispatcher.handlers.model({
            kind: "request", method: "module_call", messageId: `duplicate-${++sequence}`,
            runId: "run", operationId: "turn", requestId: "duplicate-close",
            module: "model", payload: { operation: "close_stream", preparationId: closeCall.preparationId },
          });
          assert.deepEqual(duplicate, { closed: true });
          assert.equal(delegateClosed, false);
          assert.equal(hostReturnResolved, false);
          await assert.rejects(host.settleInvocation({ prepared: hostPrepared, context }), /must be closed/);
          const beforeRelease = { duplicateClose: duplicate, delegateClosed, hostReturnResolved,
            settlementRejected: true, providerFetchCalls, sinkCounts: { ...sinkCounts } };
          releaseCleanup();
          await closing;
          const accounting = await host.settleInvocation({ prepared: hostPrepared, context });
          assert.equal(delegateClosed, true);
          assert.equal(hostReturnResolved, true);
          assert.equal(accounting.attempts.length, 1);
          assert.equal(accounting.attempts[0].status, "cancelled");
          assert.equal(providerFetchCalls, 1);
          const receiptPath = invocationLogPath({ root }, workspaceId, sessionId);
          const receipts = await readFile(receiptPath, "utf8").then(body => body.trim().split("\n").filter(Boolean).map(JSON.parse), error => {
            if (error.code === "ENOENT") return [];
            throw error;
          });
          const pendingDir = join(dirname(receiptPath), ".pending");
          const pending = await readdir(pendingDir);
          assert.equal(receipts.length, 0);
          assert.equal(pending.length, 1);
          const pendingRecord = JSON.parse(await readFile(join(pendingDir, pending[0]), "utf8"));
          assert.deepEqual(sinkCounts, { stage: 1, append: 0 });
          console.log(JSON.stringify({ mode: "delayed-close", provider: "audit/Qwen3.5-27B",
            transport: "source host port to source dispatcher bridge; duplicate is direct new handler call; not wire",
            beforeRelease,
            afterRelease: { delegateClosed, hostReturnResolved, attemptStatus: accounting.attempts[0].status,
              knownCostUsd: accounting.knownCostUsd, usage: accounting.attempts[0].usage,
              receiptCount: receipts.length, pendingCount: pending.length,
              pendingRequestLogId: pendingRecord.requestLogId, pendingResponseComplete: pendingRecord.responseComplete,
              providerFetchCalls, sinkCounts },
            moduleCalls,
          }, null, 2));
        } finally {
          clearTimeout(cleanupTimer);
          releaseCleanup();
          await closing;
        }
        }
      } else {
      await call("prepare");
      const consume = async () => {
        const events = [];
        for (let pulls = 0; pulls < 100; pulls += 1) {
          const reply = await call("stream_next");
          events.push(...reply.events);
          if (reply.done) return events;
        }
        throw new Error("stream_next did not finish within 100 pulls");
      };
      const firstEvents = await consume();
      const firstBill = structuredClone(observedBills[0]);
      const secondEvents = await consume();
      const secondBill = observedBills[1];
      const settled = (await call("settle_invocation")).accounting;
      assert.ok(firstEvents.some(event => event.type === "text_delta"));
      assert.ok(secondEvents.some(event => event.type === "text_delta"));
      assert.equal(providerFetchCalls, 2);
      assert.notEqual(firstBill.attempts[0].attemptId, secondBill.attempts[0].attemptId);
      assert.deepEqual(settled, secondBill);
      assert.equal(settled.attempts.length, 1);
      assert.equal(settled.attempts.some(attempt => attempt.attemptId === firstBill.attempts[0].attemptId), false);
      await new Promise(resolve => setTimeout(resolve, 250));
      const receipts = (await readFile(invocationLogPath({ root }, workspaceId, sessionId), "utf8")).trim().split("\n").map(line => JSON.parse(line));
      assert.equal(receipts.length, 2);
      assert.ok(receipts.every(record => record.logicalCallId === invocationId && record.outcome === "success"));
      assert.deepEqual(sinkCounts, { stage: 2, append: 2 });
      console.log(JSON.stringify({ mode: "dispatcher-reentry", provider: "audit/Qwen3.5-27B",
        transport: "direct source dispatcher handler; distinct messageId/requestId; not wire replay",
        providerFetchCalls, sinkCounts,
        firstAttemptId: firstBill.attempts[0].attemptId, secondAttemptId: secondBill.attempts[0].attemptId,
        settlementAttemptIds: settled.attempts.map(attempt => attempt.attemptId),
        settlementRetains: "second attempt only",
        knownCostUsd: settled.knownCostUsd,
        observedEstimatedCostSum: firstBill.knownCostUsd + secondBill.knownCostUsd,
        receipts: receipts.map(record => ({ logicalCallId: record.logicalCallId, requestLogId: record.requestLogId,
          outcome: record.outcome, hasAccounting: ["usage", "nativeCost", "costUsd", "settlementId"].some(key => record[key] !== undefined) })),
      }, null, 2));
      }
    } finally { releaseCleanup(); await dispatcher.dispose(); if (settlementIdentity) await router.shutdown(); }
  } else {
  if (cancelAfterUsage) {
    const owner = new AbortController();
    const cancelContext = { ...context, abortSignal: owner.signal };
    const prepared = await portAdapter.prepare({ request, context: cancelContext });
    const events = [];
    let returnedAtUsage = false;
    for await (const event of portAdapter.stream({ prepared, context: cancelContext })) {
      events.push(event);
      if (event.type === "usage") {
        returnedAtUsage = true;
        owner.abort("c-cancel-after-delivered-usage");
        break;
      }
    }
    assert.equal(returnedAtUsage, true);
    const accounting = await portAdapter.settleInvocation({ prepared, context: cancelContext });
    assert.deepEqual(await portAdapter.settleInvocation({ prepared, context: cancelContext }), accounting);
    await Promise.all(captures);
    await Promise.all(appendWrites);
    const receiptPath = invocationLogPath({ root }, workspaceId, sessionId);
    const readMaybe = path => readFile(path, "utf8").catch(error => { if (error.code === "ENOENT") return ""; throw error; });
    const rawBefore = await readMaybe(receiptPath);
    const pendingDir = join(dirname(receiptPath), ".pending");
    const pendingNames = await readdir(pendingDir);
    const pendingBodies = await Promise.all(pendingNames.map(name => readFile(join(pendingDir, name), "utf8")));
    const pending = pendingBodies.map(JSON.parse);
    const receipts = rawBefore.trim().split("\n").filter(Boolean).map(JSON.parse);
    const rawUsage = wire[0].responseBody.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
      .map(line => JSON.parse(line.slice(5).trim())).map(frame => frame.response?.usage).filter(Boolean);
    const usage = events.filter(event => event.type === "usage").map(event => event.usage);
    assert.equal(providerFetchCalls, 1);
    assert.equal(wire[0].status, 200);
    assert.equal(rawUsage.length, 1);
    assert.equal(usage.length, 1);
    assert.deepEqual(events.filter(event => event.type === "message_end"), []);
    const expected = { inputTokens: rawUsage[0].input_tokens, outputTokens: rawUsage[0].output_tokens, totalTokens: rawUsage[0].total_tokens };
    assert.equal(accounting.attempts.length, 1);
    assert.equal(accounting.attempts[0].status, "cancelled");
    assert.equal(accounting.attempts[0].usageSource, "provider");
    for (const key of Object.keys(expected)) {
      assert.equal(usage[0][key], expected[key]);
      assert.equal(accounting.attempts[0].usage[key], expected[key]);
    }
    assert.deepEqual(sinkCounts, { stage: 1, append: 0 });
    assert.equal(receipts.length, 0);
    assert.equal(pending.length, 1);
    assert.equal(pending[0].logicalCallId, invocationId);
    assert.equal(pending[0].requestBody, wire[0].requestBody);
    assert.equal(pending[0].responseComplete, false);
    const live = JSON.parse(JSON.stringify({ snapshot: router.stats.snapshot(), session: router.stats.sessionSnapshot(sessionId),
      models: router.stats.modelUsageSnapshot(sessionId) }));
    const liveRecord = live.session.requestLog[0];
    assert.equal(liveRecord.status, "cancelled");
    assert.equal(liveRecord.attemptId, accounting.attempts[0].attemptId);
    assert.equal(live.models[0].totalTokens, expected.totalTokens);
    await router.shutdown();
    const statsBefore = await readFile(statsPath, "utf8");
    const source = `
      import assert from "node:assert/strict";
      import { readFile, readdir } from "node:fs/promises";
      import { join } from "node:path";
      import { createModelRuntime } from "./src/model/ModelRuntime.ts";
      import { createRouterRuntime } from "./src/router/index.ts";
      import { createRouterModelInvokerPort } from "./src/agent/modules/llm/routerModelInvokerAdapter.ts";
      import { JsonlInvocationLogSink } from "./src/storage/invocationStorage.ts";
      const input = JSON.parse(process.env.C_CANCEL_USAGE_INPUT);
      const readMaybe = path => readFile(path,"utf8").catch(error => {if(error.code === "ENOENT")return ""; throw error;});
      const rawBefore = await readMaybe(input.receiptPath), statsBefore = await readFile(input.statsPath,"utf8");
      const names = (await readdir(input.pendingDir)).sort();
      const before = await Promise.all(names.map(name => readFile(join(input.pendingDir,name),"utf8")));
      new JsonlInvocationLogSink({root:input.root});
      let fetchCalls = 0;
      const modelRuntime = createModelRuntime(input.modelConfig, {fetch: () => {fetchCalls++; throw Error("cold generation prohibited");}});
      const router = createRouterRuntime(input.routerConfig, {modelRuntime});
      const port = createRouterModelInvokerPort(router);
      try {
        const cold = {snapshot:router.stats.snapshot(),session:router.stats.sessionSnapshot(input.context.sessionId),
          models:router.stats.modelUsageSnapshot(input.context.sessionId)};
        const fresh = await port.prepare({request:input.request,context:input.context});
        const queries = [];
        for(const [kind,prepared] of [["serialized-original-prepared",input.prepared],["fresh-prepare-same-request",fresh]]) {
          let error; try { await port.settleInvocation({prepared,context:input.context}); } catch(failure) {error=failure.message;}
          assert.equal(error,"Model invocation must be closed before settlement."); queries.push({kind,error});
        }
        assert.equal(fetchCalls,0);
        assert.equal(await readMaybe(input.receiptPath),rawBefore);
        assert.equal(await readFile(input.statsPath,"utf8"),statsBefore);
        assert.deepEqual((await readdir(input.pendingDir)).sort(),names);
        assert.deepEqual(await Promise.all(names.map(name=>readFile(join(input.pendingDir,name),"utf8"))),before);
        console.log(JSON.stringify({cold,queries,fetchCalls,pendingCount:names.length,pending:before.map(JSON.parse),
          receiptCount:rawBefore.trim().split("\\n").filter(Boolean).length,rawStatsPendingUnchanged:true}));
      } finally {await router.shutdown();}
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source], {
      cwd: process.cwd(), env: { ...process.env, C_CANCEL_USAGE_INPUT: JSON.stringify({ root, receiptPath, statsPath, pendingDir,
        modelConfig, prepared, request, context: { ...context, invocationLogSink: undefined }, routerConfig: {
          enabled: true, scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
          fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1 },
          zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: true, filePath: join(statsDir, "stats.json") },
        } }) }, stdio: ["ignore", "pipe", "pipe"],
    });
    const exited = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    let output = "", error = "";
    child.stdout.on("data", chunk => { output += String(chunk); });
    child.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    let code; try { code = await exited; } finally { clearTimeout(timer); }
    assert.equal(code, 0, error);
    const cold = JSON.parse(output);
    assert.deepEqual(cold.cold, live);
    assert.deepEqual(cold.pending, pending);
    assert.equal(await readFile(statsPath, "utf8"), statsBefore);
    assert.equal(await readMaybe(receiptPath), rawBefore);
    assert.deepEqual(await Promise.all(pendingNames.map(name => readFile(join(pendingDir, name), "utf8"))), pendingBodies);
    console.log(JSON.stringify({ mode: "cancel-after-usage", providerFetchCalls, eventTypes: events.map(event => event.type),
      rawUsage, deliveredUsage: usage, accounting, sinkCounts, receiptCount: receipts.length,
      pending: pending.map(record => ({ requestLogId: record.requestLogId, logicalCallId: record.logicalCallId,
        outcome: record.outcome, responseComplete: record.responseComplete,
        responseFields: Object.keys(record).filter(key => /^(responseBody|responseBytes|httpStatus)$/.test(key)) })),
      live, cold: { statsEqual: true, queries: cold.queries, fetchCalls: cold.fetchCalls,
        pendingCount: cold.pendingCount, receiptCount: cold.receiptCount, rawStatsPendingUnchanged: cold.rawStatsPendingUnchanged, exitCode: code },
      scope: "real Responses usage delivered; consumer explicitly aborts then returns iterator before message_end; native stats normal shutdown/reopen, not crash or Gateway recovery" }, null, 2));
  } else {
  const prepared = await portAdapter.prepare({ request, context });
  const events = [];
  let earlySettlement;
  for await (const event of portAdapter.stream({ prepared, context })) {
    events.push(event);
    if (checkConcurrency && earlySettlement === undefined && event.type === "text_delta") {
      const results = await Promise.allSettled(Array.from({ length: 4 }, () => portAdapter.settleInvocation({ prepared, context })));
      earlySettlement = results.map((result) => ({
        status: result.status,
        message: result.status === "rejected" ? result.reason.message : null,
      }));
      assert.ok(results.every((result) => result.status === "rejected" && /must be closed/.test(result.reason.message)));
    }
  }
  const accounting = await portAdapter.settleInvocation({ prepared, context });
  let repeatedExecution;
  let repeatUsageEvents;
  if (repeatInvocation) {
    const repeatedEvents = [];
    for await (const event of portAdapter.stream({ prepared, context })) repeatedEvents.push(event);
    repeatUsageEvents = repeatedEvents.filter(event => event.type === "usage").map(event => event.usage);
    const repeatedAccounting = await portAdapter.settleInvocation({ prepared, context });
    assert.deepEqual(repeatedAccounting, accounting);
    assert.equal(providerFetchCalls, 2);
    assert.ok(repeatedEvents.some(event => event.type === "text_delta"));
    repeatedExecution = {
      samePrepared: true, sameInvocationId: true, providerFetchCalls,
      repeatedEventTypes: repeatedEvents.map(event => event.type),
      settlementUnchanged: true, settlementAttemptCount: repeatedAccounting.attempts.length,
      settlementAttemptId: repeatedAccounting.attempts[0].attemptId,
    };
  }
  let concurrency;
  if (checkConcurrency) {
    assert.equal(earlySettlement?.length, 4);
    const snapshots = await Promise.all(Array.from({ length: 16 }, () => portAdapter.settleInvocation({ prepared, context })));
    for (const snapshot of snapshots) assert.deepEqual(snapshot, accounting);
    snapshots[0].attempts[0].usage.inputTokens = 999999;
    snapshots[0].attempts[0].costUsd = 999999;
    snapshots[0].knownCostUsd = 999999;
    snapshots[0].attempts.length = 0;
    assert.deepEqual(await portAdapter.settleInvocation({ prepared, context }), accounting);
    assert.deepEqual(snapshots[1], accounting);
    assert.equal(providerFetchCalls, 1);
    const secondContext = { ...context, invocationId: `${invocationId}:second`, turnId: "turn-2" };
    for await (const _event of portAdapter.stream({ prepared, context: secondContext })) {}
    const secondAccounting = await portAdapter.settleInvocation({ prepared, context: secondContext });
    assert.equal(secondAccounting.invocationId, secondContext.invocationId);
    assert.notEqual(secondAccounting.attempts[0].attemptId, accounting.attempts[0].attemptId);
    assert.deepEqual(await portAdapter.settleInvocation({ prepared, context }), accounting);
    assert.equal(providerFetchCalls, 2);
    concurrency = { earlySettlement, queryCount: 16, identical: true, mutationIsolated: true,
      queriesProviderFetchCalls: 1, samePreparedSecondInvocation: secondAccounting.invocationId,
      distinctAttemptIdentity: true, firstAccountingUnchanged: true };
  }
  await Promise.all(appendWrites);
  await Promise.all(captures);

  const path = invocationLogPath({ root }, workspaceId, sessionId);
  const receipts = (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const receipt = receipts[0];
  let providerUsageEvidence;
  let repeatedStatsEvidence;
  if (repeatStatsCold) {
    const json = value => JSON.parse(JSON.stringify(value));
    const tokenFields = usage => ({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, totalTokens: usage.totalTokens });
    const firstUsage = events.filter(event => event.type === "usage").map(event => event.usage);
    assert.equal(firstUsage.length, 1); assert.equal(repeatUsageEvents.length, 1);
    assert.equal(wire.length, 2); assert.equal(receipts.length, 2);
    const records = (await readFile(statsPath, "utf8")).trim().split("\n").map(JSON.parse);
    assert.equal(records.length, 2);
    const reported = [firstUsage[0], repeatUsageEvents[0]];
    for (let index = 0; index < 2; index++) {
      const send = wire[index], record = records[index], raw = receipts[index];
      assert.equal(send.status, 200); assert.equal(raw.requestBody, send.requestBody);
      assert.equal(raw.responseBody, send.responseBody); assert.equal(raw.responseComplete, true);
      const usageFrames = send.responseBody.split("\n").filter(line => line.startsWith("data:"))
        .map(line => line.slice(5).trim()).filter(data => data && data !== "[DONE]").map(JSON.parse)
        .filter(frame => frame.usage).map(frame => frame.usage);
      assert.equal(usageFrames.length, 1);
      assert.deepEqual(tokenFields(reported[index]), { inputTokens: usageFrames[0].prompt_tokens,
        outputTokens: usageFrames[0].completion_tokens, totalTokens: usageFrames[0].total_tokens });
      assert.deepEqual(tokenFields(record.usage), tokenFields(reported[index]));
      assert.equal(record.invocationId, invocationId); assert.equal(record.status, "completed");
      assert.equal(record.usageSource, "provider");
    }
    assert.equal(records[0].attemptId, accounting.attempts[0].attemptId);
    assert.notEqual(records[1].attemptId, records[0].attemptId);
    assert.deepEqual(tokenFields(accounting.attempts[0].usage), tokenFields(reported[0]));
    assert.deepEqual(await portAdapter.settleInvocation({ prepared, context }), accounting);
    const live = json({ global: router.stats.snapshot(), session: router.stats.sessionSnapshot(sessionId),
      models: router.stats.modelUsageSnapshot(sessionId) });
    assert.equal(live.session.aggregate.totalRequests, 2);
    const before = { raw: await readFile(path, "utf8"), stats: await readFile(statsPath, "utf8") };
    await router.shutdown();
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      import { readFile } from 'node:fs/promises';
      const { TokenStatsCollector } = await import(${JSON.stringify(new URL("../../../../src/router/stats/TokenStatsCollector.ts", import.meta.url).href)});
      const input = JSON.parse(process.env.C_REPEAT_STATS_INPUT);
      const paths = [input.rawPath,input.statsPath];
      const before = await Promise.all(paths.map(path => readFile(path,'utf8')));
      const collector = new TokenStatsCollector({ enabled:true, filePath:input.configPath });
      let projection;
      try { projection = JSON.parse(JSON.stringify({global:collector.snapshot(),session:collector.sessionSnapshot(input.sessionId),models:collector.modelUsageSnapshot(input.sessionId)})); }
      finally { collector.dispose(); }
      assert.deepEqual(projection,input.live);
      assert.deepEqual(await Promise.all(paths.map(path => readFile(path,'utf8'))),before);
      console.log(JSON.stringify({projection,filesUnchanged:true}));
    `], { cwd: new URL("../../../../", import.meta.url), env: { ...process.env,
      C_REPEAT_STATS_INPUT: JSON.stringify({ rawPath:path,statsPath,configPath:join(statsDir,"stats.json"),sessionId,live }) },
      stdio:["ignore","pipe","pipe"] });
    const exited = new Promise((resolve,reject) => { child.once("error",reject); child.once("close",(code,signal) => resolve({code,signal})); });
    let output = "", error = "";
    child.stdout.on("data",data => { output += String(data); }); child.stderr.on("data",data => { error += String(data); });
    const timer = setTimeout(() => child.kill("SIGKILL"),30000);
    let exit; try { exit = await exited; } finally { clearTimeout(timer); }
    assert.equal(exit.code,0,error);
    const cold = JSON.parse(output);
    assert.equal(await readFile(path,"utf8"),before.raw); assert.equal(await readFile(statsPath,"utf8"),before.stats);
    assert.equal(providerFetchCalls,2);
    repeatedStatsEvidence = { reported:reported.map(tokenFields),records,live,cold,coldExitCode:exit.code,
      settlementStillFirst:accounting,requestResponseMatches:true,filesUnchanged:true,
      scope:"direct same prepared/invocation explicitly streamed twice; unmodified real responses, native stats and independent normal-shutdown cold read; not wire replay, normal Loop/Gateway, crash, durable settlement restoration or billed cost acceptance" };
  }
  if (includeUsage && !repeatStatsCold) {
    const wireUsage = receipt.responseBody.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
      .map(line => JSON.parse(line.slice(5).trim())).map(frame => responsesProtocol ? frame.response?.usage : frame.usage).filter(Boolean);
    const normalizedUsage = events.filter(event => event.type === "usage").map(event => event.usage);
    if (responsesProtocol) {
      assert.equal(wire.length, 1);
      assert.equal(new URL(wire[0].url).pathname, "/v1/responses");
      assert.equal(wire[0].status, 200);
      assert.equal(receipt.requestBody, wire[0].requestBody);
      assert.equal(receipt.responseBody, incompleteControl ? wire[0].deliveredBody : wire[0].responseBody);
      assert.equal(receipt.protocol, "openai-responses");
      assert.equal(JSON.parse(receipt.requestBody).stream_options, undefined);
    } else assert.equal(JSON.parse(receipt.requestBody).stream_options.include_usage, true);
    assert.equal(wireUsage.length, 1);
    assert.equal(normalizedUsage.length, incompleteControl ? 0 : 1);
    const expected = { inputTokens: responsesProtocol ? wireUsage[0].input_tokens : wireUsage[0].prompt_tokens,
      outputTokens: responsesProtocol ? wireUsage[0].output_tokens : wireUsage[0].completion_tokens, totalTokens: wireUsage[0].total_tokens };
    assert.ok(expected.totalTokens > 0);
    if (incompleteControl) {
      assert.deepEqual(events.filter(event => event.type === "message_end").map(event => event.finishReason), ["length"]);
      assert.equal(accounting.attempts[0].usageSource, "estimated");
      assert.equal(accounting.attempts[0].status, "completed");
    } else {
      for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
        assert.equal(normalizedUsage[0][key], expected[key]);
        assert.equal(accounting.attempts[0].usage[key], expected[key]);
      }
      assert.equal(accounting.attempts[0].usageSource, "provider");
    }
    providerUsageEvidence = { protocol: receipt.protocol, includeUsageOnWire: true, wireUsage, normalizedUsage,
      receiptMatchesDeliveredBody: responsesProtocol ? true : undefined,
      receiptMatchesOriginalUpstream: responsesProtocol ? !incompleteControl : undefined,
      settlementMatchesWire: !incompleteControl, incompleteControl: incompleteControl ? wire[0].control : undefined };
  }
  const receiptUsageKeys = Object.keys(receipt ?? {}).filter(key => /usage|cost|settle/i.test(key));
  if (statsWriteMode) {
    const snapshot = router.stats.snapshot();
    const session = JSON.parse(JSON.stringify(router.stats.sessionSnapshot(sessionId)));
    const models = router.stats.modelUsageSnapshot(sessionId);
    assert.equal(snapshot.totalRequests, 1);
    assert.equal(models[0].totalTokens, accounting.attempts[0].usage.totalTokens);
    assert.equal(session.requestLog[0].attemptId, accounting.attempts[0].attemptId);
    assert.deepEqual(await portAdapter.settleInvocation({ prepared, context }), accounting);
    let configuredCost;
    if (configuredCostCold) {
      const attempt = accounting.attempts[0];
      const expected = (attempt.usage.inputTokens * 2 + attempt.usage.outputTokens * 7) / 1e6;
      assert.equal(attempt.usage.nativeCost, undefined);
      assert.equal(attempt.usageSource, "provider");
      assert.equal(attempt.costSource, "configured_price");
      assert.ok(Math.abs(attempt.costUsd - expected) < 1e-12);
      assert.ok(Math.abs(accounting.knownCostUsd - expected) < 1e-12);
      assert.ok(Math.abs(session.requestLog[0].cost.total - expected) < 1e-12);
      assert.equal(session.requestLog[0].costSource, "configured_price");
      configuredCost = { prices: auditModelPricing, expected, nativeCostReported: false,
        coldReaderPrices: { "audit/Qwen3.5-27B": { input: 200, output: 700, unit: "$/百万 Token" } } };
    }
    let blockedRead;
    if (statsWriteError) {
      try { await readFile(statsPath, "utf8"); } catch (error) { blockedRead = error.code; }
      assert.equal(blockedRead, "EISDIR");
      assert.deepEqual(await readdir(statsPath), []);
      await rm(statsPath, { recursive: true });
    }
    await router.stats.flush();
    await router.shutdown();
    const before = await readFile(statsPath, "utf8").catch(error => { if (error.code === "ENOENT") return null; throw error; });
    assert.equal(before === null, statsWriteError);
    const source = `
      import { readFile } from "node:fs/promises";
      import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
      const [config, sessionId, path] = process.argv.slice(1);
      const before = await readFile(path,"utf8").catch(error => { if (error.code === "ENOENT") return null; throw error; });
      const stats = new TokenStatsCollector(JSON.parse(config));
      const lines = (await readFile(path,"utf8")).trim().split("\\n").filter(Boolean);
      const records = [], malformed = [];
      for (const [index, line] of lines.entries()) {
        try { records.push(JSON.parse(line)); } catch (error) { malformed.push({ line: index + 1, bytes: Buffer.byteLength(line) }); }
      }
      try { console.log(JSON.stringify({ snapshot: stats.snapshot(), session: stats.sessionSnapshot(sessionId),
        models: stats.modelUsageSnapshot(sessionId), records, malformed,
        estimateUnderReaderConfig: ${configuredCostCold} ? stats.estimateCost(JSON.parse(before.trim()).usage,
          "audit", "Qwen3.5-27B") : undefined,
        statsFileUnchanged: before === await readFile(path,"utf8") })); }
      finally { stats.dispose(); }
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
      JSON.stringify({ enabled: true, filePath: join(statsDir, "stats.json"),
        ...(configuredCostCold ? { modelPricing: configuredCost.coldReaderPrices } : {}) }), sessionId, statsPath],
      { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    let output = "", error = "";
    const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30_000);
    let code; try { code = await exit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, error);
    const cold = JSON.parse(output);
    const missingColdRecord = statsWriteError || statsTail === "unterminated";
    assert.equal(cold.snapshot.totalRequests, missingColdRecord ? 0 : 1);
    assert.equal(cold.records.length, missingColdRecord ? 0 : 1);
    if (missingColdRecord) { assert.deepEqual(cold.models, []); assert.equal(cold.session, undefined); }
    else { assert.deepEqual(cold.snapshot, snapshot); assert.deepEqual(cold.session, session); assert.deepEqual(cold.models, models); }
    let statsTailObservation;
    if (statsTail) {
      assert.equal(cold.malformed.length, 1);
      assert.equal(cold.statsFileUnchanged, true);
      assert.equal(await readFile(statsPath, "utf8"), before);
      assert.ok(before.startsWith(tailPrefix));
      const appendedRecord = JSON.parse(before.slice(tailPrefix.length).trim());
      assert.deepEqual(appendedRecord, session.requestLog[0]);
      statsTailObservation = { mode: statsTail, prefix: tailPrefix, appendedRecord,
        originalPrefixPreserved: true, appendedRecordComplete: true, coldFileUnchanged: true,
        liveRequests: snapshot.totalRequests, coldRequests: cold.snapshot.totalRequests,
        scope: "controlled malformed tail fixture before real call; not actual interrupted write, SIGKILL or power loss" };
    }
    if (configuredCostCold) {
      assert.equal(cold.statsFileUnchanged, true);
      assert.ok(Math.abs(cold.estimateUnderReaderConfig - configuredCost.expected * 100) < 1e-12);
      assert.equal(await readFile(statsPath, "utf8"), before);
      configuredCost.historyNotRepriced = true;
      configuredCost.readerEstimateUsesChangedConfig = true;
    }
    assert.equal(await readFile(path, "utf8"), receipts.map(record => JSON.stringify(record)).join("\n") + "\n");
    console.log(JSON.stringify({ statsWriteObservation: { statsWriteError, blockedRead,
      actualProviderFetchCalls: providerFetchCalls, settlement: accounting, repeatedSettlementEqual: true, configuredCost, statsTailObservation,
      receipt: { requestLogId: receipt.requestLogId, outcome: receipt.outcome, responseComplete: receipt.responseComplete,
        rawUsage: providerUsageEvidence.wireUsage }, live: { snapshot, session, models },
      statsPresentAfterShutdownAndRepair: before !== null, cold, coldExitCode: code,
      receiptBytesUnchanged: true, scope: statsWriteError ? "native stats filesystem obstruction; no Router retry, Gateway, billed cost or settlement restore"
        : "native stats write and cold collector control; no billed cost or settlement restore" } }, null, 2));
  }
  let restartEvidence;
  if (settlementRestart) {
    const before = await readFile(path, "utf8");
    const source = `
      import assert from "node:assert/strict";
      import { readFile } from "node:fs/promises";
      import { createModelRuntime } from "./src/model/ModelRuntime.ts";
      import { createRouterRuntime } from "./src/router/index.ts";
      import { createRouterModelInvokerPort } from "./src/agent/modules/llm/routerModelInvokerAdapter.ts";
      import { JsonlInvocationLogSink } from "./src/storage/invocationStorage.ts";
      const input = JSON.parse(process.env.C_SETTLEMENT_RESTART_INPUT);
      const before = await readFile(input.path, "utf8");
      const statsBefore = input.statsPath ? await readFile(input.statsPath, "utf8") : undefined;
      let fetchCalls = 0, stageCalls = 0, appendCalls = 0;
      const sink = new JsonlInvocationLogSink({ root: input.root });
      const runtime = createModelRuntime(input.modelConfig, { fetch: (...args) => { fetchCalls++; return fetch(...args); } });
      const router = createRouterRuntime(input.routerConfig, { modelRuntime: runtime });
      const port = createRouterModelInvokerPort(router);
      const coldStats = input.statsPath ? { snapshot: router.stats.snapshot(), session: router.stats.sessionSnapshot(input.context.sessionId),
        models: router.stats.modelUsageSnapshot(input.context.sessionId) } : undefined;
      const context = { ...input.context, invocationLogSink: {
        stage(record) { stageCalls++; return sink.stage(record); },
        append(record) { appendCalls++; return sink.append(record); }
      } };
      try {
        const fresh = await port.prepare({ request: input.request, context });
        const queries = [];
        for (const [kind, prepared] of [["serialized-original-prepared", input.prepared], ["fresh-prepare-same-request", fresh]]) {
          let failure;
          try { await port.settleInvocation({ prepared, context }); }
          catch (error) { failure = error.message; }
          assert.equal(failure, "Model invocation must be closed before settlement.");
          queries.push({ kind, invocationId: context.invocationId, error: failure });
        }
        const records = before.trim().split("\\n").filter(Boolean).map(JSON.parse);
        const rawUsage = records.flatMap(record => record.responseBody.split("\\n")
          .filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
          .map(line => JSON.parse(line.slice(5).trim())).map(frame => input.responsesProtocol ? frame.response?.usage : frame.usage).filter(Boolean));
        assert.equal(fetchCalls, 0);
        assert.equal(stageCalls, 0);
        assert.equal(appendCalls, 0);
        assert.equal(await readFile(input.path, "utf8"), before);
        if (input.statsPath) assert.equal(await readFile(input.statsPath, "utf8"), statsBefore);
        console.log(JSON.stringify({ queries, rawUsage, receipts: records.map(record => ({
          requestLogId: record.requestLogId, logicalCallId: record.logicalCallId, outcome: record.outcome,
          accountingKeys: Object.keys(record).filter(key => /usage|cost|settle/i.test(key)) })),
          fetchCalls, stageCalls, appendCalls, receiptUnchanged: true, coldStats,
          statsUnchanged: input.statsPath ? true : undefined }));
      } finally { await router.shutdown(); }
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source], {
      cwd: process.cwd(), env: { ...process.env, C_SETTLEMENT_RESTART_INPUT: JSON.stringify({
        root, path, modelConfig, responsesProtocol, statsPath: responsesProtocol ? statsPath : undefined, routerConfig: {
          enabled: true, scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
          fallback: { default: [], maxFallbacks: 0 },
          transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
          zeroUsageRetry: { enabled: false, maxAttempts: 1 },
          stats: { enabled: responsesProtocol, filePath: join(statsDir, "stats.json") }
        }, prepared, request, context: { ...context, invocationLogSink: undefined }
      }) }, stdio: ["ignore", "pipe", "pipe"]
    });
    const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    let output = "", error = "";
    child.stdout.on("data", chunk => { output += String(chunk); });
    child.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    let code;
    try { code = await exit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, error);
    restartEvidence = { ...JSON.parse(output), exitCode: code,
      scope: "fresh production Router/port query; not an implemented settlement restore API or Gateway recovery" };
    assert.equal(await readFile(path, "utf8"), before);
    assert.equal(providerFetchCalls, 1);
    assert.deepEqual(restartEvidence.rawUsage, providerUsageEvidence.wireUsage);
    assert.equal(restartEvidence.receipts[0].logicalCallId, accounting.invocationId);
    assert.equal(restartEvidence.receipts[0].requestLogId, receipt.requestLogId);
    if (responsesProtocol) {
      assert.equal(restartEvidence.coldStats.snapshot.totalRequests, 1);
      assert.equal(restartEvidence.coldStats.session.requestLog[0].attemptId, accounting.attempts[0].attemptId);
      assert.equal(restartEvidence.coldStats.models[0].totalTokens, accounting.attempts[0].usage.totalTokens);
      assert.equal(restartEvidence.statsUnchanged, true);
    }
    await router.shutdown();
  }
  const settlementHasUsage = accounting.attempts.some(attempt => attempt.usage !== undefined);
  const settlementHasCost = accounting.attempts.some(attempt => attempt.costUsd !== undefined);
  const durableHasAccounting = ["usage", "nativeCost", "costUsd", "settlementId"].some(key => receipt?.[key] !== undefined);
  const summary = {
    provider: "audit/Qwen3.5-27B",
    providerUsageEvidence,
    repeatedStatsEvidence,
    restartEvidence,
    eventTypes: events.map(event => event.type),
    settlement: {
      invocationId: accounting.invocationId,
      coverage: accounting.coverage,
      attemptCount: accounting.attempts.length,
      attempts: accounting.attempts.map(attempt => ({
        attemptId: attempt.attemptId,
        provider: attempt.provider,
        model: attempt.model,
        status: attempt.status,
        usage: attempt.usage ?? null,
        usageSource: attempt.usageSource,
        costUsd: attempt.costUsd ?? null,
        costSource: attempt.costSource,
      })),
      knownCostUsd: accounting.knownCostUsd,
      hasUsage: settlementHasUsage,
      hasCostUsd: settlementHasCost,
    },
    durableReceipt: {
      count: receipts.length,
      requestLogId: receipt?.requestLogId,
      logicalCallId: receipt?.logicalCallId,
      attempt: receipt?.attempt,
      outcome: receipt?.outcome,
      responseComplete: receipt?.responseComplete,
      usageKeys: receiptUsageKeys,
      hasUsage: receipt?.usage !== undefined,
      hasNativeCost: receipt?.nativeCost !== undefined,
      hasCostUsd: receipt?.costUsd !== undefined,
      hasSettlementId: receipt?.settlementId !== undefined,
    },
    durableHasAccounting,
    concurrency,
    repeatedExecution,
    sinkCounts,
    providerFetchCalls,
    allReceipts: receipts.map((record) => ({ logicalCallId: record.logicalCallId, requestLogId: record.requestLogId,
      outcome: record.outcome, hasAccounting: ["usage", "nativeCost", "costUsd", "settlementId"].some(key => record[key] !== undefined) })),
  };
  console.log(JSON.stringify(summary, null, 2));

  assert.equal(accounting.invocationId, invocationId);
  assert.equal(accounting.attempts.length, 1);
  assert.equal(settlementHasUsage, true);
  assert.equal(settlementHasCost, true);
  const expectedCalls = checkConcurrency || repeatInvocation ? 2 : 1;
  assert.equal(receipts.length, expectedCalls);
  assert.equal(receipt.logicalCallId, invocationId);
  assert.equal(durableHasAccounting, false);
  assert.deepEqual(sinkCounts, { stage: expectedCalls, append: expectedCalls });
  if (repeatInvocation) assert.ok(receipts.every(record => record.logicalCallId === invocationId));
  assert.equal(new Set(receipts.map(record => record.requestLogId)).size, receipts.length);
  assert.equal(receipts.every(record => ["usage", "nativeCost", "costUsd", "settlementId"].every(key => record[key] === undefined)), true);
  }
  }
} finally {
  for (const { child } of retentionChildren) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }
  await Promise.allSettled(retentionChildren.map(({ result }) => result));
  await statsRouter?.shutdown();
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2_000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
