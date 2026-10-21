import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nsjailCgroupSessionKey } from "../../src/sandbox/nsjail/NsjailCgroupLease.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import type { TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import type { SandboxPort } from "../../src/tool/execution-world/SandboxPort.js";

const cgroupRoot = process.env.PILOTDECK_NSJAIL_CGROUP_ROOT;
const withoutCgroup = process.env.PILOTDECK_D_S5_MODE === "without-cgroup";
const rootfs = process.env.PILOTDECK_NSJAIL_ROOTFS;
const skip = process.platform !== "linux" ? "Linux required" : !rootfs ? "rootfs required"
  : !cgroupRoot && !withoutCgroup ? "explicit delegated root or without-cgroup mode required" : false;
const guestEnv = { PATH: "/usr/local/bin:/usr/bin:/bin" };

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function groupPath(binding: TrustedSessionBinding) {
  assert.ok(cgroupRoot);
  return join(cgroupRoot, `session-${await nsjailCgroupSessionKey(dirname(binding.storage.workspace), binding.sandboxKey)}-${binding.generation}`);
}

async function inspectGroup(binding: TrustedSessionBinding) {
  if (!cgroupRoot) return { configured: false as const };
  const path = await groupPath(binding);
  return { configured: true as const, path,
    memoryMax: (await readFile(join(path, "memory.max"), "utf8")).trim(),
    pidsMax: (await readFile(join(path, "pids.max"), "utf8")).trim() };
}

async function released(binding: TrustedSessionBinding) {
  if (cgroupRoot) await assert.rejects(access(await groupPath(binding)), { code: "ENOENT" });
}

async function evidence(name: string, data: object) {
  const directory = process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR;
  assert.ok(directory, "independent artifact directory required for platform execution");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, `${name}.json`), JSON.stringify({
    status: "PASS", node: process.version, platform: process.platform,
    cgroupConfigured: Boolean(cgroupRoot), mode: cgroupRoot ? "delegated" : "without-cgroup",
    ...data,
  }, null, 2));
}

async function prerequisites() {
  assert.ok(!(cgroupRoot && withoutCgroup), "do not mix delegated and without-cgroup modes");
  assert.ok(process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR);
  if (cgroupRoot) {
    assert.notEqual(cgroupRoot, "/sys/fs/cgroup", "system cgroup root is forbidden");
    await access(cgroupRoot, constants.W_OK | constants.X_OK);
    const controllers = (await readFile(join(cgroupRoot, "cgroup.controllers"), "utf8")).split(/\s+/);
    assert.ok(controllers.includes("memory") && controllers.includes("pids"));
  }
}

test("S5 real import drains before replacement with explicit platform mode", { skip, timeout: 60_000 }, async () => {
  await prerequisites();
  const root = await mkdtemp(join(tmpdir(), "pd-s5-import-"));
  const entered = deferred(), release = deferred();
  let armed = false, calls = 0;
  class ObservedProvider extends NsjailSessionExecutionProvider {
    override createSandboxPort(...args: Parameters<NsjailSessionExecutionProvider["createSandboxPort"]>): SandboxPort {
      const original = super.createSandboxPort(...args);
      return { ...original, async prepare(request) {
        if (armed && ++calls === 2) { entered.resolve(); await release.promise; }
        return original.prepare(request);
      } };
    }
  }
  const provider = new ObservedProvider({ sessionsRoot: root, rootfs: rootfs!,
    executable: process.env.PILOTDECK_NSJAIL_BIN, cgroupV2Root: cgroupRoot });
  let pending: Promise<{ value?: unknown; error?: unknown }> | undefined;
  let closing: Promise<void> | undefined;
  const keepAlive = setInterval(() => {}, 1000);
  try {
    const ready = await provider.probe(); assert.equal(ready.ready, true, ready.reason);
    const binding = await nextSessionExecutionBinding(root, "a", { network: "deny" });
    const old = await provider.createSession(binding);
    const group = await inspectGroup(binding);
    armed = true;
    pending = old.world.attachmentDelivery.importBytes!("same.txt", Buffer.from("old bytes"))
      .then(value => ({ value }), error => ({ error }));
    await entered.promise;
    const imports = join(binding.storage.artifact!, "imports");
    const names = await readdir(imports); assert.equal(names.length, 1);
    const oldDirectory = join(imports, names[0]!);
    assert.deepEqual(await readdir(oldDirectory), []);
    let closed = false;
    closing = old.dispose().then(() => { closed = true; });
    await new Promise<void>(done => setImmediate(done)); assert.equal(closed, false);
    const next = await nextSessionExecutionBinding(root, "a", { network: "deny" });
    assert.equal(next.generation, 2);
    await assert.rejects(provider.createSession(next), { code: "session_conflict" });
    release.resolve();
    const result = await pending;
    assert.equal(result.value, undefined); assert.match(String(result.error), /closed|abort/i);
    await closing; await released(binding);
    assert.deepEqual(await readdir(oldDirectory), []);
    armed = false;
    const replacement = await provider.createSession(next);
    const replacementGroup = await inspectGroup(next);
    const imported = await replacement.world.attachmentDelivery.importBytes!("same.txt", Buffer.from("new bytes"));
    assert.equal(await replacement.world.fs.readFile(imported.path, { encoding: "utf8" }), "new bytes");
    const exported = await replacement.world.attachmentDelivery.prepareFile!(imported.path);
    assert.equal(await readFile(exported.path, "utf8"), "new bytes");
    await assert.rejects(old.world.fs.writeText(imported.path, "stale", { allowOverwrite: true }), /closed/);
    await assert.rejects(old.world.contextStorage!.fileHistoryFs.writeFile(imported.path, Buffer.from("stale")), /closed/);
    await assert.rejects(old.world.attachmentDelivery.importBytes!("same.txt", Buffer.from("stale")), /closed/);
    assert.equal(await readFile(imported.path, "utf8"), "new bytes");
    await replacement.dispose(); await released(next);
    await evidence("import", { group, replacementGroup, generation: next.generation,
      oldWriteNeverStarted: true, replacementBytes: "new bytes", groupsReleased: Boolean(cgroupRoot) });
  } finally {
    release.resolve();
    try { await pending; await closing; await provider.dispose(); }
    finally { clearInterval(keepAlive); await rm(root, { recursive: true, force: true }); }
  }
});

test("S5 real fork commit rollback and late target drain with explicit platform mode", { skip, timeout: 150_000 }, async t => {
  await prerequisites();
  const root = await mkdtemp(join(tmpdir(), "pd-s5-fork-"));
  const entered = deferred(), release = deferred();
  let armed = false, sourceWorkspace = "";
  class ObservedProvider extends NsjailSessionExecutionProvider {
    override createSandboxPort(...args: Parameters<NsjailSessionExecutionProvider["createSandboxPort"]>): SandboxPort {
      const original = super.createSandboxPort(...args);
      return { ...original, async prepare(request) {
        if (armed && args[0]?.workspace === sourceWorkspace) { armed = false; entered.resolve(); await release.promise; }
        return original.prepare(request);
      } };
    }
  }
  const provider = new ObservedProvider({ sessionsRoot: root, rootfs: rootfs!,
    executable: process.env.PILOTDECK_NSJAIL_BIN, cgroupV2Root: cgroupRoot });
  const host = new SessionExecutionProviderHost(provider, { network: "deny" });
  const keepAlive = setInterval(() => {}, 1000);
  let pending: Promise<{ value?: unknown; error?: unknown }> | undefined, closing: Promise<void> | undefined;
  try {
    const ready = await provider.probe(); assert.equal(ready.ready, true, ready.reason);
    const source = await nextSessionExecutionBinding(root, "source", { network: "deny" });
    sourceWorkspace = source.storage.workspace;
    const original = await host.createSession(source);
    const group = await inspectGroup(source);
    await original.world.fs.writeText(join(sourceWorkspace, "file"), "source bytes");
    const target = await nextSessionExecutionBinding(root, "target", { network: "deny" });
    const transaction = await host.forkSession({ source, target });
    t.diagnostic("fork prepared");
    assert.equal(await readFile(join(target.storage.workspace, "file"), "utf8"), "source bytes");
    await Promise.all([transaction.commit(), transaction.commit(), transaction.rollback()]);
    t.diagnostic("fork committed");
    await released(target);
    const next = await nextSessionExecutionBinding(root, "target", { network: "deny" });
    assert.equal(next.generation, 2);
    const resumed = await host.createSession(next);
    await inspectGroup(next);
    assert.equal(await resumed.world.fs.readFile(join(next.storage.workspace, "file"), { encoding: "utf8" }), "source bytes");
    await resumed.dispose(); await released(next);
    t.diagnostic("target reopened and disposed");
    const rollbackTarget = await nextSessionExecutionBinding(root, "rollback", { network: "deny" });
    const rolled = await host.forkSession({ source, target: rollbackTarget });
    await Promise.all([rolled.rollback(), rolled.rollback(), rolled.commit()]);
    t.diagnostic("second fork rolled back");
    await released(rollbackTarget);
    await assert.rejects(readFile(join(rollbackTarget.storage.workspace, "file")), { code: "ENOENT" });
    const lateTarget = await nextSessionExecutionBinding(root, "late", { network: "deny" });
    armed = true;
    pending = host.forkSession({ source, target: lateTarget }).then(value => ({ value }), error => ({ error }));
    await entered.promise;
    t.diagnostic("late source prepare gate entered");
    let closed = false;
    closing = host.dispose().then(() => { closed = true; });
    await new Promise<void>(done => setImmediate(done)); assert.equal(closed, false);
    release.resolve();
    const result = await pending; assert.equal(result.value, undefined); assert.match(String(result.error), /closed|disposed/);
    await closing; await released(source); await released(lateTarget);
    t.diagnostic("host drained late fork");
    await assert.rejects(readFile(join(lateTarget.storage.workspace, "file")), { code: "ENOENT" });
    assert.equal(await readFile(join(sourceWorkspace, "file"), "utf8"), "source bytes");
    await assert.rejects(original.world.fs.writeText(join(sourceWorkspace, "late"), "late"), /closed/);
    await evidence("fork", { group, targetGeneration: next.generation, sourceUnchanged: true,
      rollbackAndLateTargetsRemoved: true, groupsReleased: Boolean(cgroupRoot) });
  } finally {
    release.resolve();
    try { await pending; await closing; await host.dispose(); }
    finally { clearInterval(keepAlive); await rm(root, { recursive: true, force: true }); }
  }
});

test("S5 delegated limits creation rollback and actual process tree release", {
  skip: skip || (!cgroupRoot ? "delegated root required; without-cgroup does not certify enforcement" : false), timeout: 90_000,
}, async () => {
  await prerequisites();
  const root = await mkdtemp(join(tmpdir(), "pd-s5-limits-"));
  const provider = new NsjailSessionExecutionProvider({ sessionsRoot: root, rootfs: rootfs!,
    executable: process.env.PILOTDECK_NSJAIL_BIN, cgroupV2Root: cgroupRoot });
  const keepAlive = setInterval(() => {}, 1000);
  try {
    const ready = await provider.probe(); assert.equal(ready.ready, true, ready.reason);
    const failed = await nextSessionExecutionBinding(root, "failed", { network: "allow" });
    await assert.rejects(provider.createSession(failed), /egress allowlist/);
    await released(failed);
    const aBinding = await nextSessionExecutionBinding(root, "a", { network: "deny", maxMemoryBytes: 96 * 1024 * 1024, maxPids: 6, maxCpuSeconds: 1 });
    const bBinding = await nextSessionExecutionBinding(root, "b", { network: "deny" });
    const [a, b] = await Promise.all([provider.createSession(aBinding), provider.createSession(bBinding)]);
    const group = await inspectGroup(aBinding);
    assert.equal(group.configured, true);
    if (!group.configured) throw new Error("delegated evidence required");
    assert.equal(group.memoryMax, String(96 * 1024 * 1024)); assert.equal(group.pidsMax, "6");
    const run = (code: string) => a.world.codeRuntime.run({ executable: "python3", args: ["-c", code],
      cwd: aBinding.storage.workspace, env: guestEnv, timeoutMs: 10_000, stdoutMaxBytes: 4096, stderrMaxBytes: 4096 });
    const memory = await run("x=bytearray(256*1024*1024)"); assert.notEqual(memory.exitCode, 0);
    const memoryEvents = await readFile(join(group.path, "memory.events"), "utf8"); assert.match(memoryEvents, /oom_kill [1-9]/);
    const pids = await run("import os,time\nchildren=[]\ntry:\n for i in range(20):\n  p=os.fork()\n  if p==0: time.sleep(1); os._exit(0)\n  children.append(p)\nexcept OSError: print('PIDS_LIMIT')\nfinally:\n for p in children: os.waitpid(p,0)");
    assert.match(pids.stdout, /PIDS_LIMIT/);
    const cpu = await run("while True: pass"); assert.notEqual(cpu.exitCode, 0); assert.equal(cpu.timedOut, false);
    const detached = await a.world.detachedShell.start({ command: "sleep 30 & wait", cwd: aBinding.storage.workspace,
      env: guestEnv });
    const readPids = async (path: string): Promise<number[]> => {
      const own = (await readFile(join(path, "cgroup.procs"), "utf8")).trim().split(/\s+/).filter(Boolean).map(Number);
      for (const item of await readdir(path, { withFileTypes: true })) if (item.isDirectory()) own.push(...await readPids(join(path, item.name)));
      return own;
    };
    let observed: number[] = [];
    for (let attempt = 0; attempt < 100; attempt++) {
      observed = await readPids(group.path);
      if (observed.length >= 2) break;
      await new Promise(done => setTimeout(done, 20));
    }
    assert.ok(observed.length >= 2, "observe actual host PIDs in the session subtree before stop");
    await a.stop("S5 explicit cancellation"); await detached.exit;
    for (const pid of observed) await assert.rejects(access(`/proc/${pid}`), { code: "ENOENT" });
    await a.dispose(); await released(aBinding);
    await b.world.fs.writeText(join(bBinding.storage.workspace, "alive"), "B_ALIVE");
    assert.equal(await readFile(join(bBinding.storage.workspace, "alive"), "utf8"), "B_ALIVE");
    await b.dispose(); await released(bBinding);
    await evidence("limits", { group, memoryEvents, memory, pids, cpu, observedHostPids: observed,
      observedPidsExited: true, creationFailureGroupReleased: true, siblingUnaffected: true });
  } finally {
    try { await provider.dispose(); }
    finally { clearInterval(keepAlive); await rm(root, { recursive: true, force: true }); }
  }
});

test("S5 real deadline cancellation and creation rollback preserve sibling owner", { skip, timeout: 60_000 }, async () => {
  await prerequisites();
  const root = await mkdtemp(join(tmpdir(), "pd-s5-process-"));
  const provider = new NsjailSessionExecutionProvider({ sessionsRoot: root, rootfs: rootfs!,
    executable: process.env.PILOTDECK_NSJAIL_BIN, cgroupV2Root: cgroupRoot });
  const keepAlive = setInterval(() => {}, 1000);
  try {
    const ready = await provider.probe(); assert.equal(ready.ready, true, ready.reason);
    const failed = await nextSessionExecutionBinding(root, "failed", { network: "allow" });
    await assert.rejects(provider.createSession(failed), /egress allowlist/);
    await released(failed);
    const next = await nextSessionExecutionBinding(root, "failed", { network: "deny" });
    const a = await provider.createSession(next);
    const bBinding = await nextSessionExecutionBinding(root, "sibling", { network: "deny" });
    const b = await provider.createSession(bBinding);
    const group = await inspectGroup(next);
    const deadline = await a.world.subprocess.executeFile!({ executable: "node",
      args: ["-e", "setInterval(()=>{},1000)"], cwd: next.storage.workspace, env: guestEnv, timeoutMs: 300 });
    assert.equal(deadline.timedOut, true);
    const started = deferred();
    let output = "";
    const detached = await a.world.detachedShell.start({ command: "sleep 30 & printf READY; wait", cwd: next.storage.workspace,
      env: guestEnv, onStdout(chunk) { output += String(chunk); if (output.includes("READY")) started.resolve(); } });
    await Promise.race([started.promise, detached.exit.then(() => { throw new Error("child tree exited before READY"); })]);
    assert.ok(detached.pid);
    const descendants = async (pid: number): Promise<number[]> => {
      const children = (await readFile(`/proc/${pid}/task/${pid}/children`, "utf8")).trim().split(/\s+/).filter(Boolean).map(Number);
      const result = [pid];
      for (const child of children) result.push(...await descendants(child));
      return result;
    };
    const observedHostPids = await descendants(detached.pid);
    assert.ok(observedHostPids.length >= 2, "actual nsjail/guest child tree observed before cancellation");
    await a.stop("S5 cancellation after READY"); await detached.exit;
    for (const pid of observedHostPids) await assert.rejects(access(`/proc/${pid}`), { code: "ENOENT" });
    await assert.rejects(a.world.fs.writeText(join(next.storage.workspace, "late"), "late"), /closed/);
    await a.dispose(); await released(next);
    await b.world.fs.writeText(join(bBinding.storage.workspace, "alive"), "B_ALIVE");
    assert.equal(await readFile(join(bBinding.storage.workspace, "alive"), "utf8"), "B_ALIVE");
    await b.dispose(); await released(bBinding);
    await evidence("process", { group, deadline, observedHostPids, observedPidsExited: true,
      creationFailureNextGeneration: next.generation, siblingUnaffected: true });
  } finally {
    try { await provider.dispose(); }
    finally { clearInterval(keepAlive); await rm(root, { recursive: true, force: true }); }
  }
});
