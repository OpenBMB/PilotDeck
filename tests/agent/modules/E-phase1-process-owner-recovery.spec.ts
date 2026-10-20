import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

type Facts = { pid: number; phase: string; state: string; error?: string; transcriptPath?: string; methods?: string[];
  starts?: number; executions?: number; modelSends?: number; entries?: unknown[] };

async function worker(root: string, phase: string, state: string): Promise<Facts> {
  const child = fork(new URL("./fixtures/E-phase1-operation-owner-worker.ts", import.meta.url), [root, phase, state], {
    execArgv: ["--import", "tsx"], stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  let stderr = "";
  let facts: Facts | undefined;
  child.stderr?.on("data", chunk => { stderr += String(chunk); });
  child.on("message", message => { facts = message as Facts; });
  const exited = new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error(`${phase}/${state}: ${code}/${signal}: ${JSON.stringify(facts)} ${stderr}`)));
  });
  const timer = setTimeout(() => child.kill("SIGTERM"), 10_000);
  try { await exited; } finally { clearTimeout(timer); }
  assert.ok(facts, "worker reports original facts before normal exit");
  assert.equal(facts.error, undefined);
  assert.equal(facts.pid, child.pid);
  return { ...facts, exitCode: child.exitCode, signalCode: child.signalCode } as Facts;
}

for (const state of ["terminal", "result_unknown", "incomplete"]) {
  test(`P0-08 independent owner normal-close recovery ${state} queries before new TCP execute`, { timeout: 25_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-process-owner-recovery-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const original = await worker(root, "write", state);
    const before = await readFile(original.transcriptPath!, "utf8");
    const successor = await worker(root, "recover", state);
    assert.notEqual(original.pid, successor.pid);
    assert.notEqual(original.pid, process.pid);
    assert.notEqual(successor.pid, process.pid);
    assert.deepEqual(successor.methods, ["hello", "capabilities", "hello", "capabilities"]);
    assert.deepEqual([successor.starts, successor.executions, successor.modelSends], [0, 0, 0]);
    assert.deepEqual(successor.entries, original.entries);
    assert.equal(await readFile(original.transcriptPath!, "utf8"), before);
    const directory = new URL("../../../docs/plan/phase-1/E-artifacts/process-owner-recovery/", import.meta.url);
    await mkdir(directory, { recursive: true });
    await writeFile(new URL(`${state}.json`, directory), JSON.stringify({ boundary: "independent worker normal close then native owner restore and new localhost TCP server; no crash or remote provider", original, successor }, null, 2));
  });
}
