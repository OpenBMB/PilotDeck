import assert from "node:assert/strict";
import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const artifactDir = resolve(process.env.D_CGROUP_ARTIFACT_DIR);
await mkdir(artifactDir, { recursive: true });
const built = resolve(process.env.D_CGROUP_BUILT);
const entry = (await readFile("/proc/self/cgroup", "utf8")).trim();
assert.match(entry, /^0::.*\/pd-d-cgroup09-[^/]+\.service$/);
const root = join("/sys/fs/cgroup", entry.slice(3));
const supervisor = join(root, "supervisor");
const evidence = { startedAt: new Date().toISOString(), built, entry, root, pid: process.pid,
  node: process.version, cases: [], cleanupErrors: [] };
let provider, lease, longRun, directChild;
const keepAlive = setInterval(() => {}, 1000);
const environment = { PATH: "/usr/local/bin:/usr/bin:/bin" };
const counters = text => Object.fromEntries(text.trim().split("\n").filter(Boolean).map(line => {
  const [key, value] = line.split(/\s+/); return [key, Number(value)];
}));
async function snapshot(path) {
  const result = {};
  for (const name of ["cgroup.controllers", "cgroup.subtree_control", "cgroup.events", "cgroup.procs",
    "memory.max", "memory.current", "memory.events", "pids.max", "pids.current", "pids.events", "cpu.stat"]) {
    try { result[name] = await readFile(join(path, name), "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  return result;
}
async function treeSnapshot(path) {
  const result = [{ path, at: new Date().toISOString(), values: await snapshot(path) }];
  let entries;
  try { entries = await readdir(path, { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") return result; throw error; }
  for (const entry of entries) if (entry.isDirectory()) result.push(...await treeSnapshot(join(path, entry.name)));
  return result;
}
async function until(read, accept, label, timeout = 10000) {
  const deadline = Date.now() + timeout;
  while (true) {
    const value = await read();
    if (accept(value)) return value;
    assert.ok(Date.now() < deadline, label);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}
async function identity(pid) {
  try {
    const raw = await readFile(`/proc/${pid}/stat`, "utf8");
    const fields = raw.slice(raw.lastIndexOf(")") + 2).split(/\s+/);
    return { pid, starttime: fields[19], state: fields[0] };
  } catch (error) { if (error.code === "ENOENT" || error.code === "ESRCH") return null; throw error; }
}
async function exists(path) {
  try { await access(path); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; }
}
async function cleanup(label, run) {
  try { await run(); } catch (error) { evidence.cleanupErrors.push({ label, error: String(error) }); }
}
try {
  evidence.beforeDelegation = await snapshot(root);
  await mkdir(supervisor);
  await writeFile(join(supervisor, "cgroup.procs"), String(process.pid));
  await writeFile(join(root, "cgroup.subtree_control"), "+memory +pids");
  evidence.delegated = await snapshot(root);
  assert.equal(evidence.delegated["cgroup.procs"].trim(), "");
  const load = path => import(pathToFileURL(join(built, path)).href);
  const { NsjailSessionExecutionProvider } = await load("src/sandbox/nsjail/NsjailProvider.js");
  const { nextSessionExecutionBinding } = await load("src/sandbox/SessionExecutionStorage.js");
  const { acquireNsjailCgroupLease, nsjailCgroupSessionKey } = await load("src/sandbox/nsjail/NsjailCgroupLease.js");
  const sessionsRoot = join(artifactDir, "sessions");
  await mkdir(sessionsRoot);
  provider = new NsjailSessionExecutionProvider({ sessionsRoot, cgroupV2Root: root,
    rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS, executable: process.env.PILOTDECK_NSJAIL_BIN });
  const policy = { network: "deny", maxMemoryBytes: 96 * 1024 * 1024, maxPids: 6, maxCpuSeconds: 1 };
  const bindingA = await nextSessionExecutionBinding(sessionsRoot, "limits-a", policy);
  const bindingB = await nextSessionExecutionBinding(sessionsRoot, "limits-b", { network: "deny" });
  const bindingP = await nextSessionExecutionBinding(sessionsRoot, "limits-pids", policy);
  const a = await provider.createSession(bindingA);
  const b = await provider.createSession(bindingB);
  const p = await provider.createSession(bindingP);
  const key = await nsjailCgroupSessionKey(join(sessionsRoot, bindingA.sandboxKey), bindingA.sandboxKey);
  const cgroupA = join(root, `session-${key}-${bindingA.generation}`);
  evidence.binding = { bindingA, bindingB, cgroupA };
  const before = await snapshot(cgroupA);
  evidence.configured = before;
  assert.equal(Number(before["memory.max"]), policy.maxMemoryBytes);
  assert.equal(Number(before["pids.max"]), policy.maxPids);
  const run = (handle, binding, program, timeoutMs = 30000) => handle.world.codeRuntime.run({
    executable: "python3", args: ["-c", program], cwd: binding.storage.workspace,
    env: environment, timeoutMs, stdoutMaxBytes: 8192, stderrMaxBytes: 8192 });

  const memory = await run(a, bindingA, "x=bytearray(256*1024*1024)");
  const memoryAfter = await snapshot(cgroupA);
  evidence.cases.push({ name: "memory-enforcement", memory, before, after: memoryAfter });
  assert.notEqual(memory.exitCode, 0); assert.equal(memory.timedOut, false);
  assert.ok(counters(memoryAfter["memory.events"]).oom_kill > counters(before["memory.events"]).oom_kill);

  const pidsKey = await nsjailCgroupSessionKey(join(sessionsRoot, bindingP.sandboxKey), bindingP.sandboxKey);
  const cgroupP = join(root, `session-${pidsKey}-${bindingP.generation}`);
  evidence.pidsBinding = { bindingP, cgroupP };
  const pidsBefore = await snapshot(cgroupP);
  const pidsProgram = "import os,time\nchildren=[]\ntry:\n for i in range(20):\n  p=os.fork()\n  if p==0: time.sleep(2); os._exit(0)\n  children.append(p)\nexcept OSError as e: print(\"PIDS_LIMIT\",e.errno,len(children),flush=True); time.sleep(1)\nfinally:\n for p in children: os.waitpid(p,0)";
  let pidsDone = false;
  const pidsRunning = p.world.shell.execute({ command: `python3 -c '${pidsProgram}'`,
    cwd: bindingP.storage.workspace, env: environment, timeoutMs: 30000 }).finally(() => { pidsDone = true; });
  const pidsLive = [];
  while (!pidsDone) {
    const tree = await treeSnapshot(cgroupP);
    if (tree.some(value => Number(value.values["pids.current"]) > 0) && pidsLive.length < 40) pidsLive.push(tree);
    if (tree.some(value => counters(value.values["pids.events"] ?? "").max > 0)) {
      pidsLive.push(tree); break;
    }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  const pids = await pidsRunning;
  const pidsAfter = await snapshot(cgroupP);
  evidence.cases.push({ name: "pids-enforcement", command: `python3 -c '${pidsProgram}'`, pids,
    before: pidsBefore, live: pidsLive, after: pidsAfter });
  assert.equal(pids.exitCode, 0); assert.match(pids.stdout, /PIDS_LIMIT 11 /);
  assert.ok(pidsLive.flat().some(value => Number(value.values["pids.max"]) === policy.maxPids
    && Number(value.values["pids.current"]) <= policy.maxPids && counters(value.values["pids.events"] ?? "").max > 0));

  const cpuStarted = Date.now();
  const cpu = await run(a, bindingA, "import resource\nprint('RLIMIT_CPU',resource.getrlimit(resource.RLIMIT_CPU),flush=True)\nwhile True: pass");
  evidence.cases.push({ name: "cpu-rlimit", cpu, elapsedMs: Date.now() - cpuStarted,
    scope: "Original maxCpuSeconds is RLIMIT_CPU, not cgroup CPU bandwidth quota." });
  assert.notEqual(cpu.exitCode, 0); assert.equal(cpu.timedOut, false); assert.equal(cpu.cancelled, false);
  assert.match(cpu.stdout, /RLIMIT_CPU \(1, 1\)/);
  const sibling = await run(b, bindingB, "print('B_ALIVE')");
  assert.equal(sibling.exitCode, 0); assert.match(sibling.stdout, /B_ALIVE/);
  evidence.sibling = sibling;

  let ready = false;
  longRun = a.world.subprocess.executeFile({ executable: "python3",
    args: ["-c", "import time\nprint('KILL_READY',flush=True)\ntime.sleep(60)"],
    cwd: bindingA.storage.workspace, env: environment, timeoutMs: 15000,
    onStdout: chunk => { if (chunk.includes("KILL_READY")) ready = true; } })
    .then(value => ({ value }), error => ({ error: String(error) }));
  await until(async () => ready, Boolean, "provider long command not ready");
  const active = await snapshot(cgroupA);
  await a.stop("cgroup acceptance");
  const stopped = await longRun;
  const afterStop = await until(() => snapshot(cgroupA), value => counters(value["cgroup.events"]).populated === 0, "provider stop left populated cgroup");
  evidence.cases.push({ name: "provider-stop-kill", active, stopped, afterStop });
  assert.ok("error" in stopped, "original subprocess receiver must reject on stop");
  await a.dispose(); await a.dispose();
  assert.equal(await exists(cgroupA), false);
  const siblingAfter = await run(b, bindingB, "print('B_STILL_ALIVE')");
  assert.equal(siblingAfter.exitCode, 0); evidence.siblingAfter = siblingAfter;

  lease = await acquireNsjailCgroupLease(root, "direct-kill", 1, { network: "deny", maxPids: 4, maxMemoryBytes: 32 * 1024 * 1024 });
  const leaf = join(lease.path, "workload");
  await mkdir(leaf);
  directChild = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  const directExit = new Promise(resolve => directChild.once("exit", (code, signal) => resolve({ code, signal })));
  await new Promise((resolve, reject) => { directChild.once("spawn", resolve); directChild.once("error", reject); });
  const original = await identity(directChild.pid);
  assert.ok(original);
  await writeFile(join(leaf, "cgroup.procs"), String(directChild.pid));
  const leaseBefore = await snapshot(lease.path);
  assert.equal(counters(leaseBefore["cgroup.events"]).populated, 1);
  await lease.kill();
  const exit = await directExit;
  const leaseAfter = await until(() => snapshot(lease.path), value => counters(value["cgroup.events"]).populated === 0, "lease kill left populated cgroup");
  const current = await identity(original.pid);
  assert.ok(!current || current.starttime !== original.starttime);
  const releaseOne = lease.release(), releaseTwo = lease.release();
  assert.equal(releaseOne, releaseTwo); await releaseOne;
  assert.equal(await exists(lease.path), false);
  evidence.cases.push({ name: "original-lease-kill-release", path: lease.path, leaf, original, current, exit,
    before: leaseBefore, after: leaseAfter, sameReleasePromise: releaseOne === releaseTwo, removed: true });
  await provider.dispose();
  const remaining = (await readdir(root, { withFileTypes: true })).filter(value => value.isDirectory()).map(value => value.name);
  evidence.remaining = remaining;
  assert.deepEqual(remaining, ["supervisor"]);
  evidence.status = "PASS";
} catch (error) {
  evidence.status = "FAIL"; evidence.error = error.stack ?? String(error); process.exitCode = 1;
} finally {
  if (directChild && directChild.exitCode === null && directChild.signalCode === null) directChild.kill("SIGKILL");
  if (lease) await cleanup("lease kill", () => lease.kill());
  if (lease) await cleanup("lease release", () => lease.release());
  if (provider) await cleanup("provider dispose", () => provider.dispose());
  evidence.final = await snapshot(root);
  evidence.finalDirectories = (await readdir(root, { withFileTypes: true })).filter(value => value.isDirectory()).map(value => value.name);
  if (evidence.cleanupErrors.length) { evidence.status = "FAIL"; process.exitCode = 1; }
  evidence.finishedAt = new Date().toISOString();
  await writeFile(join(artifactDir, "cgroup09.json"), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ status: evidence.status, cases: evidence.cases.length, root, artifactDir, error: evidence.error, cleanupErrors: evidence.cleanupErrors }));
  clearInterval(keepAlive);
}
