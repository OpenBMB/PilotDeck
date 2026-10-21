import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { queryRuntimeTrace } from "../../../src/agent/runtime/observation/TraceStore.js";

test("SIGKILL leaves the original producer end missing in persisted trace queries", {
  timeout: 15_000, skip: process.platform === "win32" ? "Requires POSIX SIGKILL" : false,
}, async t => {
  const output = process.env.PILOTDECK_B_SIGKILL_OUTPUT;
  const root = output ? resolve(output) : await mkdtemp(join(tmpdir(), "B-phase2-sigkill-"));
  await mkdir(root, { recursive: true });
  if (!output) t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "workspace", sessionId: "session", turnId: "turn" };
  const worker = `
    import { RuntimeObservation } from ${JSON.stringify(new URL("../../../src/agent/runtime/observation/RuntimeObservation.ts", import.meta.url).href)};
    import { JsonlRuntimeTraceSink } from ${JSON.stringify(new URL("../../../src/agent/runtime/observation/TraceStore.ts", import.meta.url).href)};
    const scope = ${JSON.stringify(scope)};
    const sink = new JsonlRuntimeTraceSink({ root: process.argv[1] }, scope, "snapshot");
    const observation = new RuntimeObservation(scope, sink);
    const release = observation.retainProducer();
    try {
      observation.record("diagnostic", "worker.checkpoint");
      await observation.flush();
      process.send({ path: sink.path });
      await new Promise(() => { setInterval(() => {}, 1000); });
    } finally {
      observation.record("diagnostic", "worker.finally");
      release();
      await observation.flush();
    }
  `;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", worker, root], {
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  let stderr = "";
  child.stderr?.on("data", chunk => { stderr += chunk; });
  const exited = once(child, "exit");
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await exited;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ready = await Promise.race([
    once(child, "message").then(([value]) => value as { path: string }),
    exited.then(value => { throw new Error(`Worker exited before checkpoint: ${JSON.stringify(value)} ${stderr}`); }),
    new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error(`Worker checkpoint timed out: ${stderr}`)), 5000); }),
  ]).finally(() => clearTimeout(timer));
  const before = await readFile(ready.path, "utf8");
  const rows = before.trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(rows.map(row => row.record.name), ["producer.started", "worker.checkpoint"]);
  const producerId = rows[0].record.producerId as string;
  assert.ok(child.kill("SIGKILL"));
  const [code, signal] = await exited;
  assert.equal(code, null);
  assert.equal(signal, "SIGKILL");
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.completeness, "incomplete");
  assert.equal(query.reconstructable, false);
  assert.ok(query.reasons.includes(`producer_end_missing:${producerId}`));
  assert.deepEqual(query.records.map(record => record.name), ["producer.started", "worker.checkpoint"]);
  assert.deepEqual(query.records.map(record => record.producerSequence), [1, 2]);
  assert.ok(query.records.every(record => record.producerId === producerId));
  assert.deepEqual(await queryRuntimeTrace({ root }, scope), query);
  assert.equal(await readFile(ready.path, "utf8"), before, "queries must not synthesize an end or repair history");
  if (output) await writeFile(join(root, "acceptance.json"), JSON.stringify({
    pid: child.pid, code, signal, scope, producerId, query, stderr,
    boundary: "local producer SIGKILL after flush; no business or remote crash recovery",
  }, null, 2));
});
