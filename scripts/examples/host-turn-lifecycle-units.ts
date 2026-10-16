import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner, type AgentLoopRunner, type HostTurnStage } from "../../src/agent/turn/TurnRunner.js";
import type { LifecycleUnitEvent } from "../../src/agent/lifecycle/lifecycleUnits.js";
import type { AgentTurnResult } from "../../src/agent/protocol/result.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { LifecycleRuntime } from "../../src/lifecycle/index.js";

async function runExample(failSave: boolean, failInputHook = false) {
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run(input) {
      const result: AgentTurnResult = {
        sessionId: input.turn.sessionId, turnId: input.turn.turnId, type: "success", stopReason: "completed",
        usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-15T00:00:00.000Z", completedAt: "2026-10-15T00:00:01.000Z",
      };
      yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
      return { result, messages: input.turn.messages };
    },
  };
  class Writer extends InMemoryTranscriptWriter {
    override recordTurnResult(sessionId: string, turnId: string, result: AgentTurnResult) {
      if (failSave) throw new Error("Example result storage unavailable");
      return super.recordTurnResult(sessionId, turnId, result);
    }
  }
  const hooks = new LifecycleRuntime();
  if (failInputHook) hooks.dispatch = async () => { throw new Error("Example input hook failed"); };
  const session = new AgentSession({
    sessionId: "example-session",
    turnRunner: new TurnRunner(loop, new Writer(), undefined, undefined, hooks,
      { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false }),
  });
  const events: LifecycleUnitEvent<HostTurnStage>[] = [];
  const publicTerminals: string[] = [];
  const unsubscribe = session.subscribeUnitEvents(event => { events.push(event); });
  let error: string | undefined;
  try {
    for await (const event of session.submit({ type: "text", text: "Example input" }, {
      turnId: failSave ? "example-save-failure" : "example-success",
      execution: { runId: failSave ? "example-run-failure" : "example-run-success" },
    })) {
      if (event.type === "turn_completed" || event.type === "session_ended") publicTerminals.push(event.type);
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
    if (!failSave) throw cause;
  } finally { unsubscribe(); }
  if (failSave && !error) throw new Error("Expected example persistence failure");
  return {
    scenario: failSave ? "result persistence failure" : failInputHook ? "input hook failure" : "normal completion",
    units: session.describeUnits(), events, publicTerminals, status: session.snapshot().status,
    messages: session.snapshot().messages, error,
  };
}

process.stdout.write(`${JSON.stringify({
  coverage: "Host start, input and final submission; Loop units and sidecar events are not aggregated",
  scenarios: [await runExample(false), await runExample(false, true), await runExample(true)],
}, null, 2)}\n`);
