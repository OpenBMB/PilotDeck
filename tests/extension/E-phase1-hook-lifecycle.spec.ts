import assert from "node:assert/strict";
import test from "node:test";

import { HookExecutionEventBus } from "../../src/extension/hooks/events/HookExecutionEventBus.js";
import { AsyncHookRegistry } from "../../src/extension/hooks/execution/AsyncHookRegistry.js";
import { CallbackHookExecutor } from "../../src/extension/hooks/execution/CallbackHookExecutor.js";
import { CommandHookExecutor } from "../../src/extension/hooks/execution/CommandHookExecutor.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import type { PilotDeckHooksSettings } from "../../src/extension/hooks/protocol/settings.js";

const input = {
  event: "PermissionRequest" as const,
  hookInput: {
    event: "PermissionRequest" as const,
    hookEventName: "PermissionRequest" as const,
    sessionId: "phase1-hook-session",
    cwd: "/workspace",
    transcriptPath: "/workspace/transcript.jsonl",
  },
  cwd: "/workspace",
};

test("E-02 disposing an old async registration preserves the replacement", async (t) => {
  const registry = new AsyncHookRegistry();
  t.after(() => registry.dispose());
  const pending = {
    id: "same-id", startedAt: new Date(), hookName: "callback",
    hookEvent: "PermissionRequest" as const, stdout: "", stderr: "", responseDelivered: false,
  };
  const old = registry.register(pending);
  const current = registry.register({ ...pending });
  old.dispose();
  old.dispose();
  assert.equal(current.active, true);
  assert.equal(registry.complete("same-id", { output: { type: "sync" } }), true);
  assert.equal(registry.collectResponses().length, 1);
  current.dispose();
  assert.deepEqual(registry.list(), []);
});

test("E-02 reusing the same hook object still creates independent registrations", async (t) => {
  const registry = new AsyncHookRegistry();
  t.after(() => registry.dispose());
  const hook = {
    id: "same-object", startedAt: new Date(), hookName: "callback",
    hookEvent: "PermissionRequest" as const, stdout: "", stderr: "", responseDelivered: false,
  };
  const old = registry.register(hook);
  const current = registry.register(hook);
  assert.equal(old.active, false);
  old.dispose();
  assert.equal(current.active, true);
  assert.equal(registry.describe(hook.id)?.generation, current.generation);
});

test("E-08 disposing a runtime preserves a borrowed observer bus", async (t) => {
  const bus = new HookExecutionEventBus();
  t.after(() => bus.dispose());
  const events: string[] = [];
  bus.subscribe((event) => events.push(event.type));
  const mainCallbacks = new CallbackHookExecutor();
  mainCallbacks.register("main", () => "done");
  const main = runtimeFor(["main"], mainCallbacks, bus);
  const child = runtimeFor([], new CallbackHookExecutor(), bus);
  t.after(() => main.dispose());
  await child.dispose();
  await main.run(input);
  assert.deepEqual(events, ["started", "response"]);
});

test("E-09 serial cancellation drains the active callback and skips unstarted callbacks", async (t) => {
  const callbacks = new CallbackHookExecutor();
  const started = gate();
  const release = gate();
  const abort = new AbortController();
  const calls: string[] = [];
  callbacks.register("first", async () => {
    calls.push("first-start");
    started.open();
    await release.promise;
    calls.push("first-end");
    return "done";
  });
  callbacks.register("second", () => { calls.push("second"); });
  const runtime = runtimeFor(["first", "second"], callbacks);
  t.after(() => runtime.dispose());
  const run = runtime.run({ ...input, signal: abort.signal });
  await started.promise;
  abort.abort();
  release.open();
  const result = await run;
  assert.deepEqual(calls, ["first-start", "first-end"]);
  assert.deepEqual(result.events.map((event) => event.type), ["started", "response"]);
});

test("E-09 an already cancelled run never starts its first callback", async (t) => {
  const callbacks = new CallbackHookExecutor();
  let calls = 0;
  callbacks.register("first", () => { calls += 1; });
  const runtime = runtimeFor(["first"], callbacks);
  t.after(() => runtime.dispose());
  const abort = new AbortController();
  abort.abort();
  const result = await runtime.run({ ...input, signal: abort.signal });
  assert.equal(calls, 0);
  assert.deepEqual(result.events, []);
});

test("E-22 disposal stops serial admission and waits for an active callback result", async () => {
  const callbacks = new CallbackHookExecutor();
  const started = gate();
  const release = gate();
  let secondCalls = 0;
  callbacks.register("first", async () => {
    started.open();
    await release.promise;
    return "done";
  });
  callbacks.register("second", () => { secondCalls += 1; });
  const runtime = runtimeFor(["first", "second"], callbacks);
  const run = runtime.run(input);
  await started.promise;
  let disposed = false;
  const disposal = runtime.dispose().then(() => { disposed = true; });
  await Promise.resolve();
  assert.equal(disposed, false);
  release.open();
  const result = await run;
  await disposal;
  assert.equal(secondCalls, 0);
  assert.deepEqual(result.events.map((event) => event.type), ["started", "response"]);
  await runtime.dispose();
});

test("E-22 disposal waits for a late async declaration before releasing its registry", async () => {
  const callbacks = new CallbackHookExecutor();
  const registry = new AsyncHookRegistry();
  const started = gate();
  const release = gate();
  callbacks.register("late", async () => {
    started.open();
    await release.promise;
    return { type: "async" };
  });
  const runtime = runtimeFor(["late"], callbacks, undefined, registry);
  // Attach rejection handling before disposal can release the pending callback.
  const run = runtime.run(input).then(
    (value) => ({ status: "fulfilled" as const, value }),
    (reason: unknown) => ({ status: "rejected" as const, reason }),
  );
  await started.promise;
  const disposal = runtime.dispose();
  release.open();
  const outcome = await run;
  await disposal;
  assert.equal(outcome.status, "fulfilled");
  assert.equal(runtime.lifecycleState, "disposed");
  assert.equal(registry.lifecycleState, "disposed");
  assert.deepEqual(registry.list(), []);
});

function runtimeFor(
  names: string[],
  callbacks: CallbackHookExecutor,
  bus?: HookExecutionEventBus,
  registry?: AsyncHookRegistry,
): HookRuntime {
  const settings: PilotDeckHooksSettings = {
    PermissionRequest: [{ hooks: names.map((name) => ({ type: "callback", name })) }],
  };
  return new HookRuntime(settings, undefined, bus, registry, undefined, undefined, undefined, callbacks);
}

for (const output of [{ type: "sync", continue: false }, { type: "sync", decision: "block" }] as const) {
  test(`CM-08 ${"decision" in output ? "decision=block" : "continue=false"} stops subsequent hook handlers`, async t => {
    const callbacks = new CallbackHookExecutor();
    const calls: string[] = [];
    callbacks.register("first", () => { calls.push("first"); return output; });
    callbacks.register("second", () => { calls.push("second"); });
    const runtime = runtimeFor(["first", "second"], callbacks);
    t.after(() => runtime.dispose());
    const result = await runtime.run(input);
    assert.equal(result.effects.some(effect => effect.type === "block"), true);
    assert.deepEqual(calls, ["first"]);
    assert.equal(result.events.filter(event => event.type === "started").length, 1);
  });
}

test("CM-08 a non-blocking handler error preserves serial continuation", async t => {
  const callbacks = new CallbackHookExecutor();
  const calls: string[] = [];
  callbacks.register("first", () => { calls.push("first"); throw new Error("handler failed"); });
  callbacks.register("second", () => { calls.push("second"); });
  const runtime = runtimeFor(["first", "second"], callbacks);
  t.after(() => runtime.dispose());
  const result = await runtime.run(input);
  assert.deepEqual(calls, ["first", "second"]);
  assert.equal(result.nonBlockingErrors.length, 1);
  assert.equal(result.effects.some(effect => effect.type === "block"), false);
});

test("CM-08 command exit2 retains its block and skips the next command", async t => {
  const calls: string[] = [];
  const runtime = new HookRuntime({ PermissionRequest: [{ hooks: [
    { type: "command", command: "block" }, { type: "command", command: "must-not-run" },
  ] }] }, new CommandHookExecutor({
    async execute(options) {
      calls.push(options.command);
      return { stdout: "", stderr: "blocked", exitCode: 2, timedOut: false, durationMs: 0 };
    },
  }));
  t.after(() => runtime.dispose());
  const result = await runtime.run(input);
  assert.deepEqual(calls, ["block"]);
  assert.equal(result.blockingErrors.length, 1);
  assert.equal(result.effects.filter(effect => effect.type === "block").length, 1);
});

test("CM-08 cancellation during a decisive callback drains it and preserves its block", async t => {
  const callbacks = new CallbackHookExecutor();
  const started = gate();
  const release = gate();
  const abort = new AbortController();
  const calls: string[] = [];
  callbacks.register("first", async () => {
    calls.push("first"); started.open(); await release.promise;
    return { type: "sync", continue: false };
  });
  callbacks.register("second", () => { calls.push("second"); });
  const runtime = runtimeFor(["first", "second"], callbacks);
  t.after(() => runtime.dispose());
  const run = runtime.run({ ...input, signal: abort.signal });
  await started.promise;
  abort.abort();
  release.open();
  const result = await run;
  assert.deepEqual(calls, ["first"]);
  assert.equal(result.effects.some(effect => effect.type === "block"), true);
});

test("P0-11 a handler cannot reenter its own runtime but another runtime remains independent", async t => {
  const callbacks = new CallbackHookExecutor();
  const otherCallbacks = new CallbackHookExecutor();
  let calls = 0;
  let otherCalls = 0;
  otherCallbacks.register("other", () => { otherCalls += 1; });
  const other = runtimeFor(["other"], otherCallbacks);
  const runtime = runtimeFor(["handler"], callbacks);
  t.after(() => Promise.all([runtime.dispose(), other.dispose()]));
  callbacks.register("handler", async () => {
    calls += 1;
    if (calls === 1) {
      await assert.rejects(runtime.run(input), /reentrant/i);
      await assert.rejects(runtime.dispose(), /reentrant/i);
      await other.run(input);
    }
    return "done";
  });
  const result = await runtime.run(input);
  assert.deepEqual(result.nonBlockingErrors, []);
  assert.equal(calls, 1);
  assert.equal(otherCalls, 1);
  await runtime.run(input);
  assert.equal(calls, 2);
});

test("P0-11 external runs on one runtime remain serial and cancelled queued runs never invoke handlers", async () => {
  const callbacks = new CallbackHookExecutor();
  const started = gate();
  const release = gate();
  const calls: string[] = [];
  callbacks.register("handler", async ({ hookInput }) => {
    calls.push(`start:${hookInput.sessionId}`);
    if (hookInput.sessionId === "first") {
      started.open();
      await release.promise;
    }
    calls.push(`end:${hookInput.sessionId}`);
  });
  const runtime = runtimeFor(["handler"], callbacks);
  const runInput = (sessionId: string) => ({ ...input, hookInput: { ...input.hookInput, sessionId } });
  const first = runtime.run(runInput("first"));
  await started.promise;
  const abort = new AbortController();
  const cancelled = runtime.run({ ...runInput("cancelled"), signal: abort.signal });
  const second = runtime.run(runInput("second"));
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ["start:first"]);
    abort.abort();
    release.open();
    const [, cancelledResult] = await Promise.all([first, cancelled, second]);
    assert.deepEqual(cancelledResult!.events, []);
    assert.deepEqual(calls, ["start:first", "end:first", "start:second", "end:second"]);
  } finally {
    release.open();
    await Promise.allSettled([first, cancelled, second]);
    await runtime.dispose();
  }
});

test("P0-11 disposal rejects queued runs and shares the active handler drain", async () => {
  const callbacks = new CallbackHookExecutor();
  const started = gate();
  const release = gate();
  let calls = 0;
  callbacks.register("handler", async () => { calls += 1; started.open(); await release.promise; });
  const runtime = runtimeFor(["handler"], callbacks);
  const first = runtime.run(input);
  await started.promise;
  const queued = assert.rejects(runtime.run(input), /draining/);
  const disposal = runtime.dispose();
  assert.equal(runtime.dispose(), disposal);
  let disposed = false;
  void disposal.then(() => { disposed = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(disposed, false);
    assert.equal(calls, 1);
  } finally {
    release.open();
    await Promise.all([first, queued, disposal]);
  }
  assert.equal(calls, 1);
  assert.equal(runtime.lifecycleState, "disposed");
});

function gate(): { promise: Promise<void>; open(): void } {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}
