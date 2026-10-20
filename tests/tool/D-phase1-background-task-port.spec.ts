import assert from "node:assert/strict";
import test from "node:test";
import { bindNsjailBackgroundTasks } from "../../src/sandbox/nsjail/NsjailBackgroundTasks.js";
import type { TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import type { PilotDeckBackgroundBashTask } from "../../src/task/protocol/types.js";
import type { BackgroundTaskCompletionEvent, BackgroundTaskCompletionHandler } from "../../src/task/runtime/BackgroundTaskCompletionEvents.js";
import type { WaitTaskResult } from "../../src/task/runtime/BackgroundTaskPort.js";
import {
  createExecutionWorldBundle,
  createNodeExecutionWorldBundle,
  type ExecutionWorldBackgroundTasks,
} from "../../src/tool/execution-world/ExecutionWorldBundle.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function taskProvider() {
  const task: PilotDeckBackgroundBashTask = {
    taskId: "structural-task", type: "local_bash", kind: "bash", command: "fixture", cwd: "/workspace",
    status: "running", completionStatusSentInAttachment: false, lastReportedTotalLines: 0,
    isBackgrounded: true, interrupted: false, startedAt: new Date(0), outputBytes: 0,
  };
  const handlers = new Set<BackgroundTaskCompletionHandler>();
  const waiting = deferred<WaitTaskResult>();
  const disposing = deferred<void>();
  const released = deferred<void>();
  let disposals = 0;
  let emitOnStart = false;
  const event: BackgroundTaskCompletionEvent = {
    taskId: task.taskId, status: "completed", outputPreview: "", totalBytes: 0,
    startedAt: new Date(0).toISOString(), endedAt: new Date(1).toISOString(),
  };
  const emit = (value = event) => { for (const handler of handlers) handler(value); };
  const port: ExecutionWorldBackgroundTasks = {
    async start(spec) {
      task.sessionId = spec.sessionId;
      if (emitOnStart) emit();
      return task;
    },
    list: () => [task],
    get: (id) => id === task.taskId ? task : undefined,
    getOutput: () => ({ content: "", nextOffset: 0, totalBytes: 0, truncated: false }),
    wait: () => waiting.promise,
    stop: async () => {},
    subscribeCompletionEvents(handler) {
      handlers.add(handler);
      let active = true;
      return {
        get active() { return active; },
        dispose() { active = false; handlers.delete(handler); },
      };
    },
    async dispose() {
      disposals++;
      handlers.clear();
      disposing.resolve();
      await released.promise;
    },
  };
  return {
    port, task, waiting, disposing, released, emit,
    get disposals() { return disposals; },
    get subscribers() { return handlers.size; },
    completeDuringStart() { emitOnStart = true; },
  };
}

function binding(generation: number): TrustedSessionBinding {
  return {
    sessionKey: "session", sandboxKey: "sandbox", generation,
    storage: { workspace: "/workspace", home: "/home", temp: "/tmp" },
    policy: { network: "deny" },
  };
}

test("non-class task provider preserves subscriptions and world-owned disposal waits for accepted calls", async () => {
  const fixture = taskProvider();
  assert.equal(Object.getPrototypeOf(fixture.port), Object.prototype);
  const native = createNodeExecutionWorldBundle();
  const world = createExecutionWorldBundle({ ...native, backgroundTasks: fixture.port });
  try {
    assert.equal(await world.backgroundTasks.start({ command: "fixture", cwd: "/workspace" }), fixture.task);
    let completions = 0;
    const subscription = world.backgroundTasks.subscribeCompletionEvents(() => { completions++; });
    fixture.emit();
    assert.equal(completions, 1);
    subscription.dispose();
    subscription.dispose();
    assert.equal(subscription.active, false);
    assert.equal(fixture.subscribers, 0);
    fixture.emit();
    assert.equal(completions, 1);

    const waiting = world.backgroundTasks.wait(fixture.task.taskId);
    const closing = world.dispose();
    assert.equal(world.dispose(), closing);
    let closed = false;
    void closing.then(() => { closed = true; });
    await fixture.disposing.promise;
    assert.equal(fixture.disposals, 1);
    await assert.rejects(world.backgroundTasks.wait(fixture.task.taskId), /closed/);
    assert.throws(() => world.backgroundTasks.subscribeCompletionEvents(() => {}), /closed/);
    fixture.released.resolve();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(closed, false);
    const result: WaitTaskResult = { task: fixture.task, timedOut: false, outcome: "completed", waitedMs: 1 };
    fixture.waiting.resolve(result);
    assert.equal(await waiting, result);
    await closing;
    assert.equal(closed, true);
    assert.equal(fixture.disposals, 1);
  } finally {
    fixture.released.resolve();
    fixture.waiting.resolve({ task: fixture.task, timedOut: false, outcome: "completed", waitedMs: 0 });
    await world.dispose();
    await native.dispose();
  }
});

test("structural nsjail binding filters completion and rejects stale generation including in-flight wait", async () => {
  const fixture = taskProvider();
  let generation = 1;
  const bound = bindNsjailBackgroundTasks(fixture.port, binding(1), () => {
    if (generation !== 1) throw new Error("stale generation");
  });
  let completions = 0;
  const subscription = bound.subscribeCompletionEvents(() => { completions++; });
  fixture.completeDuringStart();
  await bound.start({ command: "fixture", cwd: "/workspace", sessionId: "untrusted" });
  assert.equal(fixture.task.sessionId, "session");
  assert.equal(completions, 1);
  fixture.emit({
    taskId: "foreign", status: "completed", outputPreview: "", totalBytes: 0,
    startedAt: new Date(0).toISOString(), endedAt: new Date(1).toISOString(),
  });
  assert.equal(completions, 1);
  assert.deepEqual(bound.list(), [fixture.task]);
  const replacement = bindNsjailBackgroundTasks(fixture.port, binding(2), () => {});
  assert.equal(replacement.get(fixture.task.taskId), undefined);

  const waiting = assert.rejects(bound.wait(fixture.task.taskId), /stale generation/);
  generation = 2;
  fixture.waiting.resolve({ task: fixture.task, timedOut: false, outcome: "completed", waitedMs: 1 });
  await waiting;
  assert.throws(() => bound.get(fixture.task.taskId), /stale generation/);
  await assert.rejects(bound.start({ command: "late", cwd: "/workspace" }), /stale generation/);
  fixture.emit();
  assert.equal(completions, 1);
  subscription.dispose();
  assert.equal(fixture.subscribers, 0);
  assert.equal(fixture.disposals, 0);
});
