import assert from "node:assert/strict";
import test from "node:test";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { SessionMetadataStore } from "../../src/session/metadata/SessionMetadataStore.js";
import { markModelCleanupFailure } from "../../src/model/streaming/cleanupErrorSource.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";

function gate<T>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject };
}

test("AgentSession ACP cancellation preserves one native Error reason through title drain", async () => {
  const entered = gate<void>(), cleanup = gate<void>();
  const transcript = new InMemoryTranscriptWriter();
  const metadata = new SessionMetadataStore({ transcript, sessionId: "session" });
  let signal: AbortSignal | undefined;
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
    const turnSignal = input.execution?.abortSignal;
    assert.ok(turnSignal);
    await new Promise<void>(resolve => turnSignal.addEventListener("abort", () => resolve(), { once: true }));
    return { messages: input.turn.messages, result: { type: "aborted", sessionId: "session", turnId: input.turn.turnId,
      stopReason: "aborted_tools", usage: {}, permissionDenials: [], turns: 0,
      startedAt: "2026-10-21T00:00:00Z", completedAt: "2026-10-21T00:00:00Z" } };
  } };
  const runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
    { metadataStore: metadata, autoGenerateSessionTitle: true, sessionTitleProvider: { providerId: "controlled",
      async generate(input) {
        signal = input.signal; entered.resolve();
        await new Promise<void>(resolve => input.signal.addEventListener("abort", () => resolve(), { once: true }));
        await cleanup.promise; throw input.signal.reason;
      } } });
  const session = new AgentSession({ sessionId: "session", turnRunner: runner });
  const eventTypes: string[] = [];
  const running = (async () => { for await (const event of session.submit({ type: "text", text: "title request" })) eventTypes.push(event.type); })();
  await entered.promise; session.abort("acp_cancel");
  const reason = signal!.reason; assert.ok(reason instanceof DOMException); assert.equal(reason.name, "AbortError");
  session.abort("second-reason"); assert.equal(signal!.reason, reason);
  await running;
  assert.equal(eventTypes.includes("turn_failed"), false);
  assert.equal(eventTypes.filter(type => type === "turn_completed").length, 1);
  let closed = false; const closing = session.dispose().then(() => { closed = true; });
  await new Promise<void>(resolve => setImmediate(resolve)); assert.equal(closed, false);
  cleanup.resolve(); await closing; assert.equal(closed, true);
});
function contains(error: unknown, target: unknown): boolean {
  return error === target || (error instanceof AggregateError && error.errors.some(item => contains(item, target)));
}
for (const mode of ["expected", "foreign-abort", "ordinary", "cleanup", "marked-reason", "aggregate-reason"] as const) {
  test(`title cancellation classifies exact reason only and drains before release: ${mode}`, async t => {
    const entered = gate<void>(), cleanup = gate<void>();
    const cancellation = mode === "aggregate-reason" ? new AggregateError([new Error("original cleanup")], "cancel aggregate")
      : new DOMException("acp_cancel", "AbortError");
    const foreign = new DOMException("acp_cancel", "AbortError");
    const cleanupError = new Error("original cleanup failure");
    const ordinary = new Error("original provider failure");
    const source = new AbortController();
    const order: string[] = []; const logs: Record<string, unknown>[] = [];
    t.mock.method(process.stderr, "write", ((value: unknown) => {
      for (const line of String(value).split("\n").filter(Boolean)) { try { logs.push(JSON.parse(line)); } catch {} }
      return true;
    }) as typeof process.stderr.write);
    const transcript = Object.assign(new InMemoryTranscriptWriter(), { async close() { order.push("transcript"); } });
    const metadata = new SessionMetadataStore({ transcript, sessionId: "session" });
    const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async dispose() { order.push("loop"); }, async *run(input) {
      await new Promise<void>(resolve => source.signal.addEventListener("abort", () => resolve(), { once: true }));
      return { messages: input.turn.messages, result: { type: "success", sessionId: "session", turnId: "turn",
        stopReason: "completed", usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-21T00:00:00Z", completedAt: "2026-10-21T00:00:00Z" } };
    } };
    let providerSignal: AbortSignal | undefined;
    const runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
      { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
      { metadataStore: metadata, autoGenerateSessionTitle: true, sessionTitleProvider: { providerId: "controlled",
        async generate({ signal }) {
          providerSignal = signal; entered.resolve();
          await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
          await cleanup.promise;
          if (mode === "cleanup") throw new AggregateError([signal.reason, cleanupError], "cancel and cleanup failed");
          if (mode === "marked-reason") throw markModelCleanupFailure(signal.reason);
          if (mode === "foreign-abort") throw foreign;
          if (mode === "ordinary") throw ordinary;
          throw signal.reason;
        } } });
    const iterator = runner.run({ sessionId: "session", turnId: "turn", messages: [], abortSignal: source.signal,
      input: { type: "text", text: "title request" } });
    const running = (async () => { while (!(await iterator.next()).done) { /* Drain the cancelled turn. */ } })();
    await entered.promise;
    source.abort(cancellation);
    assert.equal(providerSignal?.reason, cancellation);
    await running;
    let settled = false;
    const closing = runner.dispose(); assert.equal(runner.dispose(), closing);
    const observed = closing.then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false); assert.deepEqual(order, []);
    cleanup.resolve(); const error = await observed;
    if (mode === "expected") assert.equal(error, undefined);
    else {
      assert.ok(error instanceof AggregateError);
      assert.equal(contains(error, mode === "foreign-abort" ? foreign : mode === "ordinary" ? ordinary : mode === "cleanup" ? cleanupError : cancellation), true);
      if (mode === "cleanup") assert.equal(contains(error, cancellation), true);
    }
    const pending = logs.filter(log => log.operation === "src/agent/turn/TurnRunner.ts:809 TurnRunner.maybeGenerateSessionTitle.pending");
    assert.equal(pending.length, 1); assert.equal(pending[0].level, mode === "expected" ? "debug" : "warn");
    assert.equal(metadata.getSnapshot().aiTitle, undefined); assert.deepEqual(order, ["transcript", "loop"]);
  });
}
