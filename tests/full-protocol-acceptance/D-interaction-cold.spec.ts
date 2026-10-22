import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

test("D-C12/C14 question and permission cold public source preserves original IDs and durable facts without replay", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-interaction-cold-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const worker = fileURLToPath(new URL("./D-interaction-worker.ts", import.meta.url));
  const run = async (mode: string) => {
    const result = await promisify(execFile)(process.execPath, ["--import", import.meta.resolve("tsx"), worker, mode, root],
      { env: { ...process.env, NODE_OPTIONS: "" }, timeout: 15000 });
    const line = result.stdout.split("\n").find(value => value.startsWith("D_INTERACTION_RESULT "));
    assert.ok(line, result.stdout + result.stderr);
    return JSON.parse(line.slice("D_INTERACTION_RESULT ".length));
  };
  const saved = await run("save");
  const cold = await run("cold");
  assert.notEqual(saved.pid, cold.pid);
  assert.deepEqual(cold.eventIds, saved.eventIds);
  t.diagnostic(JSON.stringify({ saved, cold, source: "original Transcript -> createSessionEntitySource -> authorized createEntityQuery" }));
});
