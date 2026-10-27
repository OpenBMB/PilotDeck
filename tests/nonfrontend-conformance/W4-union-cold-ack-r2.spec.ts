import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const output = process.env.W4_ARTIFACT_ROOT!;
assert.ok(output);
test("W4-U01 r2 supported queued-input recovery consumes original FIFO once", { timeout: 45000 }, async () => {
  const scene = join(output, "child-r2"); await mkdir(scene);
  const root = scene;
  const child = spawn(process.execPath, ["--import", "tsx", "tests/nonfrontend-conformance/W4-union-cold-ack-20261026-worker.ts", "child-write", root],
    { env: { ...process.env, NODE_OPTIONS: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
  const first = await new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  assert.equal(first, 0, stderr);
  await writeFile(join(scene, "child-write.process.json"), JSON.stringify({ exit: first, signal: null, forcedExit: false }));
  const cold = spawn(process.execPath, ["--import", "tsx", "tests/nonfrontend-conformance/W4-union-cold-ack-20261026-worker.ts", "child-cold", root],
    { env: { ...process.env, NODE_OPTIONS: "", W4_SUPPORTED_RECOVERY: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  let coldOut = "", coldErr = "";
  cold.stdout.on("data", chunk => { coldOut += chunk; }); cold.stderr.on("data", chunk => { coldErr += chunk; });
  const second = await new Promise<number | null>((resolve, reject) => { cold.once("error", reject); cold.once("close", resolve); });
  assert.equal(second, 0, `${coldOut}\n${coldErr}`);
  await writeFile(join(scene, "child-cold.stdout.log"), coldOut);
  await writeFile(join(scene, "child-cold.stderr.log"), coldErr);
  await writeFile(join(scene, "child-cold.process.json"), JSON.stringify({ exit: second, signal: null, forcedExit: false }));
  const result = JSON.parse(coldOut.trim().split("\n").at(-1)!);
  assert.equal(result.supportedInterface, "recoverQueuedInput");
  assert.equal(result.consumptionVerified, true);
  assert.equal(result.parentRuns, 1);
  assert.equal(result.coldChildExecutions, 0);
  assert.equal(result.secondColdPending, 0);
});
