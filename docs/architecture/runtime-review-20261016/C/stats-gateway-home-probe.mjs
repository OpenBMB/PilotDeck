import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-stats-gateway-home-"));
const homes = [join(root, "process-home"), join(root, "option-home")];
const sessionId = "c-synthetic-home-session";
const source = `
  const [optionHome,sessionId]=process.argv.slice(1);
  let networkCalls=0;
  globalThis.fetch=()=>{networkCalls++;throw Error("Unexpected fetch in home probe");};
  const {createLocalGateway}=await import("./src/cli/createLocalGateway.ts");
  const local=createLocalGateway({projectRoot:optionHome,pilotHome:optionHome,
    env:{...process.env},builtinPlugins:[],
    sessionTitleProviderFactory:()=>({providerId:"c-no-title",generate:async()=>null})});
  try {
    const session=await local.gateway.usageSnapshot({projectKey:optionHome,sessionKey:sessionId});
    const models=await local.gateway.modelUsageSnapshot({projectKey:optionHome,sessionKey:sessionId});
    const project=await local.gateway.usageSnapshot({projectKey:optionHome});
    console.log(JSON.stringify({kind:"home-result",pid:process.pid,processHome:process.env.PILOT_HOME,
      optionHome,session,models,project,networkCalls}));
  } finally {await local.dispose();}
`;

try {
  const originals = [];
  for (const [index, home] of homes.entries()) {
    await mkdir(join(home, "router"), { recursive: true });
    const factor = index === 0 ? 1 : 10;
    const record = { sessionId, invocationId: `c-synthetic-home:${index}`, attemptId: `c-synthetic-home:${index}`,
      status: "completed", usageSource: "provider", scenarioType: "explicit", resolvedFrom: "explicit",
      provider: "audit", model: "fixture", role: "main",
      usage: { inputTokens: 5 * factor, outputTokens: 3 * factor, totalTokens: 8 * factor },
      startedAt: new Date().toISOString(), endedAt: new Date().toISOString(),
      cost: { input: 0, output: 0, cacheRead: 0, total: 0 }, costSource: "configured_price", baselineCost: 0 };
    const journal = JSON.stringify(record) + "\n";
    originals.push(journal);
    await writeFile(join(home, "router", "stats.jsonl"), journal);
    await writeFile(join(home, "pilotdeck.yaml"), ["schemaVersion: 1", "agent:", "  model: audit/fixture",
      "router:", "  enabled: true", "  stats:", "    enabled: true", "model:", "  providers:", "    audit:",
      "      protocol: openai", "      url: http://127.0.0.1:1/v1", "      apiKey: not-used",
      "      models:", "        fixture: {}", ""].join("\n"));
  }
  const results = [];
  for (const [index, processHome] of homes.entries()) {
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, homes[1], sessionId],
      { cwd: process.cwd(), env: { ...process.env, PILOT_HOME: processHome }, stdio: ["ignore", "pipe", "pipe"] });
    const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    let output = "", error = "";
    child.stdout.on("data", chunk => { output += String(chunk); });
    child.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    let code;
    try { code = await exit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, JSON.stringify({ output, error }));
    const lines = output.split("\n").filter(line => line.startsWith('{"kind":"home-result"'));
    assert.equal(lines.length, 1, output);
    const result = JSON.parse(lines[0]);
    const factor = index === 0 ? 1 : 10;
    assert.equal(result.networkCalls, 0);
    assert.equal(result.session.scope, "session");
    assert.equal(result.session.sessionId, sessionId);
    assert.equal(result.session.aggregate.totalInputTokens, 5 * factor);
    assert.equal(result.session.aggregate.totalOutputTokens, 3 * factor);
    assert.equal(result.session.requests.length, 1);
    assert.equal(result.models.scope, "session");
    assert.equal(result.models.models[0].totalTokens, 8 * factor);
    assert.equal(result.project.scope, "project");
    assert.deepEqual(result.project.aggregate, result.session.aggregate);
    for (const [homeIndex, home] of homes.entries()) {
      assert.equal(await readFile(join(home, "router", "stats.jsonl"), "utf8"), originals[homeIndex]);
    }
    results.push({ pid: result.pid, processHome, optionHome: homes[1], networkCalls: result.networkCalls,
      sessionScope: result.session.scope, projectScope: result.project.scope,
      inputTokens: result.session.aggregate.totalInputTokens, outputTokens: result.session.aggregate.totalOutputTokens,
      modelTokens: result.models.models[0].totalTokens, filesUnchanged: true });
  }
  console.log(JSON.stringify({ pid: process.pid, root, results,
    scope: "two synthetic journals and public in-process Gateway usage methods; no server, SDK, model, tenant isolation, or deployment acceptance" }, null, 2));
} finally { await rm(root, { recursive: true, force: true }); }
