import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createNodeExecutionWorldBundle, type ExecutionWorldBackgroundTasks } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import type { PilotDeckBackgroundBashTask } from "../../src/task/protocol/types.js";
import type { BackgroundTaskCompletionHandler } from "../../src/task/runtime/BackgroundTaskCompletionEvents.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

test("structural task provider reaches CLI tool, session completion and SDK control consumers", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-task-port-"));
  await writeFile(join(root, "pilotdeck.yaml"), `
schemaVersion: 1
agent:
  model: test/test
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
`);
  const handlers = new Set<BackgroundTaskCompletionHandler>();
  const created = gate();
  const stopped = gate();
  const calls: string[] = [];
  let disposals = 0;
  const task: PilotDeckBackgroundBashTask = {
    taskId: "structural", type: "local_bash", kind: "bash", command: "fixture", cwd: root,
    sessionId: "session", status: "running", startedAt: new Date(0), outputBytes: 4,
    completionStatusSentInAttachment: false, lastReportedTotalLines: 0, isBackgrounded: true, interrupted: false,
  };
  const port: ExecutionWorldBackgroundTasks = {
    async start(spec) { calls.push("start"); assert.equal(spec.sessionId, task.sessionId); return task; },
    get(id) { calls.push("get"); return id === task.taskId ? task : undefined; },
    list() { calls.push("list"); return [task]; },
    getOutput() { calls.push("output"); return { content: "done", nextOffset: 4, totalBytes: 4, truncated: false }; },
    async wait() { calls.push("wait"); await stopped.promise; return { task, timedOut: false, outcome: "completed", waitedMs: 1 }; },
    async stop() {
      calls.push("stop");
      task.status = "cancelled";
      for (const handler of handlers) handler({
        taskId: task.taskId, sessionId: task.sessionId, status: "cancelled", outputPreview: "done", totalBytes: 4,
        startedAt: new Date(0).toISOString(), endedAt: new Date(1).toISOString(),
      });
      stopped.open();
    },
    subscribeCompletionEvents(handler) {
      calls.push("subscribe"); handlers.add(handler);
      let active = true;
      return { get active() { return active; }, dispose() { active = false; handlers.delete(handler); } };
    },
    async dispose() { disposals++; handlers.clear(); },
  };
  assert.equal(Object.getPrototypeOf(port), Object.prototype);
  assert.equal("waitFor" in port, false);
  const local = createLocalGateway({
    projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "fixture", async generate() { return null; } }),
    executionWorldBundleFactory: () => {
      const native = createNodeExecutionWorldBundle();
      return { ...native, backgroundTasks: port, async dispose() { await port.dispose(); await native.dispose(); } };
    },
    __testAgentLoopFactory: ({ dependencies }) => ({
      snapshotFileState: () => ({}),
      async *run(input) {
        const context = { sessionId: "session", turnId: "run", cwd: root, permissionMode: "bypassPermissions", permissionContext: {} } as PilotDeckToolRuntimeContext;
        const tools = dependencies.tools.registry;
        const started = await tools.get("task_create")!.execute({ command: "fixture" }, context);
        assert.equal((started.data as { taskId: string }).taskId, task.taskId);
        created.open();
        const waited = await tools.get("task_wait")!.execute({ taskId: task.taskId }, context);
        assert.equal((waited.data as { content: string }).content, "done");
        const result = {
          type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          finalMessage: { role: "assistant" as const, content: [{ type: "text" as const, text: "ok" }] },
          stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date(0).toISOString(), completedAt: new Date(1).toISOString(),
        };
        yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
        return { result, messages: input.turn.messages };
      },
    }),
  });
  t.after(async () => { stopped.open(); await local.dispose(); await rm(root, { recursive: true, force: true }); });
  const events: { type: string; event?: string }[] = [];
  const running = (async () => {
    for await (const event of local.gateway.submitTurn({ sessionKey: "session", runId: "run", channelKey: "test", message: "test" })) events.push(event);
  })();
  try {
    await created.promise;
    assert.ok(handlers.size > 0, "actual session composition must subscribe");
    assert.deepEqual(await local.gateway.backgroundTasks!({ sessionKey: "session", projectKey: root, taskId: task.taskId }), { backgrounded: false, reason: "no_foreground_tasks" });
    await assert.rejects(local.gateway.stopBackgroundTask!({ sessionKey: "foreign", projectKey: root, taskId: task.taskId }), /not owned/);
    assert.deepEqual(await local.gateway.stopBackgroundTask!({ sessionKey: "session", projectKey: root, taskId: task.taskId }), { stopped: true, status: "cancelled" });
    await running;
    assert.ok(events.some(event => event.type === "agent_status" && event.event === "background_task_completed"));
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.ok(["start", "get", "list", "wait", "output", "stop", "subscribe"].every(call => calls.includes(call)));
    await local.gateway.closeSession({ sessionKey: "session", reason: "test" });
    assert.equal(handlers.size, 0);
    assert.equal(disposals, 0, "session consumer must not dispose project task producer");
    await local.dispose();
    assert.equal(disposals, 1);
  } finally {
    stopped.open();
    await running;
  }
});
