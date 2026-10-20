import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const runName = process.env.D_HOST_PENDING_RUN ?? "host-pending-process";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
if (process.argv[2] === "--worker") {
  const directory = resolve(process.argv[3]);
  assert(directory.startsWith(output + "/"));
  process.on("message", async message => {
    if (message !== "effect") return;
    await writeFile(resolve(directory, "after-host-close.effect.txt"), "1");
    process.send({kind: "effect", pid: process.pid});
  });
  process.send({kind: "ready", pid: process.pid});
} else {
  assert(!existsSync(output));
  await mkdir(output);
  const load = path => import(pathToFileURL(resolve(root, path)));
  const { SessionExecutionProviderHost } = await load("src/sandbox/SessionExecutionProviderHost.ts");
  const { SessionExecutionTracking } = await load("src/sandbox/SessionExecutionTracking.ts");
  const { SessionExecutionLease } = await load("src/sandbox/SessionExecutionLease.ts");
  const rows = [];
  for (const mode of ["direct-host", "lease-release"]) {
    const directory = resolve(output, mode);
    await mkdir(directory);
    const events = [];
    const counts = {providerDisposals: 0, handleDisposals: 0, handleStops: 0};
    const note = (kind, data = {}) => events.push({index: events.length, kind, ...data});
    let releaseCreate;
    const gate = new Promise(resolveGate => {releaseCreate = resolveGate;});
    let providerEntered;
    const entered = new Promise(resolveEntered => {providerEntered = resolveEntered;});
    let child;
    let exit;
    let handle;
    let rawHandle;
    let stderr = "";
    const provider = {
      id: "D-pending-process", contractVersion: 1,
      async probe() {return {ready: true, providerId: provider.id};},
      async createSession(binding) {
        const env = {...process.env};
        delete env.NODE_OPTIONS;
        child = spawn(process.execPath, [self, "--worker", directory], {cwd: root, env, stdio: ["ignore", "ignore", "pipe", "ipc"]});
        exit = new Promise(resolveExit => child.once("exit", (code, signal) => {
          note("exit", {pid: child.pid, code, signal}); resolveExit({code, signal});
        }));
        child.stderr.on("data", data => {stderr += data;});
        const ready = new Promise((resolveReady, reject) => {
          child.once("error", reject);
          child.on("message", message => {note(message.kind, {pid: message.pid}); if (message.kind === "ready") resolveReady();});
          exit.then(status => reject(new Error("Worker exited before ready: " + JSON.stringify(status))));
        });
        await ready;
        note("provider-create-blocked");
        providerEntered();
        await gate;
        note("provider-create-returning");
        let disposal;
        rawHandle = {sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world: {},
          async stop(reason) {counts.handleStops++; note("handle-stop", {reason}); await rawHandle.dispose();},
          dispose() {return disposal ??= (async () => {
            counts.handleDisposals++; note("handle-dispose");
            if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
            await exit;
          })();},
        };
        return rawHandle;
      },
      async dispose() {counts.providerDisposals++; note("provider-dispose");},
    };
    const tracking = new SessionExecutionTracking();
    const host = new SessionExecutionProviderHost(tracking.wrap(provider), {network: "deny"});
    const binding = {sessionKey: mode, sandboxKey: mode, generation: 1,
      storage: {workspace: directory, home: directory, temp: directory}, policy: {network: "deny"}};
    const lease = mode === "lease-release" ? new SessionExecutionLease(host, binding) : undefined;
    const acquired = (lease ? lease.acquire() : host.createSession(binding)).then(value => {
      handle = value; note("caller-handle-resolved"); return {state: "resolved"};
    }, error => {note("caller-handle-rejected", {code: error.code, message: error.message}); return {state: "rejected", code: error.code};});
    const watchdog = setTimeout(() => {releaseCreate(); child?.kill("SIGKILL");}, 10000);
    try {
      await entered;
      let release;
      if (lease) {note("lease-release-called"); release = lease.release();}
      note("host-dispose-called");
      let disposed = false;
      let atHostReturn;
      const disposing = host.dispose().then(() => {
        disposed = true;
        atHostReturn = {counts: {...counts}, childExitCode: child.exitCode, childSignalCode: child.signalCode,
          history: tracking.query(mode)};
        note("host-dispose-returned");
      });
      await new Promise(resolveTurn => setImmediate(resolveTurn));
      assert.equal(disposed, false);
      assert.equal(counts.providerDisposals, 0);
      assert.throws(() => host.createSession(binding), /disposed/);
      note("new-create-rejected");
      releaseCreate();
      const acquireOutcome = await acquired;
      await disposing;
      await release;
      const atHostClose = {...counts};
      const historyAtClose = tracking.query(mode);
      if (mode === "direct-host") {
        assert.equal(acquireOutcome.state, "resolved");
        assert.equal(atHostClose.handleDisposals, 0);
        assert.equal(child.exitCode, null);
        assert.equal(child.signalCode, null);
        const effected = new Promise((resolveEffect, reject) => {
          child.on("message", message => {if (message.kind === "effect") resolveEffect();});
          exit.then(status => reject(new Error("Worker exited before effect: " + JSON.stringify(status))));
        });
        note("post-close-effect-requested");
        child.send("effect");
        await effected;
        assert.equal(await readFile(resolve(directory, "after-host-close.effect.txt"), "utf8"), "1");
        await handle.dispose();
      } else {
        assert.deepEqual(acquireOutcome, {state: "rejected", code: "session_closed"});
        assert.equal(atHostClose.handleDisposals, 1);
        assert(!existsSync(resolve(directory, "after-host-close.effect.txt")));
      }
      const status = await exit;
      assert.equal(status.signal, "SIGTERM");
      assert.throws(() => process.kill(child.pid, 0), error => error.code === "ESRCH");
      const row = {mode, node: process.version, hostPid: process.pid, childPid: child.pid, events, acquireOutcome,
        atHostReturn, atHostClose, atHostCloseTiming: "after awaiting Host disposal and optional lease release",
        finalCounts: {...counts}, historyAtClose, finalHistory: tracking.query(mode), status,
        effect: await readFile(resolve(directory, "after-host-close.effect.txt"), "utf8").catch(() => null),
        limit: "Production Host/Tracking/Lease; audit provider owns real child but provider.dispose intentionally only records; no nsjail or production process provider leak claim"};
      rows.push(row);
      await writeFile(resolve(directory, "result.json"), JSON.stringify(row, null, 2) + "\n");
      console.log(JSON.stringify({mode, hostPid: process.pid, childPid: child.pid, acquireOutcome, atHostClose, effect: row.effect}, null, 2));
    } finally {
      releaseCreate();
      if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      await exit;
      await rawHandle?.dispose();
      await host.dispose();
      clearTimeout(watchdog);
      await writeFile(resolve(directory, "stderr.log"), stderr);
    }
  }
  await writeFile(resolve(output, "summary.json"), JSON.stringify({method: "Barrier-controlled pending create; direct Host close versus Lease release control; independent process effect and production tracking", rows}, null, 2) + "\n");
}
