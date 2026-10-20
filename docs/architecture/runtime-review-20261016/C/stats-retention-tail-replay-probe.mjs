import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Persisted projections from session5348/chunk51ea89; this probe sends no model requests.
const identities = [
  ["2dc51633-a769-41db-b184-63c0de294e2f", "2026-10-18T09:18:35.024Z", "2026-10-18T09:18:40.248Z"],
  ["cc23b08e-497c-4116-8c0e-79c19c137216", "2026-10-18T09:18:40.253Z", "2026-10-18T09:18:40.557Z"],
  ["8c114a9d-db8b-4814-9075-24f0aec37a11", "2026-10-18T09:18:40.558Z", "2026-10-18T09:18:40.900Z"],
];
const records = identities.map(([attemptId, startedAt, endedAt], index) => ({
  sessionId: "c-router-settlement-session", turnId: `turn-${index + 1}`,
  invocationId: `c-router-settlement:model:1:${index + 1}`, attemptId,
  status: "completed", usageSource: "provider", scenarioType: "explicit", resolvedFrom: "explicit",
  provider: "audit", model: "Qwen3.5-27B", role: "main",
  usage: { inputTokens: 23, outputTokens: 8, totalTokens: 31 }, startedAt, endedAt,
  cost: { input: 0.0000115, output: 0.000012, cacheRead: 0, total: 0.000023500000000000002 },
  costSource: "built_in_estimate", baselineCost: 0.000023500000000000002,
}));
const partial = '{"sessionId":"c-audit-incomplete-tail",';
const journal = records.map((record, index) => (index === 1 ? partial : "") + JSON.stringify(record) + "\n").join("");
const root = await mkdtemp(join(tmpdir(), "c-stats-retention-tail-"));
const retentionMs = 24 * 60 * 60 * 1000;
assert.ok(records.every(record => Date.parse(record.endedAt) >= Date.now() - retentionMs),
  "Archived real records have expired; do not silently relabel their timestamps");
const expected = [records[0], records[2]];
const source = `
  import { readFile } from "node:fs/promises";
  import { TokenStatsCollector } from "./src/router/stats/TokenStatsCollector.ts";
  const [config, sessionId, journal] = process.argv.slice(1);
  const before = await readFile(journal, "utf8");
  const collector = new TokenStatsCollector(JSON.parse(config));
  try {
    const global = collector.snapshot(), session = collector.sessionSnapshot(sessionId);
    const models = collector.modelUsageSnapshot(sessionId);
    console.log(JSON.stringify({pid:process.pid, global, session, models,
      before, after:await readFile(journal,"utf8")}));
  } finally { collector.dispose(); }
`;

async function coldRead(directory) {
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source,
    JSON.stringify({ enabled: true, filePath: join(directory, "stats.json"), retentionMs }),
    records[0].sessionId, join(directory, "stats.jsonl")],
  { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let output = "", error = "";
  child.stdout.on("data", chunk => { output += String(chunk); });
  child.stderr.on("data", chunk => { error += String(chunk); });
  const timeout = setTimeout(() => child.kill("SIGKILL"), 30000);
  let code;
  try { code = await exit; } finally { clearTimeout(timeout); }
  assert.equal(code, 0, error);
  const result = JSON.parse(output);
  assert.deepEqual(result.session.requestLog, expected);
  assert.deepEqual(result.session.aggregate, result.global);
  assert.equal(result.global.totalRequests, 2);
  assert.equal(result.global.totalInputTokens, 46);
  assert.equal(result.global.totalOutputTokens, 16);
  assert.equal(result.models.length, 1);
  assert.equal(result.models[0].totalTokens, 62);
  assert.ok(Math.abs(result.global.totalCost - 0.000047) < 1e-12);
  return result;
}

try {
  const results = [];
  for (const expires of [false, true]) {
    const directory = join(root, expires ? "with-expired-sentinel" : "without-expiry");
    await mkdir(directory);
    const sentinel = { ...records[0], sessionId: "c-audit-synthetic-expired",
      invocationId: "c-audit-synthetic-expired", attemptId: "c-audit-synthetic-expired",
      startedAt: "2000-01-01T00:00:00.000Z", endedAt: "2000-01-01T00:00:01.000Z" };
    const initial = (expires ? JSON.stringify(sentinel) + "\n" : "") + journal;
    const path = join(directory, "stats.jsonl");
    await writeFile(path, initial);
    const first = await coldRead(directory);
    assert.equal(first.before, initial);
    const expectedJournal = expires ? expected.map(record => JSON.stringify(record) + "\n").join("") : initial;
    assert.equal(first.after, expectedJournal);
    assert.equal(await readFile(path, "utf8"), expectedJournal);
    const second = await coldRead(directory);
    assert.equal(second.before, expectedJournal);
    assert.equal(second.after, expectedJournal);
    assert.deepEqual(second.global, first.global);
    results.push({ expires, pids: [first.pid, second.pid],
      recoveredInvocationIds: first.session.requestLog.map(record => record.invocationId),
      totalRequests: first.global.totalRequests, totalTokens: first.models[0].totalTokens,
      estimatedCost: first.global.totalCost, constructorRewroteJournal: first.before !== first.after,
      partialSurvives: first.after.includes(partial), secondColdReadUnchanged: true });
  }
  console.log(JSON.stringify({ pid: process.pid, root, retentionMs, results,
    scope: "archived real stats projections plus explicit synthetic expired sentinel; no provider, raw sink, Gateway, crash, or old settlement restore" }, null, 2));
} finally {
  await rm(root, { recursive: true, force: true });
}
