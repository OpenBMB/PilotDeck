import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

test("real archived host saves current-sidecar legacy events once and a new process reads original Transcript", { timeout: 30000 }, async t => {
  const base = process.env.A_M1_ARTIFACT_ROOT; assert.ok(base);
  await mkdir(base, { recursive: true }); const root = await mkdtemp(join(base, "A-M1-lantay-persistence-"));
  const evidence: unknown[] = []; const pids: number[] = [];
  t.after(async () => { await writeFile(join(root, "process-evidence.json"), JSON.stringify(evidence, null, 2)); t.diagnostic(`retained ${root}`); });
  for (const mode of ["write", "read"]) {
    const child: ChildProcess = fork(new URL("./A-M1-lantay-persistence-worker.ts", import.meta.url), [root, mode], {
      execArgv: ["--import", "tsx"], stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    let stdout = "", stderr = ""; const messages: any[] = [];
    const exit = new Promise<void>((resolve, reject) => {
      child.once("error", reject); child.once("exit", (code, signal) => {
        evidence.push({ mode, pid: child.pid, code, signal, messages });
        if (code === 0 && signal === null) resolve(); else reject(new Error(`${mode} ${code}/${signal}: ${stderr}`));
      });
    });
    child.stdout?.on("data", value => { stdout += String(value); }); child.stderr?.on("data", value => { stderr += String(value); });
    child.on("message", message => messages.push(message));
    const stop = () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); };
    t.signal.addEventListener("abort", stop, { once: true });
    try { await exit; } finally { t.signal.removeEventListener("abort", stop); stop();
      await writeFile(join(root, `${mode}.stdout.log`), stdout); await writeFile(join(root, `${mode}.stderr.log`), stderr); }
    assert.ok(child.pid); pids.push(child.pid); assert.equal(messages.length, 1); assert.equal(messages[0].pid, child.pid);
  }
  assert.notEqual(pids[0], pids[1]);
});
