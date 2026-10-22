import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

export const candidateRoot = fileURLToPath(new URL("../../", import.meta.url));
const version = candidateRoot.match(/pilotdeck-full-protocol-acceptance-20261022\/E\/candidate-(\d{2})\/$/)?.[1];
export const candidateId = version ? `full-protocol-20261022-E-candidate-${version}` : "unbound";

export function assertCandidate(): void {
  assert.equal(resolve(process.cwd()), resolve(candidateRoot));
  assert.notEqual(candidateId, "unbound", "test must execute inside a published E candidate");
  const metadata = JSON.parse(readFileSync(resolve(candidateRoot, `../candidate-${version}-version.json`), "utf8"));
  assert.equal(metadata.candidateId, candidateId);
  if (process.env.B_EXPECT_CANDIDATE) assert.equal(candidateId, process.env.B_EXPECT_CANDIDATE);
}

export function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

export async function eventually(check: () => boolean | Promise<boolean>, label: string, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail(`Timed out: ${label}`);
}

export function worker(mode: string, root: string): {
  child: ChildProcess;
  done: Promise<{ code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string }>;
  ready: Promise<Record<string, unknown>>;
  stop(signal?: NodeJS.Signals): Promise<void>;
} {
  assertCandidate();
  const child = spawn(process.execPath, ["--import", "tsx", fileURLToPath(new URL("B-restart-worker.ts", import.meta.url)), mode, root],
    { cwd: candidateRoot, env: { ...process.env, NODE_OPTIONS: undefined }, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", settled = false;
  const ready = deferred<Record<string, unknown>>();
  child.stdout!.on("data", chunk => {
    stdout += String(chunk);
    const line = stdout.split("\n").find(line => line.startsWith("B_READY "));
    if (line) ready.resolve(JSON.parse(line.slice(8)));
  });
  child.stderr!.on("data", chunk => { stderr += String(chunk); });
  const done = new Promise<{ code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string }>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => { settled = true; resolve({ code, signal, stdout, stderr }); });
  });
  const deadline = setTimeout(() => { if (!settled) child.kill("SIGKILL"); }, 15000);
  void done.finally(() => clearTimeout(deadline));
  return { child, done, ready: Promise.race([ready.promise, done.then(result => {
    if (!stdout.includes("B_READY ")) throw new Error(`Worker ${mode} exited before ready: ${JSON.stringify(result)}`);
    return ready.promise;
  })]), async stop(signal = "SIGKILL") {
    if (!settled) child.kill(signal);
    await done;
  } };
}
