import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";

test("D-X06/X07/X14 Linux nsjail isolates siblings, drains real children and fences stale generation", async t => {
  assert.equal(process.platform, "linux", "Linux acceptance must execute on Linux");
  assert.ok(process.env.PILOTDECK_NSJAIL_ROOTFS, "existing rootfs is required");
  const root = await mkdtemp(join(tmpdir(), "pd-D-full-linux-"));
  const keepAlive = setInterval(() => {}, 1000);
  const provider = new NsjailSessionExecutionProvider({ sessionsRoot: root,
    rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS!, executable: process.env.PILOTDECK_NSJAIL_BIN });
  t.after(async () => { clearInterval(keepAlive); await provider.dispose(); await rm(root, { recursive: true, force: true }); });
  const readiness = await provider.probe();
  assert.equal(readiness.ready, true, readiness.reason);
  assert.equal(readiness.capabilities?.filesystemIsolation, true);
  assert.equal(readiness.capabilities?.processIsolation, true);
  const bindingA = await nextSessionExecutionBinding(root, "a", { network: "deny" });
  const bindingB = await nextSessionExecutionBinding(root, "b", { network: "deny" });
  const a = await provider.createSession(bindingA);
  const b = await provider.createSession(bindingB);
  const effect = join(bindingA.storage.workspace, "effect.txt");
  await a.world.fs.writeText(effect, "one confirmed effect");
  await assert.rejects(b.world.fs.readFile(effect, { encoding: "utf8" }), /outside|denied|scope|workspace|escape/i);
  assert.ok(a.world.network, "nsjail declares its network policy port");
  await assert.rejects(a.world.network.fetch("https://example.com"), /denied|disabled|network/i);
  let ready!: () => void;
  const started = new Promise<void>(resolve => { ready = resolve; });
  const foreground = a.world.subprocess.executeFile!({ executable: "node",
    args: ["-e", "process.stdout.write('READY');setInterval(()=>{},1000)"], cwd: bindingA.storage.workspace,
    env: { PATH: "/usr/local/bin:/usr/bin:/bin" }, timeoutMs: 15000,
    onStdout: chunk => { if (chunk.includes("READY")) ready(); } });
  const foregroundRejection = assert.rejects(foreground, /aborted|closed/);
  await Promise.race([started, foreground.then(() => { throw Error("child exited before READY"); })]);
  const detached = await a.world.detachedShell.start({ command: "sleep 30 & wait", cwd: bindingA.storage.workspace,
    env: { PATH: "/usr/local/bin:/usr/bin:/bin" } });
  const task = await a.world.backgroundTasks.start({ command: "sleep 30", cwd: bindingA.storage.workspace });
  const waiter = a.world.backgroundTasks.wait(task.taskId).then(value => value, error => error);
  const stopping = a.stop("D acceptance");
  await stopping;
  await foregroundRejection;
  await detached.exit;
  await waiter;
  assert.throws(() => process.kill(detached.pid!, 0), { code: "ESRCH" });
  await assert.rejects(a.world.fs.writeText(effect, "late", { allowOverwrite: true }), /closed/);
  await assert.rejects(a.world.shell.execute({ command: "printf late", cwd: bindingA.storage.workspace, timeoutMs: 1000 }), /closed/);
  await a.dispose();
  await assert.rejects(provider.createSession(bindingA), /Stale session generation/);
  const resumed = await provider.createSession(await nextSessionExecutionBinding(root, "a", { network: "deny" }));
  assert.equal(resumed.generation, 2);
  assert.equal(await resumed.world.fs.readFile(effect, { encoding: "utf8" }), "one confirmed effect");
  assert.equal(resumed.world.backgroundTasks.get(task.taskId), undefined);
  const sibling = join(bindingB.storage.workspace, "sibling.txt");
  await b.world.fs.writeText(sibling, "still active");
  assert.equal(await readFile(sibling, "utf8"), "still active");
  const limited = await nextSessionExecutionBinding(root, "limited", { network: "deny", maxPids: 5 });
  await assert.rejects(provider.createSession(limited), /delegated cgroupV2Root/);
  t.diagnostic(JSON.stringify({ readiness, detachedPid: detached.pid, deadAfterDrain: true, generation: resumed.generation,
    staleRejected: true, persistedEffects: 1, oldTaskAbsent: true, siblingActive: true,
    cgroupConfigured: false, missingCgroupLimitRejected: true }));
});
