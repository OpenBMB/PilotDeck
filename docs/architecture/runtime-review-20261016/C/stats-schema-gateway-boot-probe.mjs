import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-stats-schema-gateway-"));
const source = `
  import { readFile } from "node:fs/promises";
  Error.stackTraceLimit=30;
  const [root,path] = process.argv.slice(1);
  let networkCalls=0;
  globalThis.fetch = () => { networkCalls++; throw Error("Unexpected network request in boot probe"); };
  const { createLocalGateway } = await import("./src/cli/createLocalGateway.ts");
  const before = await readFile(path,"utf8");
  let local,result;
  try {
    local=createLocalGateway({projectRoot:root,pilotHome:root,env:{...process.env},builtinPlugins:[],
      sessionTitleProviderFactory:()=>({providerId:"c-synthetic-no-title",generate:async()=>null})});
    const runtime=local.registry.resolve(root);
    result={constructed:true,global:runtime.router.stats.snapshot(),
      session:runtime.router.stats.sessionSnapshot("c-synthetic-boot"),models:runtime.router.stats.modelUsageSnapshot("c-synthetic-boot")};
  } catch(error) {
    result={constructed:false,error:{name:error.name,message:error.message,
      stackFrames:error.stack.split("\\n").filter(line=>/TokenStatsCollector|RouterUsageObserver|RouterRuntime|ProjectRuntime|createLocalGateway/.test(line)).slice(0,20)}};
  } finally { await local?.dispose(); }
  await new Promise(resolve=>setTimeout(resolve,100));
  console.log(JSON.stringify({kind:"boot-result",pid:process.pid,...result,networkCalls,
    fileUnchanged:before===await readFile(path,"utf8")}));
`;

try {
  const results = [];
  for (const mode of ["usage-missing", "syntax-invalid", "stats-disabled"]) {
    const directory = join(root, mode);
    await mkdir(join(directory, "router"), { recursive: true });
    const stamp = new Date().toISOString();
    const record = { sessionId: "c-synthetic-boot", invocationId: "c-synthetic:boot",
      attemptId: "c-synthetic:boot", status: "completed", usageSource: "provider", scenarioType: "explicit",
      resolvedFrom: "explicit", provider: "audit", model: "fixture", role: "main",
      usage: { inputTokens: 5, outputTokens: 3, totalTokens: 8 }, startedAt: stamp, endedAt: stamp,
      cost: { input: 0, output: 0, cacheRead: 0, total: 0 }, costSource: "configured_price", baselineCost: 0 };
    const { usage, ...missing } = record;
    assert.ok(usage);
    const middle = mode === "syntax-invalid" ? '{"sessionId":' : JSON.stringify(missing);
    const journal = JSON.stringify(record) + "\n" + middle + "\n";
    const path = join(directory, "router", "stats.jsonl");
    await writeFile(path, journal);
    await writeFile(join(directory, "pilotdeck.yaml"), [
      "schemaVersion: 1", "agent:", "  model: audit/fixture", "router:", "  enabled: true",
      "  stats:", `    enabled: ${mode !== "stats-disabled"}`, "model:", "  providers:", "    audit:",
      "      protocol: openai", "      url: http://127.0.0.1:1/v1", "      apiKey: not-used",
      "      models:", "        fixture: {}", "",
    ].join("\n"));
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, directory, path],
      { cwd: process.cwd(), env: { ...process.env, PILOT_HOME: directory }, stdio: ["ignore", "pipe", "pipe"] });
    const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    let code;
    try { code = await exit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, JSON.stringify({ mode, stderr, stdout }));
    const lines = stdout.split("\n").filter(line => line.startsWith('{"kind":"boot-result"'));
    assert.equal(lines.length, 1, stdout);
    const result = JSON.parse(lines[0]);
    assert.equal(result.networkCalls, 0);
    assert.equal(result.fileUnchanged, true);
    assert.equal(await readFile(path, "utf8"), journal);
    assert.equal(result.constructed, mode !== "usage-missing");
    if (mode === "usage-missing") {
      assert.equal(result.error.name, "TypeError");
      assert.match(result.error.message, /inputTokens/);
      assert.ok(result.error.stackFrames.some(frame => frame.includes("createLocalGateway")));
    } else {
      assert.equal(result.global.totalRequests, mode === "stats-disabled" ? 0 : 1);
      assert.equal(result.models.length, mode === "stats-disabled" ? 0 : 1);
      if (mode === "syntax-invalid") assert.equal(result.models[0].totalTokens, 8);
    }
    results.push({ mode, ...result, stderr: stderr.trim() });
  }
  console.log(JSON.stringify({ pid: process.pid, root, results,
    scope: "in-process Gateway bootstrap with native model registry and synthetic stats journal; fetch sentinel, no server/client, provider, prompt, crash, or deployment" }, null, 2));
} finally { await rm(root, { recursive: true, force: true }); }
