import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { BackgroundTaskRuntime } from "../../src/task/runtime/BackgroundTaskRuntime.js";
import { resolveDefaultCommandShell } from "../../src/runtime/commandShell.js";

class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  // A fake child has no Windows process tree. Exercise its kill hook rather
  // than sending taskkill to an unrelated native PID.
  readonly pid = process.platform === 'win32' ? undefined : 4242;
  readonly kills: Array<string | undefined> = [];
  unrefCalled = false;

  constructor(private readonly autoExitOnKill = false) {
    super();
  }

  unref(): void {
    this.unrefCalled = true;
  }

  kill(signal?: string): boolean {
    this.kills.push(signal);
    if (this.autoExitOnKill) {
      queueMicrotask(() => this.finish(null, signal ?? "SIGTERM"));
    }
    return true;
  }

  finish(code: number | null = 0, signal: string | null = null): void {
    this.emit("exit", code, signal);
  }
}

test("BackgroundTaskRuntime retains a partial Chinese character between live reads", async () => {
  const child = new FakeChild();
  const runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never });
  const task = await runtime.start({ command: "synthetic", cwd: process.cwd(), sessionId: "s1", agentId: "a1" });
  const bytes = Buffer.from("\u4f1a\n\u8bae");
  child.stdout.write(bytes.subarray(0, 5));
  const first = runtime.getOutput(task.taskId, 0);
  assert.equal(first.content, "\u4f1a\n");
  assert.equal(first.nextOffset, 4);
  child.stdout.write(bytes.subarray(5));
  child.finish(0);
  await runtime.waitFor(task.taskId);
  assert.equal(runtime.getOutput(task.taskId, first.nextOffset).content, "\u8bae");
});

test("BackgroundTaskRuntime tracks output and emits one completion", async () => {
  const child = new FakeChild();
  let invocation: { command: string; args: string[]; options: Record<string, unknown> } | undefined;
  const env = { ...process.env, PILOTDECK_TEST_SHELL: "background" };
  const completions: unknown[] = [];
  const runtime = new BackgroundTaskRuntime({
    spawn: ((command: string, args: string[], options: Record<string, unknown>) => {
      invocation = { command, args, options };
      return child;
    }) as never,
    now: () => new Date("2026-08-23T00:00:00.000Z"),
    onCompletion: (event) => completions.push(event),
  });

  const task = await runtime.start({ command: "echo ok", cwd: "/tmp", env, sessionId: "s1", agentId: "a1" });
  assert.equal(task.status, "running");
  assert.equal(task.pid, child.pid);
  assert.equal(child.unrefCalled, true);
  const expectedShell = resolveDefaultCommandShell({ env });
  assert.equal(invocation?.command, expectedShell.shell);
  assert.deepEqual(invocation?.args, expectedShell.args("echo ok"));
  assert.equal(invocation?.options.shell, undefined);
  assert.equal(invocation?.options.cwd, "/tmp");
  assert.equal(invocation?.options.env, env);
  assert.equal(invocation?.options.detached, process.platform !== 'win32');
  assert.equal(invocation?.options.windowsVerbatimArguments, expectedShell.windowsVerbatimArguments);

  child.stdout.write("hello\n");
  child.stderr.write("warning\n");
  assert.equal(runtime.getOutput(task.taskId, 0).content, "hello\nwarning\n");

  child.finish(0);
  await runtime.waitFor(task.taskId);
  assert.equal(runtime.get(task.taskId)?.status, "completed");
  assert.equal(completions.length, 1);
  assert.match(String((completions[0] as { outputPreview: string }).outputPreview), /warning/);
});

test("BackgroundTaskRuntime marks non-zero exit as failed and filters list", async () => {
  const child = new FakeChild();
  const runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never });
  const task = await runtime.start({ command: "false", cwd: "/tmp", agentId: "agent-a", kind: "watch" as never });
  child.finish(2);
  await runtime.waitFor(task.taskId);

  assert.equal(runtime.list({ status: "failed" }).length, 1);
  assert.equal(runtime.list({ status: "running" }).length, 0);
  assert.equal(runtime.list({ agentId: "other" }).length, 0);
});

test("BackgroundTaskRuntime handles spawn errors without throwing or losing completion", async () => {
  const completions: unknown[] = [];
  const runtime = new BackgroundTaskRuntime({
    maxTasks: 1,
    spawn: (() => { throw new Error("spawn unavailable"); }) as never,
    onCompletion: (event) => completions.push(event),
  });

  const task = await runtime.start({ command: "missing", cwd: "/tmp" });
  assert.equal(task.status, "failed");
  assert.equal(runtime.getOutput(task.taskId, 0).content, "spawn error: spawn unavailable\n");
  assert.equal(completions.length, 1);

  const next = await runtime.start({ command: "missing again", cwd: "/tmp" });
  assert.equal(next.status, "failed");
  assert.equal(runtime.list().length, 2);
  assert.equal(completions.length, 2);
});

test("BackgroundTaskRuntime supports abort waits and idempotent stop", async () => {
  const child = new FakeChild();
  const runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never });
  const task = await runtime.start({ command: "sleep", cwd: "/tmp" });
  const controller = new AbortController();
  controller.abort();
  const waited = await runtime.wait(task.taskId, { abortSignal: controller.signal });
  assert.equal(waited?.outcome, "aborted");

  child.finish(null, "SIGTERM");
  await runtime.stop(task.taskId);
  await runtime.stop(task.taskId);
  assert.equal(runtime.get(task.taskId)?.status, "cancelled");
  assert.deepEqual(child.kills, []);
});

test("BackgroundTaskRuntime enforces the task limit and stops by agent", async () => {
  const children = [new FakeChild(), new FakeChild()];
  let index = 0;
  const runtime = new BackgroundTaskRuntime({ maxTasks: 1, spawn: (() => children[index++]) as never });
  const first = await runtime.start({ command: "one", cwd: "/tmp", agentId: "a1" });
  await assert.rejects(() => runtime.start({ command: "two", cwd: "/tmp" }), /max tasks/);

  const stopPromise = runtime.killForAgent("a1");
  assert.deepEqual(children[0].kills, ["SIGTERM"]);
  await assert.rejects(() => runtime.start({ command: "two", cwd: "/tmp" }), /max tasks/);
  children[0].finish(null, "SIGTERM");
  await stopPromise;
  assert.equal(first.status, "cancelled");

  const second = await runtime.start({ command: "two", cwd: "/tmp" });
  assert.equal(second.status, "running");
  assert.equal(runtime.get(first.taskId)?.status, "cancelled");
  children[1].finish();
});

for (const exitCode of [0, 1]) {
  test(`BackgroundTaskRuntime reuses a slot after exit ${exitCode} while preserving history`, async () => {
    const children: FakeChild[] = [];
    const runtime = new BackgroundTaskRuntime({
      maxTasks: 2,
      spawn: (() => {
        const child = new FakeChild();
        children.push(child);
        return child;
      }) as never,
    });
    const spec = { command: "echo output", cwd: process.cwd() };
    const starts = await Promise.allSettled([
      runtime.start(spec), runtime.start(spec), runtime.start(spec),
    ]);
    assert.deepEqual(starts.map((result) => result.status), ["fulfilled", "fulfilled", "rejected"]);
    assert.equal(children.length, 2);
    const first = runtime.list()[0];
    children[0].stdout.write("output\n");
    children[0].finish(exitCode);
    await runtime.waitFor(first.taskId);

    const replacement = await runtime.start(spec);
    assert.equal(replacement.status, "running");
    assert.equal(runtime.list({ status: "running" }).length, 2);
    assert.equal(runtime.list().length, 3);
    assert.equal(runtime.get(first.taskId)?.status, exitCode === 0 ? "completed" : "failed");
    assert.equal(runtime.getOutput(first.taskId, 0).content, "output\n");
    await assert.rejects(() => runtime.start(spec), /max tasks \(2\) exceeded/);
    assert.equal(children.length, 3);
    children[1].finish();
    children[2].finish();
  });
}

test("BackgroundTaskRuntime runs more than 32 real tasks sequentially", { timeout: 30_000 }, async (t) => {
  const alive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(alive));
  const runtime = new BackgroundTaskRuntime();
  t.after(() => runtime.killAll());
  for (let index = 0; index < 33; index++) {
    const task = await runtime.start({ command: "echo done", cwd: process.cwd() });
    const result = await runtime.wait(task.taskId, { timeoutMs: 5_000 });
    assert.equal(result?.outcome, "completed");
    assert.equal(result?.task.status, "completed");
    assert.equal(runtime.list({ status: "running" }).length, 0);
  }
  assert.equal(runtime.list({ status: "completed" }).length, 33);
});

test("BackgroundTaskRuntime covers timeout, abort, unknown task and kill-all cleanup", async (t) => {
  // Real children keep Node alive; these EventEmitter fakes do not. The runtime's
  // unref'ed wait timeout must still be exercised when this file runs by itself.
  const alive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(alive));
  const first = new FakeChild(true);
  const second = new FakeChild(true);
  let index = 0;
  const runtime = new BackgroundTaskRuntime({
    spawn: (() => [first, second][index++]) as never,
    onCompletion: () => { throw new Error("notification sink failed"); },
    completionPreviewBytes: 0,
  });
  const task = await runtime.start({ command: "one", cwd: "/tmp", agentId: "a" });
  assert.equal(await runtime.wait("missing"), undefined);
  await assert.rejects(() => runtime.waitFor("missing"), /Unknown taskId/);
  assert.throws(() => runtime.getOutput("missing", 0), /Unknown taskId/);
  const timeout = await runtime.wait(task.taskId, { timeoutMs: 1 });
  assert.equal(timeout?.outcome, "timeout");
  await runtime.stop(task.taskId);

  const next = await runtime.start({ command: "two", cwd: "/tmp", agentId: "b" });
  const controller = new AbortController();
  const pending = runtime.wait(next.taskId, { abortSignal: controller.signal });
  controller.abort();
  const aborted = await pending;
  assert.ok(aborted);
  assert.equal(aborted.outcome, "aborted");
  await runtime.killAll();
  assert.equal(runtime.get(next.taskId)?.status, "cancelled");
  await assert.rejects(() => runtime.stop("missing"), /Unknown taskId/);
});

test("background waits, stop and notifications wait for asynchronous execution bookkeeping", async () => {
  const child = new FakeChild();
  let release!: () => void;
  const bookkeeping = new Promise<void>(resolve => { release = resolve; });
  let captured = false, notifications = 0, waited = false, stopped = false;
  const runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never, onCompletion: () => { notifications++; } });
  const task = await runtime.start({ command: "write", cwd: "/tmp", onSettled: async () => {
    await bookkeeping; captured = true;
  } });
  child.finish();
  const waiting = runtime.waitFor(task.taskId).then(() => { assert.equal(captured, true); waited = true; });
  const stopping = runtime.stop(task.taskId).then(() => { assert.equal(captured, true); stopped = true; });
  await Promise.resolve();
  assert.equal(waited, false); assert.equal(stopped, false); assert.equal(notifications, 0);
  release(); await Promise.all([waiting, stopping]);
  assert.equal(notifications, 1);
});

test("background bookkeeping runs once after spawn failure and propagates errors to waiters", async () => {
  let captured = 0;
  const failed = new BackgroundTaskRuntime({ spawn: (() => { throw new Error("spawn failed"); }) as never });
  const task = await failed.start({ command: "write", cwd: "/tmp", onSettled: async () => { captured++; } });
  await failed.waitFor(task.taskId); assert.equal(captured, 1); assert.equal(task.status, "failed");
  const child = new FakeChild(), runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never });
  const writer = await runtime.start({ command: "write", cwd: "/tmp", onSettled: async () => { throw new Error("backup failed"); } });
  child.finish();
  await assert.rejects(runtime.waitFor(writer.taskId), /backup failed/);
});

test("background stderr cannot split a Chinese stdout character", async () => {
  const child = new FakeChild();
  const runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never });
  const task = await runtime.start({ command: "synthetic", cwd: process.cwd() });
  const bytes = Buffer.from("\u4f1a\u8bae\n");
  child.stdout.write(bytes.subarray(0, 2));
  child.stderr.write("warning\n");
  child.stdout.write(bytes.subarray(2));
  child.finish();
  await runtime.waitFor(task.taskId);
  assert.equal(runtime.getOutput(task.taskId, 0).content, "warning\n\u4f1a\u8bae\n");
});

test("Windows background tasks preserve split legacy Chinese and UTF-8 across pages", {
  skip: process.platform !== "win32",
}, async () => {
  const child = new FakeChild();
  const runtime = new BackgroundTaskRuntime({ spawn: (() => child) as never });
  const task = await runtime.start({ command: "synthetic", cwd: process.cwd() });
  child.stdout.write(Buffer.from("c2a9", "hex"));
  child.stdout.write(Buffer.from("bbe1", "hex"));
  child.stderr.write("\u7ea7");
  child.finish();
  await runtime.waitFor(task.taskId);
  const first = runtime.getOutput(task.taskId, 0, 5);
  assert.equal(first.content, "\u6f0f");
  assert.equal(runtime.getOutput(task.taskId, first.nextOffset).content, "\u4f1a\u7ea7");
});
