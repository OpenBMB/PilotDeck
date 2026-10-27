import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const output = process.env.W4_ARTIFACT_ROOT!;
assert.ok(output);
async function worker(scene: string, phase: string, fault = "") {
  const args = ["--import", "tsx", "tests/nonfrontend-conformance/W4-union-cold-ack-20261026-worker.ts", phase, scene, fault];
  const child = spawn(process.execPath, args, { env: { ...process.env, NODE_OPTIONS: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
  const result = await new Promise<{ code: number | null; signal: string | null }>((resolve, reject) => {
    child.once("error", reject); child.once("close", (code, signal) => resolve({ code, signal }));
  });
  await writeFile(join(scene, `${phase}.stdout.log`), stdout);
  await writeFile(join(scene, `${phase}.stderr.log`), stderr);
  await writeFile(join(scene, `${phase}.process.json`), JSON.stringify({ args, ...result, forcedExit: false }));
  assert.equal(result.signal, null, stderr); assert.equal(result.code, 0, `${stdout}\n${stderr}`);
}
for (const fault of ["finalize-partial", "finalize-ack"]) {
  test(`W4 exact union replacement physical ${fault} cold owner recovery`, { timeout: 30000 }, async () => {
    const scene = join(output, fault); await mkdir(scene);
    await worker(scene, "replacement-write", fault); await worker(scene, "replacement-cold");
  });
}
test("W4 exact union admitted child effect then parent-reference ACK refusal cold retained reference and recovery blocker", { timeout: 45000 }, async () => {
  const scene = join(output, "child"); await mkdir(scene);
  await worker(scene, "child-write"); await worker(scene, "child-cold");
});
