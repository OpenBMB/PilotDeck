import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { resumeAgentSession } from "../../../src/session/resume/resumeAgentSession.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";

function gate() { let open!: () => void; const promise = new Promise<void>(resolve => { open = resolve; }); return { promise, open }; }
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
async function seed(t: TestContext, pending = false) {
  const root = await mkdtemp(join(tmpdir(), "b-feature-loaded-run-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "loaded" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordSessionMetadata("loaded", "scope", { sessionScope: { version: 1, projectRoot: root, workspaceCwd: root } });
  await storage.transcript.recordSessionEvent("loaded", "old", { type: "turn_started" });
  await storage.transcript.recordAcceptedInput("loaded", "old", [{ role: "user", content: [{ type: "text", text: "old input" }] }]);
  await storage.transcript.recordDurableMessage("loaded", "old", { role: "assistant", content: [{ type: "text", text: "old answer" }] });
  if (!pending) await storage.transcript.recordTurnResult("loaded", "old", result("old"));
  await storage.dispose();
  return { root, options };
}
function result(turnId: string, aborted = false) {
  return { type: aborted ? "aborted" as const : "success" as const, sessionId: "loaded", turnId,
    stopReason: aborted ? "aborted_streaming" as const : "completed" as const,
    usage: {}, permissionDenials: [], turns: 1, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
}
function options(root: string, loop: AgentLoopRunner) {
  return { sessionId: "loaded", projectStorage: { projectRoot: root, pilotHome: root },
    requireExisting: { sessionId: "loaded", projectRoot: root, workspaceCwd: root },
    config: { provider: "fixture", model: "fixture", cwd: root, permissionMode: "default" as const,
      permissionContext: { mode: "default" as const, cwd: root, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() } },
    __agentLoopFactory: () => loop };
}

test("loaded native session executes only new input and keeps one original terminal per turn", async t => {
  const f = await seed(t);
  const seen: string[] = [];
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
    seen.push(input.turn.turnId);
    assert.ok(JSON.stringify(input.turn.messages).includes("old answer"));
    const message = { role: "assistant" as const, content: [{ type: "text" as const, text: "new answer" }] };
    await input.host!.persistence!.onDurableMessage!(message);
    return { result: result(input.turn.turnId), messages: [...input.turn.messages, message] };
  } };
  const resumed = await resumeAgentSession(options(f.root, loop));
  t.after(async () => { await resumed.handle.dispose(); await rm(f.root, { recursive: true, force: true }); });
  const events: AgentEvent[] = [];
  for await (const event of resumed.handle.submit({ type: "text", text: "new input" }, { turnId: "new" })) events.push(event);
  assert.deepEqual(seen, ["new"]);
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
  await resumed.handle.dispose();
  const history = await readAgentProjectSessionPersistence(f.options);
  assert.deepEqual(history.entries.filter(entry => entry.type === "turn_result").map(entry => entry.turnId), ["old", "new"]);
  assert.equal(history.entries.filter(entry => entry.type === "accepted_input" && entry.turnId === "old").length, 1);
});

test("loaded session cancel and dispose wait for original run cleanup", async t => {
  const f = await seed(t), entered = gate(), aborted = gate(), cleanup = gate();
  let disposed = false;
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
    input.execution!.abortSignal!.addEventListener("abort", aborted.open, { once: true });
    entered.open(); await aborted.promise; await cleanup.promise;
    return { result: result(input.turn.turnId, true), messages: input.turn.messages };
  } };
  const resumed = await resumeAgentSession(options(f.root, loop));
  t.after(async () => { await resumed.handle.dispose(); await rm(f.root, { recursive: true, force: true }); });
  const running = (async () => { const events: AgentEvent[] = [];
    for await (const event of resumed.handle.submit({ type: "text", text: "cancel this" }, { turnId: "cancelled" })) events.push(event);
    return events;
  })();
  await entered.promise;
  const closing = resumed.handle.dispose("loaded_cancel").then(() => { disposed = true; });
  await aborted.promise; await tick(); assert.equal(disposed, false);
  cleanup.open(); const events = await running; await closing;
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
  assert.equal(resumed.handle.state, "disposed");
  const history = await readAgentProjectSessionPersistence(f.options);
  const terminals = history.entries.filter(entry => entry.type === "turn_result" && entry.turnId === "cancelled");
  assert.equal(terminals.length, 1);
  if (terminals[0]?.type === "turn_result") assert.equal(terminals[0].result.type, "aborted");
});

test("unresolved load rejects before executing or replaying old input", async t => {
  const f = await seed(t, true);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  let calls = 0;
  const before = await readAgentProjectSessionPersistence(f.options);
  await assert.rejects(resumeAgentSession(options(f.root, {
    snapshotFileState: () => ({}), async *run() { calls++; throw new Error("must not execute"); },
  })), { code: "session_execution_unresolved" });
  assert.equal(calls, 0);
  assert.deepEqual((await readAgentProjectSessionPersistence(f.options)).entries, before.entries);
});
