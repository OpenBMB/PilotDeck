import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/host-replacement-dispose-failure");
if (process.argv[2] === "--worker") {
  const path = process.argv[3];
  assert(path.startsWith(output + "/"));
  process.on("message", async message => {
    if (message !== "effect") return;
    await writeFile(path, "B effect after failed Host dispose\n");
    process.send({kind: "effect", pid: process.pid});
  });
  process.send({kind: "ready", pid: process.pid});
} else if (process.argv[2] === "--query") {
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = JSON.parse(await readFile(resolve(output, "result.json"), "utf8"));
  assert.deepEqual(result.rows.map(row => row.mode), ["async-reject", "sync-throw"]);
  for (const row of result.rows) {
    assert.equal(row.counts.aProvider, 1);
    assert.equal(row.counts.aHandle, 0);
    assert.equal(row.sameDisposePromise, true);
    assert.equal(row.postDisposeCreate.code, "provider_unavailable");
    assert.equal(row.postDisposeReplace.code, "provider_unavailable");
    assert.equal(row.workerExit.signal, "SIGTERM");
    assert.throws(() => process.kill(row.childPid, 0), error => error.code === "ESRCH");
    if (row.mode === "async-reject") {
      assert.equal(row.error.name, "AggregateError");
      assert.deepEqual(row.error.errors, ["D A provider dispose failure"]);
      assert.equal(row.counts.bProvider, 1);
      assert.equal(row.counts.bHandle, 1);
      assert.equal(row.aliveAfterHostDispose, false);
      assert.equal(row.retryError.name, "AggregateError");
      assert(!existsSync(resolve(output, row.mode, "effect.txt")));
    } else {
      assert.equal(row.error.name, "Error");
      assert.equal(row.error.message, "D A provider dispose failure");
      assert.equal(row.countsBeforeExplicitCleanup.bProvider, 0);
      assert.equal(row.countsBeforeExplicitCleanup.bHandle, 0);
      assert.equal(row.aliveAfterHostDispose, true);
      assert.equal(row.retryError.name, "Error");
      assert.equal(row.counts.bProvider, 0);
      assert.equal(row.counts.bHandle, 1);
      assert.equal(await readFile(resolve(output, row.mode, "effect.txt"), "utf8"), "B effect after failed Host dispose\n");
      assert(row.events.findIndex(event => event.kind === "effect") > row.events.findIndex(event => event.kind === "host-dispose-rejected"));
    }
  }
  assert.throws(() => process.kill(result.pid, 0), error => error.code === "ESRCH");
  const report = {pid: process.pid, node: process.version, hostPid: result.pid,
    verified: result.rows.map(row => ({mode: row.mode, childPid: row.childPid,
      hostError: row.error.name, bProviderCalledBeforeManualCleanup: row.countsBeforeExplicitCleanup.bProvider,
      aliveAfterHostDispose: row.aliveAfterHostDispose, cachedFailureOnRetry: true, workerExit: row.workerExit})),
    limitation: "Actual generic Host with injected audit-provider disposal failures; not production nsjail failure or a full Gateway shutdown test"};
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} else {
  assert(!existsSync(output));
  await mkdir(output);
  const {SessionExecutionProviderHost} = await import(pathToFileURL(resolve(root, "src/sandbox/SessionExecutionProviderHost.ts")));
  const rows = [];
  const serialize = error => ({name: error.name, code: error.code ?? null, message: error.message,
    ...(error instanceof AggregateError ? {errors: error.errors.map(error => error.message)} : {})});
  for (const mode of ["async-reject", "sync-throw"]) {
    const directory = resolve(output, mode);
    await mkdir(directory);
    const counts = {aProvider: 0, aHandle: 0, bProvider: 0, bHandle: 0};
    const events = [];
    let child;
    let exit;
    let bHandle;
    const providerA = {id: "D-replaced-A", contractVersion: 1,
      async probe() {return {ready: true, providerId: this.id};},
      async createSession(binding) {return {sandboxKey: binding.sandboxKey, generation: binding.generation,
        guestCwd: "/workspace", world: {}, async dispose() {counts.aHandle++;}};},
      dispose() {
        counts.aProvider++;
        events.push({kind: "A-provider-dispose"});
        const error = new Error("D A provider dispose failure");
        if (mode === "sync-throw") throw error;
        return Promise.reject(error);
      }};
    const providerB = {id: "D-current-B", contractVersion: 1,
      async probe() {return {ready: true, providerId: this.id};},
      async createSession(binding) {
        const env = {...process.env};
        delete env.NODE_OPTIONS;
        child = spawn(process.execPath, [self, "--worker", resolve(directory, "effect.txt")],
          {cwd: root, env, stdio: ["ignore", "ignore", "pipe", "ipc"]});
        exit = new Promise((resolveExit, reject) => {
          child.once("error", reject);
          child.once("exit", (code, signal) => {events.push({kind: "worker-exit", code, signal}); resolveExit({code, signal});});
        });
        let stderr = "";
        child.stderr.on("data", data => {stderr += data;});
        await new Promise((resolveReady, reject) => {
          child.on("message", message => {events.push(message); if (message.kind === "ready") resolveReady();});
          exit.then(status => reject(new Error("Worker exited before ready " + JSON.stringify({status, stderr}))), reject);
        });
        let disposing;
        bHandle = {sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world: {},
          dispose() {return disposing ??= (async () => {
            counts.bHandle++;
            events.push({kind: "B-handle-dispose"});
            if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
            await exit;
          })();}};
        return bHandle;
      },
      async dispose() {counts.bProvider++; events.push({kind: "B-provider-dispose"}); await bHandle.dispose();}};
    const host = new SessionExecutionProviderHost(providerA, {network: "deny"});
    const binding = id => ({sessionKey: id, sandboxKey: id, generation: 1,
      storage: {workspace: directory, home: directory, temp: directory}, policy: {network: "deny"}});
    const watchdog = setTimeout(() => child?.kill("SIGKILL"), 10000);
    try {
      await host.createSession(binding("A"));
      host.replace(providerB, {network: "deny"});
      await host.createSession(binding("B"));
      const first = host.dispose();
      let error;
      try {await first;} catch (failure) {error = serialize(failure);}
      assert(error);
      events.push({kind: "host-dispose-rejected"});
      const aliveAfterHostDispose = child.exitCode === null && child.signalCode === null;
      const countsBeforeExplicitCleanup = {...counts};
      const second = host.dispose();
      let retryError;
      try {await second;} catch (failure) {retryError = serialize(failure);}
      let postDisposeCreate;
      let postDisposeReplace;
      try {await host.createSession(binding("C"));} catch (failure) {postDisposeCreate = serialize(failure);}
      try {host.replace(providerB, {});} catch (failure) {postDisposeReplace = serialize(failure);}
      if (aliveAfterHostDispose) {
        await new Promise((resolveEffect, reject) => {
          child.on("message", message => {if (message.kind === "effect") resolveEffect();});
          child.send("effect", failure => {if (failure) reject(failure);});
          exit.then(status => reject(new Error("Worker exited before effect " + JSON.stringify(status))), reject);
        });
      }
      await bHandle.dispose();
      const workerExit = await exit;
      rows.push({mode, childPid: child.pid, countsBeforeExplicitCleanup, counts: {...counts}, events,
        aliveAfterHostDispose, error, retryError, sameDisposePromise: first === second, postDisposeCreate, postDisposeReplace, workerExit});
    } finally {
      if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      if (exit) await exit;
      clearTimeout(watchdog);
    }
  }
  const result = {pid: process.pid, node: process.version, rows};
  await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
}
