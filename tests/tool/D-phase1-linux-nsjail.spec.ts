import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";

test("real nsjail without cgroup stops accepted processes and fences the old generation", {
  skip: process.platform !== "linux" || !process.env.PILOTDECK_NSJAIL_ROOTFS,
}, async t => {
  const keepAlive = setInterval(() => {}, 1_000);
  t.after(() => clearInterval(keepAlive));
  const root = await mkdtemp(join(tmpdir(), "pd-d-linux-"));
  const provider = new NsjailSessionExecutionProvider({
    sessionsRoot: root,
    rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS!,
    executable: process.env.PILOTDECK_NSJAIL_BIN,
  });
  t.after(async () => { await provider.dispose(); await rm(root, { recursive: true, force: true }); });
  const readiness = await provider.probe();
  assert.equal(readiness.ready, true, readiness.reason);
  console.info("D linux phase: provider probe ready");
  const bindingA = await nextSessionExecutionBinding(root, "a", { network: "deny" });
  const bindingB = await nextSessionExecutionBinding(root, "b", { network: "deny" });
  const a = await provider.createSession(bindingA);
  const b = await provider.createSession(bindingB);
  const effect = join(bindingA.storage.workspace, "effect.txt");
  await a.world.fs.writeText(effect, "once");
  assert.equal(await readFile(effect, "utf8"), "once");
  let ready!: () => void;
  const started = new Promise<void>(resolve => { ready = resolve; });
  const foreground = a.world.subprocess.executeFile!({
    executable: "node", args: ["-e", "process.stdout.write('READY');setInterval(()=>{},1000)"],
    cwd: bindingA.storage.workspace, env: { PATH: "/usr/local/bin:/usr/bin:/bin" }, timeoutMs: 10_000,
    onStdout: chunk => { if (chunk.includes("READY")) ready(); },
  });
  const foregroundResult = assert.rejects(foreground, /aborted|closed/);
  await Promise.race([started, foreground.then(() => { throw new Error("Foreground ended before READY"); }, error => { throw error; })]);
  console.info("D linux phase: foreground READY");
  const detached = await a.world.detachedShell.start({
    command: "sleep 30 & wait", cwd: bindingA.storage.workspace,
    env: { PATH: "/usr/local/bin:/usr/bin:/bin" },
  });
  const task = await a.world.backgroundTasks.start({ command: "sleep 30", cwd: bindingA.storage.workspace });
  const waiting = a.world.backgroundTasks.wait(task.taskId).then(value => value, error => error);
  console.info(`D linux phase: detached pid ${detached.pid}; task ${task.taskId}; stop starting`);
  await a.stop("D phase1 bounded verification");
  console.info("D linux phase: stop completed");
  await foregroundResult;
  await detached.exit;
  await waiting;
  assert.ok(detached.pid);
  assert.throws(() => process.kill(detached.pid!, 0), { code: "ESRCH" });
  await assert.rejects(a.world.fs.writeText(effect, "late", { allowOverwrite: true }), /closed/);
  await assert.rejects(a.world.shell.execute({ command: "printf late", cwd: bindingA.storage.workspace, timeoutMs: 1_000 }), /closed/);
  await a.dispose();
  await assert.rejects(provider.createSession(bindingA), /Stale session generation/);
  const resumed = await provider.createSession(await nextSessionExecutionBinding(root, "a", { network: "deny" }));
  assert.equal(resumed.generation, 2);
  assert.equal(await resumed.world.fs.readFile(effect, { encoding: "utf8" }), "once");
  assert.equal(resumed.world.backgroundTasks.get(task.taskId), undefined);
  await b.world.fs.writeText(join(bindingB.storage.workspace, "sibling.txt"), "B active");
  assert.equal(await readFile(join(bindingB.storage.workspace, "sibling.txt"), "utf8"), "B active");
  const artifactDir = process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR;
  if (artifactDir) {
    await mkdir(artifactDir, { recursive: true });
    t.diagnostic(JSON.stringify({ ready: readiness, generation: resumed.generation, detachedPid: detached.pid,
      cgroupConfigured: false, effect: await readFile(effect, "utf8"), sibling: "B active" }));
  }
});
