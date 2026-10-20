import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const scenario = process.argv.find(arg => arg.startsWith("--case="))?.slice(7);
const publicGateway = process.argv.includes("--public-gateway");
assert.ok(["control", "overlap"].includes(scenario), "Requires --case=control|overlap");
const root = await mkdtemp(join(tmpdir(), "c-real-stats-migration-"));
const children = [];
let router;
const jsonValue = value => JSON.parse(JSON.stringify(value));
function launch(command, args, env = process.env) {
  const child = spawn(command, args, { cwd: process.cwd(), env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  let stdout = "", stderr = "";
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
  done.catch(() => {});
  child.stdout.on("data", chunk => { stdout += chunk; });
  child.stderr.on("data", chunk => { stderr += chunk; });
  return { child, done };
}
async function success(task) {
  const result = await task.done;
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.signal, null);
  return JSON.parse(result.stdout);
}
async function waitFile(file) {
  const limit = Date.now() + 20000;
  for (;;) {
    try { await readFile(file); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
    if (Date.now() > limit) throw Error(`Gate timeout: ${file}`);
    await delay(5);
  }
}
try {
  const portServer = createServer();
  await new Promise(resolve => portServer.listen(0, "127.0.0.1", resolve));
  const port = portServer.address().port;
  await new Promise((resolve, reject) => portServer.close(error => error ? reject(error) : resolve()));
  const ssh = launch("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10",
    "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"]);
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let index = 0; index < 60; index++) {
    try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
    if (ssh.child.exitCode !== null) throw Error("SSH exited before readiness");
    await delay(100);
  }
  assert.equal(ready, true);
  const dir = join(root, "router");
  await mkdir(dir);
  const seed = {
    sessionId: "c-synthetic-migration-race", invocationId: "legacy-seed", attemptId: "legacy-seed",
    status: "completed", usageSource: "estimated", scenarioType: "explicit", resolvedFrom: "explicit",
    provider: "synthetic", model: "fixture", role: "main",
    usage: { inputTokens: 8, outputTokens: 0, totalTokens: 8 },
    startedAt: "2026-10-19T00:00:00.000Z", endedAt: "2026-10-19T00:00:01.000Z",
  };
  const source = JSON.stringify({ sessions: { fixture: { requestLog: [seed] } } });
  await writeFile(join(dir, "stats.json"), source);
  const helper = "docs/architecture/runtime-review-20261016/C/stats-migration-race-probe.mjs";
  const migration = launch(process.execPath, ["--import", "tsx", helper, "before-write", dir]);
  await waitFile(join(dir, "paused"));
  let migrated;
  if (scenario === "control") {
    await writeFile(join(dir, "release"), "");
    migrated = await success(migration);
  }
  const { parseModelConfig } = await import("../../../../src/model/config/parseModelConfig.ts");
  const { createModelRuntime } = await import("../../../../src/model/ModelRuntime.ts");
  const { createRouterRuntime } = await import("../../../../src/router/index.ts");
  const { createRouterModelInvokerPort } = await import("../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts");
  const { JsonlInvocationLogSink, invocationLogPath } = await import("../../../../src/storage/invocationStorage.ts");
  const config = parseModelConfig({ providers: { audit: { protocol: "openai", url: base, apiKey: "not-used",
    timeoutMs: 45000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false }, stream_options: { include_usage: true } },
    models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true } } } } } });
  const wire = [], captures = [];
  const runtime = createModelRuntime(config, { fetch: async (...args) => {
    const response = await fetch(...args);
    const observation = { url: String(args[0]), requestBody: args[1].body, status: response.status };
    wire.push(observation);
    captures.push(response.clone().text().then(body => { observation.responseBody = body; }));
    return response;
  } });
  router = createRouterRuntime({ enabled: true,
    scenarios: { default: { id: "audit/Qwen3.5-27B", provider: "audit", model: "Qwen3.5-27B" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 },
    stats: { enabled: true, filePath: join(dir, "stats.json") },
  }, { modelRuntime: runtime });
  const adapter = createRouterModelInvokerPort(router);
  const sink = new JsonlInvocationLogSink({ root });
  const writes = [], counts = { stage: 0, append: 0 };
  const context = { workspaceId: "c-real-migration-workspace", sessionId: "c-real-migration-session",
    turnId: "turn", runId: "run", invocationId: "c-real-migration:model:1",
    modelOverride: { provider: "audit", model: "Qwen3.5-27B" },
    invocationLogSink: {
      stage(value) { counts.stage++; return sink.stage(value); },
      append(value) { counts.append++; const promise = sink.append(value); writes.push(promise); return promise; },
    } };
  const prepared = await adapter.prepare({ context, request: { provider: "audit", model: "Qwen3.5-27B",
    stream: true, maxOutputTokens: 32,
    messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly C_ROUTER_MIGRATION_OK." }] }] } });
  const events = [];
  for await (const event of adapter.stream({ prepared, context })) events.push(event);
  const accounting = await adapter.settleInvocation({ prepared, context });
  assert.deepEqual(await adapter.settleInvocation({ prepared, context }), accounting);
  await Promise.all(writes); await Promise.all(captures);
  assert.equal(wire.length, 1); assert.equal(wire[0].status, 200);
  assert.deepEqual(counts, { stage: 1, append: 1 });
  const usage = events.find(event => event.type === "usage")?.usage;
  assert.ok(usage.totalTokens > 0);
  assert.equal(accounting.attempts.length, 1);
  assert.deepEqual(accounting.attempts[0].usage, usage);
  const rawPath = invocationLogPath({ root }, context.workspaceId, context.sessionId);
  const rawText = await readFile(rawPath, "utf8");
  const receipts = rawText.trim().split("\n").map(JSON.parse);
  assert.equal(receipts.length, 1);
  const receipt = receipts[0];
  assert.deepEqual(JSON.parse(receipt.requestBody), JSON.parse(wire[0].requestBody));
  assert.equal(receipt.responseBody, wire[0].responseBody);
  assert.equal(receipt.responseComplete, true); assert.equal(receipt.outcome, "success");
  const frames = wire[0].responseBody.split(/\r?\n/).filter(line => line.startsWith("data:"))
    .map(line => line.slice(5).trim()).filter(line => line && line !== "[DONE]").map(JSON.parse);
  const rawUsage = frames.find(frame => frame.usage?.total_tokens > 0)?.usage;
  assert.equal(rawUsage.total_tokens, usage.totalTokens);
  const beforeText = await readFile(join(dir, "stats.jsonl"), "utf8");
  const beforeRecords = beforeText.trim().split("\n").map(JSON.parse);
  assert.equal(beforeRecords.length, 2);
  assert.deepEqual(beforeRecords[0], seed);
  assert.deepEqual(beforeRecords[1].usage, jsonValue(usage));
  assert.equal(beforeRecords[1].attemptId, accounting.attempts[0].attemptId);
  const live = { global: router.stats.snapshot(), models: router.stats.modelUsageSnapshot(),
    session: router.stats.sessionSnapshot(context.sessionId) };
  assert.deepEqual(jsonValue(live.session.requestLog), [beforeRecords[1]]);
  if (scenario === "overlap") {
    await writeFile(join(dir, "release"), "");
    migrated = await success(migration);
  }
  const afterText = await readFile(join(dir, "stats.jsonl"), "utf8");
  const cold = await success(launch(process.execPath, ["--import", "tsx", helper, "cold", dir]));
  assert.equal(cold.fetches, 0);
  assert.equal(await readFile(join(dir, "stats.jsonl"), "utf8"), afterText);
  assert.equal(await readFile(join(dir, "stats.json.bak"), "utf8"), source);
  assert.equal(await readFile(rawPath, "utf8"), rawText);
  assert.deepEqual(await adapter.settleInvocation({ prepared, context }), accounting);
  assert.deepEqual({ global: router.stats.snapshot(), models: router.stats.modelUsageSnapshot(),
    session: router.stats.sessionSnapshot(context.sessionId) }, live);
  if (scenario === "overlap") {
    assert.deepEqual(cold.diskRecords, [seed]);
    assert.equal(cold.global.totalRequests, 1);
    assert.equal(cold.global.totalInputTokens, 8);
    assert.deepEqual(cold.global, migrated.global);
  } else {
    assert.equal(afterText, beforeText);
    assert.deepEqual(cold.diskRecords, beforeRecords);
    assert.deepEqual(cold.global, jsonValue(live.global));
    assert.deepEqual(cold.models, jsonValue(live.models));
  }
  let gateway;
  if (publicGateway) {
    await writeFile(join(root, "pilotdeck.yaml"), ["schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B",
      "router:", "  enabled: true", "  stats:", "    enabled: true", "model:", "  providers:", "    audit:",
      "      protocol: openai", "      url: http://127.0.0.1:1/v1", "      apiKey: not-used", "      models:",
      "        Qwen3.5-27B: {}", ""].join("\n"));
    const gatewaySource = `
      const [root, sessionId] = process.argv.slice(1);
      let fetches = 0, titles = 0;
      globalThis.fetch = async () => { fetches++; throw Error("No sends during public cold query"); };
      const { createLocalGateway } = await import("./src/cli/createLocalGateway.ts");
      const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { ...process.env }, builtinPlugins: [],
        sessionTitleProviderFactory: () => ({ providerId: "c-no-title", generate: async () => { titles++; return null; } }) });
      try {
        const sessionUsage = await local.gateway.usageSnapshot({ projectKey: root, sessionKey: sessionId });
        const sessionModels = await local.gateway.modelUsageSnapshot({ projectKey: root, sessionKey: sessionId });
        const projectUsage = await local.gateway.usageSnapshot({ projectKey: root });
        const projectModels = await local.gateway.modelUsageSnapshot({ projectKey: root });
        console.log(JSON.stringify({ pid: process.pid, fetches, titles, sessionUsage, sessionModels, projectUsage, projectModels }));
      } finally { await local.dispose(); }
    `;
    gateway = await success(launch(process.execPath, ["--import", "tsx", "--input-type=module", "-e",
      gatewaySource, root, context.sessionId], { ...process.env, PILOT_HOME: root }));
    assert.equal(gateway.fetches, 0); assert.equal(gateway.titles, 0);
    const { perModelUsage, ...projectAggregate } = cold.global;
    assert.ok(perModelUsage);
    assert.deepEqual(gateway.projectUsage, { scope: "project", aggregate: projectAggregate });
    assert.deepEqual(gateway.projectModels, { scope: "project", models: cold.models });
    if (scenario === "overlap") {
      assert.deepEqual(gateway.sessionUsage, gateway.projectUsage);
      assert.deepEqual(gateway.sessionModels, { scope: "project", models: [] });
    } else {
      const { perModelUsage: sessionPerModel, ...aggregate } = jsonValue(live.session.aggregate);
      assert.ok(sessionPerModel);
      const item = beforeRecords[1];
      const request = { turnId: item.turnId, provider: item.provider, model: item.model, role: item.role,
        usage: item.usage, cost: item.cost, costSource: item.costSource, startedAt: item.startedAt, endedAt: item.endedAt };
      assert.deepEqual(gateway.sessionUsage, { scope: "session", sessionId: context.sessionId, aggregate, requests: [request] });
      assert.deepEqual(gateway.sessionModels, { scope: "session", sessionId: context.sessionId,
        models: cold.models.filter(model => model.provider === "audit") });
    }
    assert.equal(await readFile(join(dir, "stats.jsonl"), "utf8"), afterText);
    assert.equal(await readFile(rawPath, "utf8"), rawText);
    assert.deepEqual(await adapter.settleInvocation({ prepared, context }), accounting);
    assert.equal(wire.length, 1); assert.deepEqual(counts, { stage: 1, append: 1 });
  }
  console.log(JSON.stringify({ pid: process.pid, root, scenario, publicGateway, gateway, sshPid: ssh.child.pid,
    migrationPid: migrated.pid, coldPid: cold.pid, providerPosts: wire.length, counts, usage, rawUsage,
    receipt: { requestLogId: receipt.requestLogId, requestId: receipt.requestId, logicalCallId: receipt.logicalCallId,
      outcome: receipt.outcome, responseComplete: receipt.responseComplete },
    attempt: beforeRecords[1], accounting, liveRequests: live.global.totalRequests,
    beforeIds: beforeRecords.map(record => record.attemptId), coldIds: cold.diskRecords.map(record => record.attemptId),
    coldGlobal: cold.global, coldModels: cold.models, rawUnchanged: true, sourceUnchanged: true,
    originalSettlementUnchanged: true, originalLiveProjectionUnchanged: true, coldJournalUnchanged: true,
    scope: "real Qwen compatible request; synthetic legacy seed; controlled migration write pause; native Router statistics, raw receipt and original live settlement; optional independent public Gateway cold queries; no Gateway turn/WS/ACP/crash/old settlement recovery or paid bill" }, null, 2));
} finally {
  await router?.shutdown();
  for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  await Promise.all(children.map(child => child.exitCode !== null || child.signalCode !== null
    ? Promise.resolve() : new Promise(resolve => child.once("close", resolve))));
  await rm(root, { recursive: true, force: true });
}
