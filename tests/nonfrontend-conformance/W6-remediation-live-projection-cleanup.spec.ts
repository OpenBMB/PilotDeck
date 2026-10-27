import assert from "node:assert/strict";
import test from "node:test";
import { GatewaySessionLiveProjectionBundle } from "../../src/gateway/GatewaySessionLiveProjectionBundle.js";

for (const refuseOwnership of [false, true]) {
  test(`session live projection drains throwing disposers ${refuseOwnership ? 'during ownership rollback' : 'on scope cleanup'}`, () => {
    const hookFailure = new Error("hook disposer failed");
    const taskFailure = new Error("task disposer failed");
    const ownershipFailure = new Error("scope closed");
    const disposed: string[] = [];
    let cleanup!: () => void | Promise<void>;
    const bundle = new GatewaySessionLiveProjectionBundle({ sessionKey: "session",
      scope: { own(dispose) { if (refuseOwnership) throw ownershipFailure; cleanup = dispose; },
        liveEvents: { publish: async () => {}, subscribe: () => ({ dispose() { disposed.push("projection"); } }) } },
      hookExecutionEvents: { subscribeHookExecutionEvents: () => ({ dispose() { disposed.push("hook"); throw hookFailure; } }) },
      backgroundTaskCompletionEvents: { subscribeCompletionEvents: () => ({ dispose() { disposed.push("task"); throw taskFailure; } }) },
      emit: () => true,
    });
    if (refuseOwnership) {
      assert.throws(() => bundle.attach(), error => error instanceof AggregateError && error.errors[0] === ownershipFailure
        && error.errors[1] instanceof AggregateError && error.errors[1].errors.includes(hookFailure) && error.errors[1].errors.includes(taskFailure));
      assert.deepEqual(disposed, ["task", "hook", "projection"]);
    } else {
      bundle.attach();
      assert.throws(() => cleanup(), error => error instanceof AggregateError && error.errors.includes(hookFailure) && error.errors.includes(taskFailure));
      assert.deepEqual(disposed, ["task", "hook"]);
    }
  });
}
