import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";

test("W2-STATS-01 query results cannot alter owner-held aggregates or records", async () => {
  const root = await mkdtemp(join(tmpdir(), "W2-stats-query-"));
  const stats = new TokenStatsCollector({ enabled: true, filePath: join(root, "stats.json") });
  try {
    stats.observe({ sessionId: "s", turnId: "t", provider: "p", model: "m", scenarioType: "default",
      resolvedFrom: "scenario", usage: { inputTokens: 2, outputTokens: 1, totalTokens: 3 },
      usageSource: "provider", costSource: "unknown", startedAt: "2026-10-22T00:00:00Z", endedAt: "2026-10-22T00:00:01Z" });
    const before = { session: structuredClone(stats.sessionSnapshot("s")), hourly: structuredClone(stats.hourlySnapshots()),
      recent: structuredClone(stats.recent()) };
    const disk = await readFile(join(root, "stats.jsonl"), "utf8");
    try { stats.sessionSnapshot("s")!.aggregate.totalRequests = 999; } catch { /* Frozen is valid. */ }
    try { stats.hourlySnapshots()[0]!.totalRequests = 999; } catch { /* Frozen is valid. */ }
    try { stats.recent()[0]!.usage.inputTokens = 999; } catch { /* Frozen is valid. */ }
    assert.equal(await readFile(join(root, "stats.jsonl"), "utf8"), disk);
    assert.deepEqual({ session: stats.sessionSnapshot("s"), hourly: stats.hourlySnapshots(), recent: stats.recent() }, before);
  } finally {
    stats.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
