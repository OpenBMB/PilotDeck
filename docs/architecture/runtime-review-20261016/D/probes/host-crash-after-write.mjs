import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const run = process.env.D_HOST_CRASH_RUN ?? "host-crash-after-native-write";
assert(/^[a-z0-9-]+$/.test(run));
const output = resolve(here, "../artifacts", run);
const hostRun = run + "-host";
assert(!existsSync(output) && !existsSync(resolve(output, "../", hostRun)));
await mkdir(output);
const env = {...process.env, D_PERMISSION_RUN: hostRun, D_PERMISSION_TRANSPORT: "stdio",
  D_PERMISSION_BUILTIN_WRITE: "1", D_PERMISSION_CASE: "allow", D_PERMISSION_TRACE: "1",
  D_PERMISSION_SESSION_WORLD_MODE: "workspace-write", D_PERMISSION_HOST_CRASH_BARRIER: "1"};
delete env.NODE_OPTIONS;
delete env.D_PERMISSION_SESSION_WRITE_FAULT;
const child = spawn(process.execPath, ["--import", "tsx", resolve(here, "gateway-permission-observation.mjs")],
  {cwd: root, env, stdio: ["ignore", "pipe", "pipe", "ipc"]});
const exit = new Promise((resolveExit, reject) => {
  child.once("error", reject);
  child.once("exit", (code, signal) => resolveExit({code, signal}));
});
let stdout = "";
let stderr = "";
child.stdout.on("data", data => {stdout += data;});
child.stderr.on("data", data => {stderr += data;});
const alive = pid => {
  try {process.kill(pid, 0); return true;}
  catch (error) {if (error.code === "ESRCH") return false; throw error;}
};
const observations = [];
const sample = (stage, pid) => {const value = {stage, pid, alive: alive(pid), time: new Date().toISOString()}; observations.push(value); return value;};
async function waitGone(pid, milliseconds, stage) {
  const deadline = Date.now() + milliseconds;
  while (alive(pid) && Date.now() < deadline) await new Promise(resolveWait => setTimeout(resolveWait, 50));
  return sample(stage, pid);
}
let barrier;
let sidecarPid;
let status;
let failure;
const cleanupSignals = [];
try {
  let timer;
  try {
    barrier = await Promise.race([
      new Promise(resolveMessage => child.once("message", resolveMessage)),
      exit.then(value => {throw new Error("Host exited before barrier: " + JSON.stringify(value));}),
      new Promise((_, reject) => {timer = setTimeout(() => reject(new Error("Post-write barrier timeout")), 25000);}),
    ]);
  } finally {clearTimeout(timer);}
  assert.equal(barrier.kind, "D-host-post-write-barrier");
  assert.equal(barrier.hostPid, child.pid);
  assert.equal(await readFile(barrier.entry.path, "utf8"), "D builtin write effect\n");
  const caseRoot = resolve(here, "../artifacts", hostRun, "allow");
  const lifecycle = JSON.parse(await readFile(resolve(caseRoot, "stdio-lifecycle.json"), "utf8"));
  sidecarPid = lifecycle.pid;
  assert.equal(lifecycle.ppid, child.pid);
  assert.equal(sample("before-host-kill", child.pid).alive, true);
  assert.equal(sample("before-host-kill", sidecarPid).alive, true);
  await writeFile(resolve(output, "barrier.json"), JSON.stringify(barrier, null, 2) + "\n");
  assert.equal(child.kill("SIGKILL"), true);
  status = await exit;
  assert.equal(status.signal, "SIGKILL");
  assert.equal(sample("after-host-exit", child.pid).alive, false);
  await waitGone(sidecarPid, 5000, "after-host-exit-5s");
} catch (error) {failure = error.stack;}
finally {
  if (alive(child.pid)) {cleanupSignals.push({pid: child.pid, signal: "SIGKILL"}); child.kill("SIGKILL");}
  status ??= await exit;
  if (!sidecarPid) {
    const path = resolve(here, "../artifacts", hostRun, "allow/stdio-lifecycle.json");
    if (existsSync(path)) sidecarPid = JSON.parse(await readFile(path, "utf8")).pid;
  }
  if (sidecarPid && alive(sidecarPid)) {
    cleanupSignals.push({pid: sidecarPid, signal: "SIGTERM"}); process.kill(sidecarPid, "SIGTERM");
    if ((await waitGone(sidecarPid, 5000, "after-cleanup-SIGTERM")).alive) {
      cleanupSignals.push({pid: sidecarPid, signal: "SIGKILL"}); process.kill(sidecarPid, "SIGKILL");
      await waitGone(sidecarPid, 5000, "after-cleanup-SIGKILL");
    }
  }
  await writeFile(resolve(output, "host.stdout.log"), stdout);
  await writeFile(resolve(output, "host.stderr.log"), stderr);
  const report = {node: process.version, platform: process.platform, supervisorPid: process.pid,
    hostPid: child.pid, hostRun, status, sidecarPid, observations, cleanupSignals, failure,
    method: "Actual Gateway Host SIGKILL after native fs.writeText and readback, before builtin completion; audit session provider barrier and deterministic model"};
  await writeFile(resolve(output, "supervisor.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
assert.equal(failure, undefined);
assert(!alive(child.pid));
assert(!alive(sidecarPid));
