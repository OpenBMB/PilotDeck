import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = await mkdtemp(join(tmpdir(), "c-stats-project-scope-"));
const projects = [join(root, "project-a"), join(root, "project-b")];
const sessions = ["c-synthetic-project-a", "c-synthetic-project-b"];
const source = `
  const [home,projects,sessions]=process.argv.slice(1);
  const roots=JSON.parse(projects),ids=JSON.parse(sessions);
  let fetchCalls=0;
  globalThis.fetch=()=>{fetchCalls++;throw Error("Unexpected fetch in scope probe");};
  const {createLocalGateway}=await import("./src/cli/createLocalGateway.ts");
  const local=createLocalGateway({projectRoot:roots[0],pilotHome:home,env:{...process.env},builtinPlugins:[],
    sessionTitleProviderFactory:()=>({providerId:"c-no-title",generate:async()=>null})});
  try {
    const results=[];
    for(const projectKey of roots){
      const queries=[];
      for(const sessionKey of [undefined,...ids,"c-synthetic-missing"]){
        const input={projectKey,...(sessionKey?{sessionKey}:{})};
        queries.push({input,usage:await local.gateway.usageSnapshot(input),
          models:await local.gateway.modelUsageSnapshot(input)});
      }
      results.push({projectKey,queries});
    }
    console.log(JSON.stringify({kind:"scope-result",pid:process.pid,fetchCalls,results}));
  } finally {await local.dispose();}
`;
try {
  await mkdir(join(root, "router"));
  for (const project of projects) await mkdir(project);
  const records = projects.map((projectPath, index) => {
    const factor = index === 0 ? 1 : 10;
    return { sessionId: sessions[index], projectPath, invocationId: `c-synthetic:${index}`, attemptId: `c-synthetic:${index}`,
      status: "completed", usageSource: "provider", scenarioType: "explicit", resolvedFrom: "explicit",
      provider: "audit", model: "fixture", role: "main",
      usage: { inputTokens: 5 * factor, outputTokens: 3 * factor, totalTokens: 8 * factor },
      startedAt: new Date().toISOString(), endedAt: new Date().toISOString(),
      cost: { input: 0, output: 0, cacheRead: 0, total: 0 }, costSource: "configured_price", baselineCost: 0 };
  });
  const journal = records.map(record => JSON.stringify(record) + "\n").join("");
  const path = join(root, "router", "stats.jsonl");
  await writeFile(path, journal);
  await writeFile(join(root, "pilotdeck.yaml"), ["schemaVersion: 1", "agent:", "  model: audit/fixture",
    "router:", "  enabled: true", "  stats:", "    enabled: true", "model:", "  providers:", "    audit:",
    "      protocol: openai", "      url: http://127.0.0.1:1/v1", "      apiKey: not-used",
    "      models:", "        fixture: {}", ""].join("\n"));
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
    root, JSON.stringify(projects), JSON.stringify(sessions)],
  { cwd: process.cwd(), env: { ...process.env, PILOT_HOME: root }, stdio: ["ignore", "pipe", "pipe"] });
  const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
  let code;
  try { code = await exit; } finally { clearTimeout(timer); }
  assert.equal(code, 0, JSON.stringify({ stdout, stderr }));
  const lines = stdout.split("\n").filter(line => line.startsWith('{"kind":"scope-result"'));
  assert.equal(lines.length, 1, stdout);
  const result = JSON.parse(lines[0]);
  assert.equal(result.fetchCalls, 0);
  assert.equal(result.results.length, 2);
  for (const project of result.results) {
    assert.equal(project.queries.length, 4);
    for (const [index, query] of project.queries.entries()) {
      const sessionExists = index === 1 || index === 2;
      const expectedTokens = index === 1 ? 8 : index === 2 ? 80 : 88;
      assert.equal(query.usage.scope, sessionExists ? "session" : "project");
      assert.equal(query.models.scope, query.usage.scope);
      assert.equal(query.usage.aggregate.totalInputTokens + query.usage.aggregate.totalOutputTokens, expectedTokens);
      assert.equal(query.usage.aggregate.totalRequests, sessionExists ? 1 : 2);
      assert.equal(query.models.models.length, index === 3 ? 0 : 1);
      if (index !== 3) assert.equal(query.models.models[0].totalTokens, expectedTokens);
    }
  }
  assert.deepEqual(result.results[0].queries.map(({ usage, models }) => ({ usage, models })),
    result.results[1].queries.map(({ usage, models }) => ({ usage, models })));
  assert.equal(await readFile(path, "utf8"), journal);
  console.log(JSON.stringify({ pid: process.pid, childPid: result.pid, root, fetchCalls: result.fetchCalls,
    results: result.results.map(project => ({ projectKey: project.projectKey, queries: project.queries.map(query => ({
      sessionKey: query.input.sessionKey ?? null, usageScope: query.usage.scope, modelScope: query.models.scope,
      requests: query.usage.aggregate.totalRequests,
      tokens: query.usage.aggregate.totalInputTokens + query.usage.aggregate.totalOutputTokens,
      modelTokens: query.models.models[0]?.totalTokens ?? null,
    })) })), fileUnchanged: true,
    scope: "synthetic projectPath-tagged journal and public in-process queries; no model, WS/SDK, tenancy or deployment acceptance" }, null, 2));
} finally { await rm(root, { recursive: true, force: true }); }
