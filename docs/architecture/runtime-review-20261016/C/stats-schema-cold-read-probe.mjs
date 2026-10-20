import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-stats-schema-cold-"));
const routerConstruction = process.argv.includes("--router-construction");
const legacyMigration = process.argv.includes("--legacy-migration");
assert.ok(!(routerConstruction && legacyMigration), "Choose one probe mode");
const timestamp = new Date().toISOString();
// Explicit synthetic journal records; no provider calls or production files.
const first = {
  sessionId: "c-synthetic-schema-session", invocationId: "c-synthetic:first",
  attemptId: "c-synthetic:first", status: "completed", usageSource: "provider",
  scenarioType: "explicit", resolvedFrom: "explicit", provider: "synthetic", model: "fixture",
  role: "main", usage: { inputTokens: 5, outputTokens: 3, totalTokens: 8 },
  startedAt: timestamp, endedAt: timestamp,
  cost: { input: 0.000005, output: 0.000003, cacheRead: 0, total: 0.000008 },
  costSource: "configured_price", baselineCost: 0.000008,
};
const last = { ...first, invocationId: "c-synthetic:last", attemptId: "c-synthetic:last" };
const { usage: omittedUsage, ...missingUsage } = { ...first,
  invocationId: "c-synthetic:missing-usage", attemptId: "c-synthetic:missing-usage" };
assert.ok(omittedUsage);
const source = `
  import { readFile } from "node:fs/promises";
  import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
  import { createRouterRuntime } from "./src/router/RouterRuntime.ts";
  const [config, sessionId, path, mode] = process.argv.slice(1);
  const before = await readFile(path,"utf8");
  let collector, router, result, modelCalls=0;
  const unexpectedModelCall = () => { modelCalls++; throw Error("Unexpected model call during construction"); };
  try {
    if (mode === "router") {
      router = createRouterRuntime(JSON.parse(config), { modelInvoker: {
        stream:unexpectedModelCall, complete:unexpectedModelCall, getCapabilities:unexpectedModelCall,
        getMultimodal:unexpectedModelCall, getProviderProtocol:unexpectedModelCall,
        getProviderBaseUrl:unexpectedModelCall } });
      collector = router.stats;
    } else { collector = new TokenStatsCollector(JSON.parse(config)); }
    result = { constructed:true, global:collector.snapshot(), session:collector.sessionSnapshot(sessionId),
      models:collector.modelUsageSnapshot(sessionId) };
  } catch (error) {
    result = { constructed:false, error:{name:error.name,message:error.message,
      stackFrames:error.stack.split("\\n").filter(line=>/TokenStatsCollector.ts|RouterUsageObserver.ts|RouterRuntime.ts/.test(line)).slice(0,7)} };
  } finally { if (router) { await router.shutdown(); } else { collector?.dispose(); } }
  console.log(JSON.stringify({...result,pid:process.pid,modelCalls,fileUnchanged:before===await readFile(path,"utf8")}));
`;

async function coldRead(directory, retentionMs, routerMode) {
  const statsConfig = { enabled: routerMode?.statsEnabled ?? true, filePath: join(directory, "stats.json"),
    ...(retentionMs === undefined ? {} : { retentionMs }) };
  const config = routerMode ? { enabled: routerMode.routerEnabled,
    scenarios: { default: { id: "synthetic/fixture", provider: "synthetic", model: "fixture" } },
    stats: statsConfig } : statsConfig;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
    JSON.stringify(config), first.sessionId, join(directory, "stats.jsonl"), routerMode ? "router" : "collector"],
  { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
  let code;
  try { code = await exit; } finally { clearTimeout(timer); }
  assert.equal(code, 0, stderr);
  return JSON.parse(stdout);
}

async function migrationRead(directory) {
  const migrationSource = `
    import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
    const collector = new TokenStatsCollector({enabled:true,filePath:process.argv[1]});
    try {
      console.log(JSON.stringify({pid:process.pid,global:collector.snapshot(),
        session:collector.sessionSnapshot(process.argv[2]),models:collector.modelUsageSnapshot(process.argv[2])}));
    } finally { collector.dispose(); }
  `;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e",
    migrationSource, join(directory, "stats.json"), first.sessionId],
  { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
  let code;
  try { code = await exit; } finally { clearTimeout(timer); }
  assert.equal(code, 0, stderr);
  return JSON.parse(stdout);
}

try {
  const results = [];
  if (legacyMigration) {
    const earlier = { ...first, startedAt:"2026-10-01T00:00:00.000Z", endedAt:"2026-10-01T00:00:01.000Z" };
    const later = { ...last, startedAt:"2026-10-02T00:00:00.000Z", endedAt:"2026-10-02T00:00:01.000Z" };
    const oldText = JSON.stringify({ sessions:{ synthetic:{ requestLog:[later, earlier] } } });
    for (const mode of ["primary", "fallback-invalid-primary", "existing-jsonl", "empty-primary"]) {
      const caseRoot = join(root, mode);
      const directory = join(caseRoot, "router");
      await mkdir(directory, {recursive:true});
      const primary = mode === "fallback-invalid-primary" ? "{" : mode === "empty-primary"
        ? JSON.stringify({sessions:{synthetic:{requestLog:[]}}}) : oldText;
      await writeFile(join(directory,"stats.json"), primary);
      await writeFile(join(caseRoot,"router-stats.json"), oldText);
      if (mode === "existing-jsonl") await writeFile(join(directory,"stats.jsonl"), JSON.stringify(earlier)+"\n");
      const firstRead = await migrationRead(directory);
      const expected = mode === "existing-jsonl" ? [earlier] : mode === "empty-primary" ? [] : [earlier,later];
      assert.equal(firstRead.global.totalRequests, expected.length);
      assert.deepEqual(firstRead.session?.requestLog ?? [], expected);
      assert.equal(firstRead.models.reduce((sum, model) => sum+model.totalTokens, 0), expected.length*8);
      const journal = await readFile(join(directory,"stats.jsonl"),"utf8");
      assert.deepEqual(journal.trim() ? journal.trim().split("\n").map(line=>JSON.parse(line)) : [], expected);
      const names = (await readdir(directory)).sort();
      const parentNames = (await readdir(caseRoot)).sort();
      const primaryMoved = mode === "primary" || mode === "empty-primary";
      const fallbackMoved = mode === "fallback-invalid-primary";
      assert.deepEqual(names, ["stats.jsonl", primaryMoved ? "stats.json.bak" : "stats.json"].sort());
      assert.deepEqual(parentNames, ["router", fallbackMoved ? "router-stats.json.bak" : "router-stats.json"].sort());
      assert.equal(await readFile(join(directory,primaryMoved ? "stats.json.bak" : "stats.json"),"utf8"), primary);
      assert.equal(await readFile(join(caseRoot,fallbackMoved ? "router-stats.json.bak" : "router-stats.json"),"utf8"), oldText);
      const secondRead = await migrationRead(directory);
      assert.deepEqual({...secondRead,pid:0},{...firstRead,pid:0});
      assert.equal(await readFile(join(directory,"stats.jsonl"),"utf8"),journal);
      assert.deepEqual((await readdir(directory)).sort(),names);
      assert.deepEqual((await readdir(caseRoot)).sort(),parentNames);
      results.push({mode,firstPid:firstRead.pid,secondPid:secondRead.pid,
        requests:firstRead.global.totalRequests,tokens:expected.length*8,
        invocationOrder:expected.map(record=>record.invocationId),primaryMoved,fallbackMoved,
        files:names,parentFiles:parentNames,coldProjectionUnchanged:true,journalUnchangedAfterReopen:true});
    }
    console.log(JSON.stringify({pid:process.pid,root,results,
      scope:"synthetic legacy files, independent production collectors; no provider, Gateway, crash, concurrency, or ModelInvoker settlement recovery"},null,2));
  } else if (routerConstruction) {
    for (const mode of [
      { name: "stats-enabled", routerEnabled: true, statsEnabled: true },
      { name: "retention-enabled", routerEnabled: true, statsEnabled: true, retentionMs: 86400000 },
      { name: "stats-disabled", routerEnabled: true, statsEnabled: false },
      { name: "router-disabled", routerEnabled: false, statsEnabled: true },
    ]) {
      const directory = join(root, mode.name);
      await mkdir(directory);
      const journal = [first, missingUsage, last].map(record => JSON.stringify(record) + "\n").join("");
      await writeFile(join(directory, "stats.jsonl"), journal);
      const result = await coldRead(directory, mode.retentionMs, mode);
      const shouldConstruct = !mode.routerEnabled || !mode.statsEnabled;
      assert.equal(result.constructed, shouldConstruct);
      assert.equal(result.modelCalls, 0);
      assert.equal(result.fileUnchanged, true);
      assert.equal(await readFile(join(directory, "stats.jsonl"), "utf8"), journal);
      assert.deepEqual((await readdir(directory)).sort(), ["stats.jsonl"]);
      if (shouldConstruct) {
        assert.equal(result.global.totalRequests, 0);
        assert.equal(result.session, undefined);
        assert.deepEqual(result.models, []);
      } else {
        assert.equal(result.error.name, "TypeError");
        assert.match(result.error.message, /inputTokens/);
        assert.ok(result.error.stackFrames.some(frame => frame.includes("createRouterRuntime")));
        assert.ok(result.error.stackFrames.some(frame => frame.includes("createNativeRouterUsageObserver")));
      }
      results.push({ mode, ...result });
    }
    console.log(JSON.stringify({ pid: process.pid, root, results,
      scope: "Router construction with synthetic journal and model-call sentinel; no Gateway, provider, actual corruption, or settlement recovery" }, null, 2));
  } else {
  for (const retentionMs of [undefined, 86400000]) {
    for (const kind of ["syntax-invalid", "usage-missing"]) {
      const directory = join(root, `${retentionMs ?? "default"}-${kind}`);
      await mkdir(directory);
      const middle = kind === "syntax-invalid" ? '{"sessionId":' : JSON.stringify(missingUsage);
      const journal = [JSON.stringify(first), middle, JSON.stringify(last)].join("\n") + "\n";
      await writeFile(join(directory, "stats.jsonl"), journal);
      const result = await coldRead(directory, retentionMs);
      assert.equal(result.fileUnchanged, true);
      assert.deepEqual((await readdir(directory)).sort(), ["stats.jsonl"]);
      assert.equal(await readFile(join(directory, "stats.jsonl"), "utf8"), journal);
      if (kind === "syntax-invalid") {
        assert.equal(result.constructed, true);
        assert.deepEqual(result.session.requestLog, [first, last]);
        assert.deepEqual(result.session.aggregate, result.global);
        assert.equal(result.global.totalRequests, 2);
        assert.equal(result.models[0].totalTokens, 16);
      } else {
        assert.equal(result.constructed, false);
        assert.equal(result.error.name, "TypeError");
        assert.match(result.error.message, /inputTokens/);
        assert.ok(result.error.stackFrames.some(frame => frame.includes("bumpAggregate")));
        assert.equal(Object.hasOwn(result, "global"), false);
      }
      results.push({ kind, retentionMs: retentionMs ?? null, pid: result.pid,
        constructed: result.constructed, recoveredInvocations: result.session?.requestLog.map(record => record.invocationId),
        totalRequests: result.global?.totalRequests, totalTokens: result.models?.[0].totalTokens,
        error: result.error, fileUnchanged: result.fileUnchanged });
    }
  }
  console.log(JSON.stringify({ pid: process.pid, root, results,
    scope: "controlled synthetic schema and syntax fixtures; no provider, Router/Gateway startup, actual corruption, crash, or settlement recovery" }, null, 2));
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
