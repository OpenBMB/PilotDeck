import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../src/agent/session/AgentSession.js";
import type { AgentSubmitOptions } from "../../src/agent/protocol/input.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewayTurnCompletionFence } from "../../src/gateway/client/GatewayTurnCompletionFence.js";

const guardLog = "gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1716";
const pumpLog = "gateway/client/InProcessGateway.InProcessGateway.submitTurn:1782";
function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const mode of ["guard", "pump"] as const) {
  test(`${mode} settlement failure warns with original safe identity and awaits cleanup before unknown confirmation`, async t => {
    const started = gate(); const release = gate(); const enteredFailure = gate(); const releaseFailure = gate();
    const failure = Object.assign(new Error("private-persistence-message"), { code: "STORAGE_FAILED" });
    const records: RuntimeRecord[] = []; let ending = false; let statusFailures = 0; let aborts = 0;
    class FailingFence extends GatewayTurnCompletionFence {
      override isCurrent(sessionKey: string, handle: Parameters<GatewayTurnCompletionFence["isCurrent"]>[1]) {
        if (mode === "pump" && ending) throw failure;
        return super.isCurrent(sessionKey, handle);
      }
    }
    const fence = new FailingFence();
    const session = { sessionId: "s", snapshot: () => ({ messages: [] }), abort() { aborts++; },
      async recordAgentStatusMessage(_turnId: string, status: { event: string }) {
        if (status.event === "run_policy_stopped") {
          statusFailures++; enteredFailure.resolve(); await releaseFailure.promise; throw failure;
        }
        return true;
      },
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        yield { type: "input_accepted", sessionId: "s", turnId: options.turnId!, messages: [] };
        started.resolve(); await release.promise;
        if (mode === "guard") yield { type: "turn_continued", sessionId: "s", turnId: options.turnId!, reason: "model_error" };
        else { enteredFailure.resolve(); await releaseFailure.promise; ending = true; }
      },
    } as unknown as AgentSession;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
    const gateway = new InProcessGateway(router, { turnCompletionFence: fence,
      resolveRunPolicy: () => ({ failureGuard: { enabled: true, modelFailureLimit: 1, toolFailureLimits: {}, toolLabels: {} } }),
    });
    t.after(async () => { release.resolve(); releaseFailure.resolve(); await gateway.dispose(); });
    const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
    let settled = false;
    const running = observation.run(async () => {
      for await (const _event of gateway.submitTurn({ sessionKey: "s", runId: "r", channelKey: "test", message: "hello" })) { /* drain */ }
      settled = true;
    });
    await started.promise; const handle = fence.capture("s", "r")!;
    assert.ok(handle.confirmation);
    let confirmed = false; void handle.confirmation.then(() => { confirmed = true; });
    release.resolve(); await enteredFailure.promise;
    assert.equal(settled, false); assert.equal(confirmed, false); assert.equal(router.activeTurnRunId("s"), "r");
    releaseFailure.resolve(); await running;
    assert.equal(await handle.confirmation, "unknown");
    const rows = records.filter(record => record.name === (mode === "guard" ? guardLog : pumpLog));
    assert.equal(rows.length, 1); assert.equal(rows[0].data.level, "warn");
    assert.deepEqual(rows[0].data.fields, { runId: "r", sessionId: "s", error: { name: "Error", code: "STORAGE_FAILED" } });
    assert.equal(JSON.stringify(rows).includes("private-persistence-message"), false);
    assert.equal(statusFailures, mode === "guard" ? 1 : 0); assert.equal(aborts, mode === "guard" ? 1 : 0);
    assert.equal(router.activeTurnRunId("s"), undefined);
  });
}

test("settlement logger and stderr failure preserve original pump cause, unknown confirmation and cleanup", async t => {
  const started = gate(); const release = gate(); const failure = new Error("original-pump-failure");
  let ending = false; let loggerCalls = 0;
  class FailingFence extends GatewayTurnCompletionFence {
    override isCurrent(sessionKey: string, handle: Parameters<GatewayTurnCompletionFence["isCurrent"]>[1]) {
      if (ending) throw failure;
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
  const observation = new RuntimeObservation({});
  observation.logger = () => ({ log() { loggerCalls++; throw new Error("logger-failed"); } });
  const write = process.stderr.write;
  const writes: string[] = [];
  process.stderr.write = ((value: unknown) => { writes.push(String(value)); throw new Error("stderr-failed"); }) as typeof write;
  try {
    const running = observation.run(async () => {
      for await (const _event of gateway.submitTurn({ sessionKey: "s", runId: "r", channelKey: "test", message: "hello" })) { /* drain */ }
    });
    await started.promise; const handle = fence.capture("s", "r")!;
    release.resolve(); await running;
    assert.equal(await handle.confirmation, "unknown");
    assert.equal(router.activeTurnRunId("s"), undefined);
    assert.equal(loggerCalls, 2); assert.deepEqual(writes, ["[pilotdeck] catch diagnostic unavailable\n", "[pilotdeck] catch diagnostic unavailable\n"]);
  } finally { process.stderr.write = write; }
});
