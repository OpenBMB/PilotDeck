import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

test("released v2026.10.20 writer history survives read-only access and failed upgrade across real processes", { timeout: 30000 }, async t => {
  const oldSource = process.env.A_M1_OLD_SOURCE; assert.ok(oldSource, "A_M1_OLD_SOURCE must name the frozen release source");
  const base = process.env.A_M1_ARTIFACT_ROOT; assert.ok(base, "A_M1_ARTIFACT_ROOT must retain evidence");
  await mkdir(base, { recursive: true }); const root = await mkdtemp(join(base, "A-M1-format-"));
  const evidence: Record<string, unknown>[] = []; const pids = new Set<number>();
  t.after(async () => { await writeFile(join(root, "process-evidence.json"), JSON.stringify(evidence, null, 2)); t.diagnostic(`retained ${root}`); });
  for (const mode of ["old-write", "new-read", "new-fail", "new-upgrade", "old-read"]) {
    const child: ChildProcess = fork(new URL("./A-M1-format-worker.ts", import.meta.url), [root, mode, oldSource], {
      execArgv: ["--import", "tsx"], stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    let stdout = "", stderr = ""; const messages: Record<string, unknown>[] = [];
    const exit = new Promise<void>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => {
        evidence.push({ mode, pid: child.pid, code, signal, messages });
        if (code === 0 && signal === null) resolve(); else reject(new Error(`${mode}: ${code}/${signal}: ${stderr}`));
      });
    });
    child.stdout?.on("data", value => { stdout += String(value); }); child.stderr?.on("data", value => { stderr += String(value); });
    child.on("message", value => messages.push(value as Record<string, unknown>));
    const stop = () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); };
    t.signal.addEventListener("abort", stop, { once: true });
    try { await exit; }
    finally {
      t.signal.removeEventListener("abort", stop); stop();
      await writeFile(join(root, `${mode}.stdout.log`), stdout); await writeFile(join(root, `${mode}.stderr.log`), stderr);
    }
    assert.equal(messages.length, 1); assert.equal(messages[0].pid, child.pid);
    assert.ok(child.pid); assert.equal(pids.has(child.pid), false); pids.add(child.pid);
  }
  assert.equal(pids.size, 5);
});
