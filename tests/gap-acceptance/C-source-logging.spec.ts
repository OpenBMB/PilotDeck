import assert from "node:assert/strict";
import test from "node:test";
import { createModelStatsEntitySource } from "../../src/router/stats/ModelStatsEntitySource.js";
import type { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";

const scope = { projectId: "source-project", sessionId: "source-session", actorId: "reader" };
const original = Object.assign(new Error("original read failure"), { code: "EIO" });
function source(kind: "read" | "parse") {
  const collector: Pick<TokenStatsCollector, "readEntityJournal"> = { readEntityJournal() {
    if (kind === "read") throw original;
    return { enabled: true, generation: "fixed-generation", lines: ["{broken"] };
  } };
  return createModelStatsEntitySource({ scope, projectRoot: "/source-project", collector });
}

for (const kind of ["read", "parse"] as const) test(`source ${kind}: exact caller log and unchanged gap, including failed stderr`, async () => {
  const saved = process.stderr.write;
  const messages: string[] = [];
  try {
    process.stderr.write = ((chunk: string | Uint8Array) => { messages.push(String(chunk)); return true; }) as typeof saved;
    const result = await source(kind).read({ scope, limit: 10 });
    assert.equal(messages.length, 1);
    const entry = JSON.parse(messages[0]!);
    assert.deepEqual(entry, { source: "pilotdeck.catch", level: kind === "read" ? "warn" : "debug",
      operation: `router.stats.entity_source.${kind}`, error: kind === "read" ? { name: "Error", code: "EIO" } : { name: "SyntaxError" } });
    assert.equal(result.completeness, kind === "read" ? "unavailable" : "incomplete");
    assert.ok(result.reasons.includes(kind === "read" ? "model_stats_journal_unavailable" : "model_stats_invalid_row"));
    assert.deepEqual(result.records, []);
    let writes = 0;
    process.stderr.write = (() => { writes++; throw new Error("sink unavailable"); }) as typeof saved;
    assert.deepEqual(await source(kind).read({ scope, limit: 10 }), result);
    assert.equal(writes, 2, "one original write and one bounded fallback; no recursion");
    assert.equal(original.code, "EIO");
    assert.equal(original.message, "original read failure");
  } finally { process.stderr.write = saved; }
});
