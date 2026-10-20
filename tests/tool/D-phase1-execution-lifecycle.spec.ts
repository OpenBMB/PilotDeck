import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { SessionExecutionLease } from "../../src/sandbox/SessionExecutionLease.js";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createExecutionWorldBundle, createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createNodeExecutionWorkspacePort } from "../../src/tool/execution-world/NodeExecutionWorkspacePort.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function binding(sessionKey = "a"): TrustedSessionBinding {
  return {
    sessionKey, sandboxKey: Buffer.from(sessionKey).toString("base64url"), generation: 1,
    storage: { workspace: "/sessions/workspace", home: "/sessions/home", temp: "/sessions/tmp" },
    policy: { network: "deny" },
  };
}

function provider(createSession: SessionExecutionProvider["createSession"], dispose = async () => {}): SessionExecutionProvider {
  return { id: "fixture", contractVersion: 1, probe: async () => ({ ready: true, providerId: "fixture" }), createSession, dispose };
}

function handle(dispose = async () => {}): SessionExecutionHandle {
  const world = createNodeExecutionWorldBundle();
  return {
    sandboxKey: "YQ", generation: 1, guestCwd: "/workspace", world,
    stop: async () => {},
    dispose: async () => { await dispose(); await world.dispose(); },
  };
}

test("Host closes active handles before provider shutdown and shares cleanup", async () => {
  const child = spawn(process.execPath, ["-e", "process.stdout.write('ready');setInterval(()=>{},1000)"], { stdio: ["ignore", "pipe", "ignore"] });
  const exited = once(child, "exit");
  await once(child.stdout!, "data");
  const events: string[] = [];
  let disposals = 0;
  const host = new SessionExecutionProviderHost(provider(async () => ({
    ...handle(async () => { disposals++; child.kill(); await exited; events.push("handle"); }),
    stop: async () => { events.push("stop"); },
  }), async () => { events.push("provider"); }), { network: "deny" });
  try {
    const active = await host.createSession(binding());
    await Promise.all([host.dispose(), host.dispose(), active.dispose()]);
    assert.equal(disposals, 1);
    assert.equal(child.exitCode !== null || child.signalCode !== null, true);
    assert.ok(events.indexOf("handle") < events.indexOf("provider"));
    assert.throws(() => host.createSession(binding("b")), /disposed/);
  } finally {
    child.kill("SIGKILL");
    await exited;
  }
});

test("Host rejects a late handle only after its cleanup has completed", async () => {
  const created = deferred<SessionExecutionHandle>();
  const cleanup = deferred<void>();
  const cleanupStarted = deferred<void>();
  let disposals = 0;
  let providerDisposed = false;
  const host = new SessionExecutionProviderHost(provider(() => created.promise, async () => { providerDisposed = true; }), { network: "deny" });
  const acquiring = host.createSession(binding());
  const rejected = assert.rejects(acquiring, (error: unknown) => error instanceof Error && "code" in error && error.code === "session_closed");
  let closed = false;
  const closing = host.dispose().then(() => { closed = true; });
  created.resolve(handle(async () => { disposals++; cleanupStarted.resolve(); await cleanup.promise; }));
  await cleanupStarted.promise;
  assert.equal(closed, false);
  assert.equal(providerDisposed, false);
  cleanup.resolve();
  await Promise.all([closing, rejected]);
  assert.equal(disposals, 1);
  assert.equal(providerDisposed, true);
});

test("Host drains replacement providers despite synchronous cleanup failures", async () => {
  let secondDisposed = 0;
  let handlesDisposed = 0;
  const first = provider(async () => handle(async () => { handlesDisposed++; }), () => { throw new Error("provider failure"); });
  const second = provider(async () => handle(async () => { handlesDisposed++; }), async () => { secondDisposed++; });
  const host = new SessionExecutionProviderHost(first, { network: "deny" });
  await host.createSession(binding());
  host.replace(second, { network: "deny" });
  await host.createSession(binding("b"));
  await assert.rejects(host.dispose(), AggregateError);
  await assert.rejects(host.dispose(), AggregateError);
  assert.equal(handlesDisposed, 2);
  assert.equal(secondDisposed, 1);
});

test("a failed handle drain keeps its sandbox key reserved", async () => {
  let creates = 0;
  const resource = handle(async () => { throw new Error("worker did not drain"); });
  const host = new SessionExecutionProviderHost(provider(async () => { creates++; return resource; }), { network: "deny" });
  const active = await host.createSession(binding());
  await assert.rejects(active.dispose(), /did not drain/);
  await assert.rejects(host.createSession({ ...binding(), generation: 2 }), (error: unknown) =>
    error instanceof Error && "code" in error && error.code === "session_conflict");
  assert.equal(creates, 1);
  await assert.rejects(host.dispose(), AggregateError);
  await resource.world.dispose();
});

test("lease release awaits late creation and shares Host handle cleanup", async () => {
  const created = deferred<SessionExecutionHandle>();
  const cleanup = deferred<void>();
  const entered = deferred<void>();
  let disposals = 0;
  const host = new SessionExecutionProviderHost(provider(() => created.promise), { network: "deny" });
  const lease = new SessionExecutionLease(host, binding());
  const acquiring = assert.rejects(lease.acquire(), /closed/);
  let released = false;
  const releasing = lease.release().then(() => { released = true; });
  created.resolve(handle(async () => { disposals++; entered.resolve(); await cleanup.promise; }));
  await entered.promise;
  const closing = host.dispose();
  assert.equal(released, false);
  cleanup.resolve();
  await Promise.all([acquiring, releasing, closing]);
  await lease.release();
  assert.equal(disposals, 1);
});

test("native world rejects new work while draining and after dispose", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-d-world-"));
  const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
  try {
    const running = world.subprocess.executeFile!({ executable: process.execPath, args: ["-e", "setTimeout(()=>{},40)"], cwd: root, timeoutMs: 5000 });
    const closing = world.dispose();
    const attempts = () => [
      world.fs.writeText(join(root, "late"), "late"),
      world.shell.execute({ command: "touch late-shell", cwd: root, timeoutMs: 5000 }),
      world.subprocess.executeFile!({ executable: process.execPath, args: ["-e", ""], cwd: root, timeoutMs: 5000 }),
      world.detachedShell.start({ command: "true", cwd: root }),
      world.attachmentDelivery.stat(root),
      world.codeRuntime.resolveExecutable([process.execPath]),
      world.executionWorkspace.create(),
      world.executeCodeSandbox.port.prepare({ executable: process.execPath, args: [], cwd: root, env: {}, policy: { mode: "danger-full-access", workspaceRoot: root } }),
      world.backgroundTasks.start({ command: "true", cwd: root }),
    ];
    await Promise.all(attempts().map((call) => assert.rejects(call, /closed/)));
    assert.throws(() => world.planStorage.ensureDirectory(join(root, "late-plan")), /closed/);
    assert.throws(() => world.executionTransport.create(), /closed/);
    assert.throws(() => world.executeCodeSandbox.resolvePolicy({ workspaceRoot: root, executionRoot: root }), /closed/);
    await Promise.all([running, closing]);
    await Promise.all(attempts().map((call) => assert.rejects(call, /closed/)));
  } finally {
    await world.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test("world awaits an accepted file call and still drains after a provider disposal throws", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-d-world-file-"));
  const inner = createNodeExecutionWorldBundle();
  const entered = deferred<void>();
  const release = deferred<void>();
  let taskDisposed = false;
  const world = createExecutionWorldBundle({
    ...inner,
    fs: { ...inner.fs, async writeText(...args) { entered.resolve(); await release.promise; return inner.fs.writeText(...args); } },
    codeRuntime: { ...inner.codeRuntime, dispose() { throw new Error("code cleanup"); } },
    backgroundTasks: new Proxy(inner.backgroundTasks, { get(target, key) { if (key === "dispose") return async () => { taskDisposed = true; }; const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value; } }),
  });
  try {
    const writing = world.fs.writeText(join(root, "accepted"), "ok");
    await entered.promise;
    let closed = false;
    const closing = assert.rejects(world.dispose(), /code cleanup/).then(() => { closed = true; });
    await Promise.resolve();
    assert.equal(closed, false);
    release.resolve();
    await Promise.all([writing, closing]);
    assert.equal(taskDisposed, true);
    assert.equal(await readFile(join(root, "accepted"), "utf8"), "ok");
  } finally {
    release.resolve();
    await inner.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test("world shutdown settles an outstanding background waiter and fences old workspaces", async () => {
  const world = createNodeExecutionWorldBundle();
  const workspace = await world.executionWorkspace.create();
  try {
    const task = await world.backgroundTasks.start({ command: "sleep 30", cwd: workspace.root });
    const waiting = world.backgroundTasks.wait(task.taskId);
    const closing = world.dispose();
    await assert.rejects(workspace.writeText("late", "late"), /closed/);
    const [completed] = await Promise.all([waiting, closing]);
    assert.ok(completed);
    assert.notEqual(completed.task.status, "running");
    await assert.rejects(world.backgroundTasks.wait(task.taskId), /closed/);
  } finally {
    await world.dispose();
    await workspace.cleanup();
  }
});

test("world drains a detached start that resolves after shutdown began", async () => {
  const entered = deferred<void>();
  const release = deferred<void>();
  const world = createNodeExecutionWorldBundle({
    forceSandbox: true,
    sandboxPort: {
      async prepare(request) {
        entered.resolve();
        await release.promise;
        return request;
      },
    },
  });
  try {
    const starting = world.detachedShell.start({ command: "sleep 30", cwd: tmpdir() });
    await entered.promise;
    let closed = false;
    const closing = world.dispose().then(() => { closed = true; });
    await Promise.resolve();
    assert.equal(closed, false);
    release.resolve();
    const detached = await starting;
    await closing;
    await detached.exit;
    assert.equal(closed, true);
  } finally {
    release.resolve();
    await world.dispose();
  }
});

test("a composed session drains replaced attachment operations before releasing its generation", async () => {
  const inner = createNodeExecutionWorldBundle();
  const entered = deferred<void>();
  const release = deferred<void>();
  let disposals = 0;
  const world = createExecutionWorldBundleWithOwner({
    ...inner,
    attachmentDelivery: {
      ...inner.attachmentDelivery,
      async importBytes() {
        entered.resolve();
        await release.promise;
        return { path: "/session/imported", size: 1 };
      },
    },
  }, async () => { disposals++; await inner.dispose(); });
  const importing = world.attachmentDelivery.importBytes!("input", Buffer.from("x"));
  await entered.promise;
  let closed = false;
  const closing = world.dispose().then(() => { closed = true; });
  await Promise.resolve();
  assert.equal(closed, false);
  await assert.rejects(world.attachmentDelivery.importBytes!("late", Buffer.from("x")), /closed/);
  release.resolve();
  await Promise.all([importing, closing]);
  await world.dispose();
  assert.equal(disposals, 1);
});

test("workspace cleanup waits for already accepted writes", async () => {
  const workspace = await createNodeExecutionWorkspacePort().create();
  const writing = workspace.writeText("accepted", "x".repeat(1024 * 1024));
  const cleaning = workspace.cleanup();
  try {
    await assert.rejects(workspace.writeText("late", "late"), /cleaning|cleaned/);
    await Promise.all([writing, cleaning]);
    await assert.rejects(readFile(join(workspace.root, "accepted")), { code: "ENOENT" });
  } finally {
    await workspace.cleanup();
  }
});

test("execution signal cancellation waits for a real foreground child exit before world disposal", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-d-foreground-cancel-"));
  const releasePath = join(root, "release-exit");
  const controller = new AbortController();
  const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access", executionSignal: controller.signal });
  const ready = deferred<void>();
  const stopping = deferred<void>();
  let childPid: number | undefined;
  let output = "";
  let operationFinished = false;
  let disposalFinished = false;
  const running = world.subprocess.executeFile!({
    executable: process.execPath,
    args: ["-e", `
      const fs = require("node:fs");
      let stopping = false;
      process.on("SIGTERM", () => { stopping = true; process.stdout.write("STOPPING\\n"); });
      setInterval(() => {
        if (stopping && fs.existsSync(process.argv[1])) process.exit(0);
      }, 5);
      process.stdout.write("READY:" + process.pid + "\\n");
    `, releasePath],
    cwd: root,
    timeoutMs: 5_000,
    onStdout(chunk) {
      output += chunk;
      const match = /READY:(\d+)/.exec(output);
      if (match) { childPid = Number(match[1]); ready.resolve(); }
      if (output.includes("STOPPING\n")) stopping.resolve();
    },
  });
  const result = running.then(
    () => { operationFinished = true; return undefined; },
    error => { operationFinished = true; return error; },
  );
  let closing: Promise<void> | undefined;
  try {
    await ready.promise;
    controller.abort();
    closing = world.dispose().then(() => { disposalFinished = true; });
    await stopping.promise;
    assert.equal(operationFinished, false);
    assert.equal(disposalFinished, false);
    assert.ok(childPid);
    process.kill(childPid, 0);
    await assert.rejects(world.subprocess.executeFile!({
      executable: process.execPath, args: ["-e", ""], cwd: root, timeoutMs: 1_000,
    }), /closed/);
    await writeFile(releasePath, "exit");
    const [error] = await Promise.all([result, closing]);
    assert.match(String(error), /aborted/);
    assert.equal(disposalFinished, true);
    assert.throws(() => process.kill(childPid!, 0), { code: "ESRCH" });
  } finally {
    await writeFile(releasePath, "exit");
    controller.abort();
    await Promise.allSettled([result, closing ?? world.dispose()]);
    await rm(root, { recursive: true, force: true });
  }
});
