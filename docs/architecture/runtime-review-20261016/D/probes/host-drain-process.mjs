import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/host-drain-process");
if (process.argv[2] === "--worker") {
  process.on("message", async message => {
    if (message !== "effect") return;
    await writeFile(resolve(output, "effect-after-host-dispose.txt"), "1");
    process.send({ kind: "effect", pid: process.pid });
  });
  process.send({ kind: "ready", pid: process.pid });
} else {
  assert(!existsSync(output), "Preserve existing Host process evidence.");
  await mkdir(output);
  const { SessionExecutionProviderHost } = await import(pathToFileURL(resolve(root, "src/sandbox/SessionExecutionProviderHost.ts")));
  const { SessionExecutionTracking } = await import(pathToFileURL(resolve(root, "src/sandbox/SessionExecutionTracking.ts")));
  const events = [];
  let child;
  let exited;
  let handle;
  let handleStops = 0;
  let handleDisposals = 0;
  let providerDisposals = 0;
  const sessionKey = "host-drain-process";
  const tracking = new SessionExecutionTracking();
  const provider = {
    id: "D-process-owner", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      const env = { ...process.env };
      delete env.NODE_OPTIONS;
      child = spawn(process.execPath, [self, "--worker"], { cwd: root, env, stdio: ["ignore", "ignore", "pipe", "ipc"] });
      exited = new Promise(resolveExit => child.once("exit", (code, signal) => {
        events.push({ kind: "exit", pid: child.pid, code, signal });
        resolveExit({ code, signal });
      }));
      let stderr = "";
      child.stderr.on("data", data => { stderr += data; });
      const ready = new Promise((resolveReady, reject) => {
        child.once("error", reject);
        child.on("message", message => {
          events.push(message);
          if (message.kind === "ready") resolveReady();
        });
        exited.then(value => reject(new Error("Worker exited before readiness: " + JSON.stringify({ ...value, stderr }))));
      });
      await ready;
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world: {},
        async stop(reason) {
          handleStops++;
          events.push({ kind: "handle-stop", reason });
          if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
          await exited;
        },
        async dispose() {
          handleDisposals++;
          events.push({ kind: "handle-dispose" });
          if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
          await exited;
        } };
    },
    async dispose() { providerDisposals++; events.push({ kind: "provider-dispose" }); },
  };
  const host = new SessionExecutionProviderHost(tracking.wrap(provider), { network: "deny" });
  const binding = { sessionKey, sandboxKey: "D-process-sandbox", generation: 1,
    storage: { workspace: output, home: output, temp: output }, policy: { network: "deny" } };
  const watchdog = setTimeout(() => child?.kill("SIGKILL"), 10000);
  try {
    handle = await host.createSession(binding);
    await host.dispose();
    events.push({ kind: "host-dispose-returned" });
    assert.equal(providerDisposals, 1);
    assert.equal(handleStops, 0);
    assert.equal(handleDisposals, 0);
    assert.equal(child.exitCode, null);
    assert.equal(child.signalCode, null);
    assert.throws(() => host.createSession(binding), /disposed/);
    const afterHostDispose = tracking.query(sessionKey);
    assert.deepEqual(afterHostDispose.records.map(record => record.operation + ":" + record.phase), ["create:started", "create:confirmed"]);
    const effected = new Promise((resolveEffect, reject) => {
      child.on("message", message => { if (message.kind === "effect") resolveEffect(); });
      exited.then(value => reject(new Error("Worker exited before effect: " + JSON.stringify(value))));
    });
    child.send("effect");
    await effected;
    assert.equal(await readFile(resolve(output, "effect-after-host-dispose.txt"), "utf8"), "1");
    await handle.dispose();
    const exit = await exited;
    assert.equal(exit.signal, "SIGTERM");
    const afterExplicitHandleDispose = tracking.query(sessionKey);
    assert.deepEqual(afterExplicitHandleDispose.records.map(record => record.operation + ":" + record.phase),
      ["create:started", "create:confirmed", "dispose:started", "dispose:confirmed"]);
    const result = { node: process.version, hostPid: process.pid, childPid: child.pid, events,
      counts: { providerDisposals, handleStops, handleDisposals }, effectAfterHostDispose: "1", afterHostDispose, afterExplicitHandleDispose,
      method: "Actual Host and Tracking with audit provider owning independent Node process; provider dispose intentionally only records invocation; explicit handle cleanup SIGTERMs child",
      limit: "Demonstrates generic Host active-handle contract only; not evidence of production nsjail provider leaking a process or kernel resource" };
    await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
    console.log(JSON.stringify({ hostPid: process.pid, childPid: child.pid, events, counts: result.counts, effectAfterHostDispose: "1" }, null, 2));
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await exited;
    clearTimeout(watchdog);
  }
}
