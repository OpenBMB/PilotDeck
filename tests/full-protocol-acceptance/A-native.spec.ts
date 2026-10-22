import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

async function worker(mode: string, root: string): Promise<any> {
  const child = spawn(process.execPath, ["--import", "tsx", new URL("./A-native-worker.ts", import.meta.url).pathname, mode, root],
    { stdio: ["ignore", "pipe", "pipe"], env: process.env });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", data => { stdout += String(data); });
  child.stderr.on("data", data => { stderr += String(data); });
  const exit = new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  const timeout = setTimeout(() => child.kill("SIGKILL"), 15000);
  try {
    assert.equal(await exit, 0, `${mode}\n${stderr}\n${stdout}`);
    const result = stdout.split("\n").find(line => line.startsWith("A_RESULT "));
    assert.ok(result, `${mode} produced no result`);
    return JSON.parse(result.slice("A_RESULT ".length));
  } finally { clearTimeout(timeout); }
}

test("A-R2-01 independent process recovers only missing commit suffix and queries original facts without writes", { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-commit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const lost = await worker("commit-lose-ack", root);
  const recovered = await worker("commit-recover", root);
  const query = await worker("query", root);
  assert.equal(new Set([lost.pid, recovered.pid, query.pid]).size, 3);
  assert.equal(lost.durableCount, 1);
  assert.equal(lost.projectedSequence, 0);
  assert.equal(recovered.receiptId, lost.receiptId);
  assert.equal(recovered.entries.length, 2);
  assert.equal(recovered.projectedSequence, 2);
  assert.equal(recovered.saves, 1);
  assert.equal(query.commits.records.length, 2);
  assert.equal(query.first.records[0].producerSequence, 1);
  assert.equal(query.second.records[0].producerSequence, 2);
  assert.equal(await readFile(lost.path, "utf8"), query.body);
});

test("A-R2-02 replacement startup in a new process restores original bytes from the original journal", { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-replacement-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const prepared = await worker("replacement-prepare", root);
  const recovered = await worker("replacement-recover", root);
  assert.notEqual(prepared.pid, recovered.pid);
  assert.equal(recovered.result.rolledBack, 1);
  assert.deepEqual(recovered.result.failures, []);
  assert.equal(await readFile(prepared.path, "utf8"), prepared.original);
  assert.equal(recovered.entries[0].metadata.title, "retained original");
  const repeated = await worker("replacement-recover", root);
  assert.equal(repeated.result.rolledBack, 0);
  assert.equal(await readFile(prepared.path, "utf8"), prepared.original);
});

test("A-R2-03 published fork has a cold original operation query and independently writable target", { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-fork-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const published = await worker("fork-publish", root);
  const cold = await worker("fork-query", root);
  assert.notEqual(published.pid, cold.pid);
  assert.equal(cold.state.status, "completed");
  assert.equal(cold.state.result.newSessionKey, "target");
  assert.equal(await readFile(published.path, "utf8"), cold.sourceBody);
  assert.equal(published.fork.recovery.world.status, "unavailable");
});

test("A-R2-04 file backup transcript replay restores bytes after the creating process exits", { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-file-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const saved = await worker("file-save", root);
  assert.equal(await readFile(saved.file, "utf8"), "new bytes");
  const cold = await worker("file-restore", root);
  assert.notEqual(saved.pid, cold.pid);
  assert.equal(cold.bytes, "original bytes");
  assert.deepEqual(cold.result.missing, []);
  assert.deepEqual(cold.result.conflicts, []);
  assert.deepEqual(cold.changes.records.map((record: any) => record.data.entityChange.phase), ["started", "confirmed"]);
});

test("A-R2-26 a different process hydrates the original checkpoint plus tail and rebuilds a mismatched anchor", { timeout: 60000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-cache-tail-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const seed = await worker("cache-seed", root);
  const savedCheckpoint = await readFile(seed.checkpointPath, "utf8");
  const tail = await worker("cache-tail", root);
  const body = await readFile(seed.path, "utf8");
  await writeFile(seed.checkpointPath, savedCheckpoint);
  const cold = await worker("cache-cold", root);
  assert.equal(new Set([seed.pid, tail.pid, cold.pid]).size, 3);
  assert.equal(JSON.parse(cold.checkpoint).anchor.entryId, JSON.parse(savedCheckpoint).anchor.entryId);
  assert.equal(cold.snapshot.asOfSequence, 2);
  assert.deepEqual(cold.snapshot, tail.snapshot);
  assert.equal(await readFile(seed.path, "utf8"), body);
  const mismatch = JSON.parse(savedCheckpoint);
  mismatch.anchor.entryId = "not-the-original-anchor";
  await writeFile(seed.checkpointPath, JSON.stringify(mismatch));
  const rebuilt = await worker("cache-cold", root);
  assert.notEqual(rebuilt.pid, cold.pid);
  assert.deepEqual(rebuilt.snapshot, tail.snapshot);
  assert.equal(await readFile(seed.path, "utf8"), body);
});
