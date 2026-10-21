import assert from "node:assert/strict";
import test from "node:test";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewayTurnCompletionFence } from "../../src/gateway/client/GatewayTurnCompletionFence.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../src/agent/session/AgentSession.js";
import type { AgentSubmitOptions } from "../../src/agent/protocol/input.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import type { GatewayTurnReplacementCoordinatorPort } from "../../src/gateway/client/GatewayTurnReplacementCoordinatorPort.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("exact cancellation waits original session finally; wrong run and no active are zero abort", async t => {
  const started = gate(); const aborted = gate(); const inFinally = gate(); const release = gate();
  let aborts = 0; let submits = 0;
  const session = { sessionId: "s", snapshot: () => ({ messages: [] }),
    abort() { aborts++; aborted.resolve(); },
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      submits++;
      try {
        yield { type: "input_accepted", sessionId: "s", turnId: options.turnId!, messages: [] };
        started.resolve(); await aborted.promise;
        yield { type: "turn_completed", sessionId: "s", turnId: options.turnId!,
          result: { type: "aborted", stopReason: "aborted_streaming", usage: {}, errors: [] } };
      } finally { inFinally.resolve(); await release.promise; }
    },
  } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
  const gateway = new InProcessGateway(router);
  t.after(async () => { release.resolve(); await gateway.dispose(); });
  const events: GatewayEvent[] = [];
  const running = (async () => { for await (const event of gateway.submitTurn({ sessionKey: "s", runId: "r", channelKey: "test", message: "hello" })) events.push(event); })();
  await started.promise;
  assert.equal((await gateway.abortTurnWithConfirmation({ sessionKey: "s", runId: "old" })).request, "turn_mismatch");
  assert.equal(aborts, 0);
  let confirmed = false;
  const cancel = gateway.abortTurnWithConfirmation({ sessionKey: "s", runId: "r" }).then(value => { confirmed = true; return value; });
  await inFinally.promise;
  assert.equal(confirmed, false);
  assert.equal(router.activeTurnRunId("s"), "r");
  release.resolve();
  assert.deepEqual(await cancel, { sessionKey: "s", runId: "r", request: "requested", cleanup: "normal_path_completed" });
  await running;
  assert.equal(submits, 1); assert.equal(aborts, 1);
  assert.equal(events.at(-1)?.type, "turn_completed");
  assert.equal((await gateway.abortTurnWithConfirmation({ sessionKey: "s", runId: "r" })).request, "no_active_turn");
  assert.equal(aborts, 1);
});

test("timeout EOF completes old fence but exact confirmation remains unknown while pump is held", async t => {
  const started = gate(); const aborted = gate(); const release = gate(); const exited = gate();
  const fence = new GatewayTurnCompletionFence();
  const session = { sessionId: "s", snapshot: () => ({ messages: [] }), abort() { aborted.resolve(); },
    async *submit() { started.resolve(); try { await release.promise; } finally { exited.resolve(); } },
  } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
  const gateway = new InProcessGateway(router, { turnCompletionFence: fence });
  t.after(async () => { release.resolve(); await exited.promise; await gateway.dispose(); });
  const running = (async () => { for await (const _event of gateway.submitTurn({ sessionKey: "s", runId: "r", channelKey: "test", message: "hello", timeoutMs: 30 })) { /* consume */ } })();
  await started.promise;
  const handle = fence.capture("s", "r")!;
  const cancel = gateway.abortTurnWithConfirmation({ sessionKey: "s", runId: "r" });
  await aborted.promise; await running;
  await handle.done;
  assert.equal((await cancel).cleanup, "unknown");
  release.resolve(); await exited.promise;
});

test("pump-before-setup throw and early consumer return always settle confirmation unknown", async t => {
  for (const mode of ["retain-throw", "early-return", "post-success-throw"] as const) {
    const fence = new GatewayTurnCompletionFence(); const started = gate(); const release = gate();
    const session = { sessionId: "s", snapshot: () => ({ messages: [] }), abort() {}, recordAgentStatusMessage: async () => true,
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        yield { type: "input_accepted", sessionId: "s", turnId: options.turnId!, messages: [] };
        started.resolve(); await release.promise;
        yield { type: "turn_completed", sessionId: "s", turnId: options.turnId!, result: { type: "success", stopReason: "completed", usage: {} } };
        if (mode === "post-success-throw") throw new Error("trailing pump failure");
      },
    } as unknown as AgentSession;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
    const gateway = new InProcessGateway(router, { turnCompletionFence: fence,
      ...(mode === "retain-throw" ? { createTurnObservation: () => ({ retainProducer() { throw new Error("retain failed"); } }) as never } : {}) });
    t.after(async () => { release.resolve(); await gateway.dispose(); });
    const iterator = gateway.submitTurn({ sessionKey: "s", runId: "r", channelKey: "test", message: "hello" })[Symbol.asyncIterator]();
    if (mode === "retain-throw") {
      await assert.rejects(iterator.next(), /retain failed/);
      assert.equal(await fence.capture("s", "r")!.confirmation, "unknown");
    } else {
      await iterator.next(); await started.promise;
      const handle = fence.capture("s", "r")!;
      release.resolve();
      if (mode === "early-return") await iterator.return!();
      else while (!(await iterator.next()).done) { /* consume */ }
      assert.equal(await handle.confirmation, "unknown");
    }
  }
});

test("lease release failures and claimed replacements cannot receive normal confirmation", async t => {
  for (const mode of ["lease-failure", "claimed"] as const) {
    const started = gate(); const release = gate(); const fence = new GatewayTurnCompletionFence();
    const session = { sessionId: "s", snapshot: () => ({ messages: [] }), abort() {},
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        yield { type: "input_accepted", sessionId: "s", turnId: options.turnId!, messages: [] };
        started.resolve(); await release.promise;
        yield { type: "turn_completed", sessionId: "s", turnId: options.turnId!, result: { type: "success", stopReason: "completed", usage: {} } };
      },
    } as unknown as AgentSession;
    const replacement = { claimForSubmit: () => "claimed", hasTranscriptWriteReservation: () => false,
      releaseSubmitClaim() {}, async commitAcceptedInput() {}, async completeSubmit() {}, dispose() {},
    } as unknown as GatewayTurnReplacementCoordinatorPort;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
    const gateway = new InProcessGateway(router, { turnCompletionFence: fence,
      ...(mode === "lease-failure" ? { resolveUploadedAttachments: async () => ({ attachments: [], async release() { throw new Error("lease failed"); } }) }
        : { turnReplacementCoordinator: replacement }) });
    t.after(async () => { release.resolve(); await gateway.dispose(); });
    const running = (async () => { for await (const _event of gateway.submitTurn({ sessionKey: "s", projectKey: "/project", runId: "r", channelKey: "test", message: "hello",
      ...(mode === "lease-failure" ? { uploadedAttachments: [{ uploadId: "fixture" }] } : {}) })) { /* consume */ } })();
    await started.promise; const handle = fence.capture("s", "r")!;
    release.resolve(); await running;
    assert.equal(await handle.confirmation, "unknown");
  }
});

test("pump finally rejection settles confirmation unknown instead of stranding the consumer", async t => {
  const started = gate(); const release = gate(); let ending = false;
  class FailingFence extends GatewayTurnCompletionFence {
    override isCurrent(sessionKey: string, handle: Parameters<GatewayTurnCompletionFence["isCurrent"]>[1]) {
      if (ending) throw new Error("pump finally failure");
      return super.isCurrent(sessionKey, handle);
    }
  }
  const fence = new FailingFence();
  const session = { sessionId: "s", snapshot: () => ({ messages: [] }), abort() {},
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      yield { type: "input_accepted", sessionId: "s", turnId: options.turnId!, messages: [] };
      started.resolve(); await release.promise; ending = true;
    },
  } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
  const gateway = new InProcessGateway(router, { turnCompletionFence: fence });
  t.after(async () => { release.resolve(); await gateway.dispose(); });
  const running = (async () => { for await (const _event of gateway.submitTurn({ sessionKey: "s", runId: "r", channelKey: "test", message: "hello" })) { /* consume */ } })();
  await started.promise; const handle = fence.capture("s", "r")!;
  release.resolve(); await running;
  assert.equal(await handle.confirmation, "unknown");
});

test("fence abort synchronous reentry never aborts a replacement run", async () => {
  const fence = new GatewayTurnCompletionFence();
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => assert.fail("not needed") });
  router.beginTurn("s", "old");
  const old = fence.begin("s", "old"); let aborts = 0;
  router.abort = async () => { aborts++; };
  old.signal.addEventListener("abort", () => { router.endTurn("s", "old"); router.beginTurn("s", "new"); fence.begin("s", "new"); });
  const gateway = new InProcessGateway(router, { turnCompletionFence: fence });
  const result = await gateway.abortTurnWithConfirmation({ sessionKey: "s", runId: "old" });
  assert.equal(result.request, "turn_mismatch"); assert.equal(result.cleanup, "unknown");
  assert.equal(aborts, 0); assert.equal(router.activeTurnRunId("s"), "new");
  fence.settleConfirmation(old, "unknown");
  await gateway.dispose();
});

test("missing exact confirmation capability does not claim a cancellation request was sent", async () => {
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => assert.fail("not needed") });
  router.beginTurn("s", "r"); let aborts = 0; router.abort = async () => { aborts++; };
  const native = new GatewayTurnCompletionFence();
  const gateway = new InProcessGateway(router, { turnCompletionFence: {
    begin: native.begin.bind(native), isCurrent: native.isCurrent.bind(native), cancel: native.cancel.bind(native),
    complete: native.complete.bind(native), waitForCompletion: native.waitForCompletion.bind(native),
  } });
  await assert.rejects(gateway.abortTurnWithConfirmation({ sessionKey: "s", runId: "r" }), { code: "CAPABILITY_UNAVAILABLE" });
  assert.equal(aborts, 0); await gateway.dispose();
});
