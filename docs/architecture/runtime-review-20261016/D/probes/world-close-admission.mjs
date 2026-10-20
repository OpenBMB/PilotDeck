import assert from "node:assert/strict";
import { existsSync, watch } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const runName = process.env.D_WORLD_CLOSE_RUN ?? "world-close-admission";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
if (process.argv[2] === "--worker") {
  const mode = process.argv[3];
  const directory = process.argv[4];
  assert.equal(directory, output);
  await writeFile(resolve(directory, mode + ".pid"), String(process.pid));
  if (mode === "foreground") {
    const released = new Promise(resolveReleased => {
      const watcher = watch(directory, () => {
        if (existsSync(resolve(directory, "release.txt"))) { watcher.close(); resolveReleased(); }
      });
    });
    process.stdout.write("READY\n");
    await released;
  }
  await writeFile(resolve(directory, mode + ".effect.txt"), "1");
  process.stdout.write("DONE\n");
} else {
  assert(!existsSync(output), "Preserve existing close evidence.");
  await mkdir(output);
  const { createNodeExecutionWorldBundle } = await import(pathToFileURL(resolve(root, "src/tool/execution-world/ExecutionWorldBundle.ts")));
  const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access", backgroundTaskStateDir: resolve(output, "tasks") });
  const events = [];
  let resolveReady;
  const ready = new Promise(resolveStarted => { resolveReady = resolveStarted; });
  const request = mode => ({ executable: process.execPath, args: [self, "--worker", mode, output], cwd: output,
    env: { ...process.env, NODE_OPTIONS: "" }, timeoutMs: 8000 });
  let foreground;
  let close;
  try {
    foreground = world.subprocess.executeFile({ ...request("foreground"), onStdout: text => {
      if (text.includes("READY")) { events.push("foreground-ready"); resolveReady(); }
    } });
    foreground.catch(() => undefined);
    await Promise.race([ready, foreground.then(result => { throw new Error("Foreground ended before ready: " + JSON.stringify(result)); })]);
    let closeDone = false;
    events.push("dispose-called");
    close = world.dispose().then(() => { closeDone = true; events.push("dispose-returned"); });
    close.catch(() => undefined);
    await new Promise(resolveTurn => setImmediate(resolveTurn));
    assert.equal(closeDone, false);
    const during = await world.subprocess.executeFile(request("during-drain"));
    assert.equal(during.exitCode, 0);
    assert.equal(closeDone, false);
    events.push("during-drain-effect-confirmed");
    await writeFile(resolve(output, "release.txt"), "release");
    const first = await foreground;
    events.push("foreground-exit-confirmed");
    assert.equal(first.exitCode, 0);
    await close;
    const after = await world.subprocess.executeFile(request("after-dispose"));
    assert.equal(after.exitCode, 0);
    events.push("after-dispose-process-effect-confirmed");
    const fsWrite = await world.fs.writeText(resolve(output, "after-dispose-fs.txt"), "1");
    assert.equal(await readFile(resolve(output, "after-dispose-fs.txt"), "utf8"), "1");
    events.push("after-dispose-fs-effect-confirmed");
    const children = [];
    for (const mode of ["foreground", "during-drain", "after-dispose"]) {
      const pid = Number(await readFile(resolve(output, mode + ".pid"), "utf8"));
      assert.notEqual(pid, process.pid);
      assert.equal(await readFile(resolve(output, mode + ".effect.txt"), "utf8"), "1");
      assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
      children.push({ mode, pid, effect: "1", exitObserved: true });
    }
    const report = { node: process.version, platform: process.platform, pid: process.pid, sandboxMode: "danger-full-access",
      method: "Unmodified production native Node execution-world subprocess/fs; real foreground file barrier, dispose wait, actual new commands during draining and after dispose; D-only effects",
      events, children, results: { foreground: first, duringDrain: during, afterDispose: after, fsWrite },
      limit: "No nsjail/session provider/Host/permission sidecar execution; shows native world lifecycle admission only. Waiting for old process succeeds but stop-accepting is absent" };
    await writeFile(resolve(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({ events, children, fsWrite }, null, 2));
  } finally {
    await writeFile(resolve(output, "release.txt"), "cleanup");
    await foreground?.catch(() => undefined);
    await close?.catch(() => undefined);
    await world.dispose();
  }
}
