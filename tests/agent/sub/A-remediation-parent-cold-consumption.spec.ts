import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resumeAgentSession } from "../../../src/session/resume/resumeAgentSession.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";

test("a real child notice is consumed once by a cold parent and is absent after a second cold restore", { timeout: 45000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-parent-cold-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const worker = spawn(process.execPath, ["--import", "tsx", "tests/agent/sub/fixtures/A-remediation-parent-worker.ts", root],
    { cwd: process.cwd(), env: { ...process.env, NODE_OPTIONS: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "";
  worker.stdout.on("data", chunk => { stdout += chunk; });
  worker.stderr.on("data", chunk => { stderr += chunk; });
  const exit = await new Promise<number | null>((resolve, reject) => { worker.once("error", reject); worker.once("exit", resolve); });
  assert.equal(exit, 0, stderr);
  const evidence = JSON.parse(stdout.trim().split("\n").at(-1)!);
  assert.equal(evidence.modelCalls, 1);
  const childBytes = await readFile(evidence.childPath, "utf8");
  let parentCalls = 0;
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
    parentCalls++;
    const result = { type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
      stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
      startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
    yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
    return { result, messages: input.turn.messages };
  } };
  const options = { sessionId: "parent", projectStorage: { projectRoot: root, pilotHome: root },
    config: { provider: "fixture", model: "local", cwd: root, isSubagent: true, permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    dependencies: { router: {} as never, tools: { registry: { list: () => [] } as never } }, __agentLoopFactory: () => loop };
  const first = await resumeAgentSession(options);
  const pending = first.handle.pendingTurns();
  assert.equal(pending.length, 1);
  const item = pending[0];
  assert.equal((item.submitOptions.metadata?.subagentResultReference as { childSessionId: string }).childSessionId, evidence.childSessionId);
  const confirmed = await first.handle.followup(item.input, { ...item.submitOptions, itemId: item.itemId, turnId: item.turnId });
  assert.deepEqual(confirmed, { itemId: item.itemId, turnId: item.turnId });
  await first.handle.whenIdle();
  assert.equal(parentCalls, 1);
  await first.handle.dispose();
  const second = await resumeAgentSession(options);
  assert.deepEqual(second.handle.pendingTurns(), []);
  await second.handle.whenIdle();
  assert.equal(parentCalls, 1);
  await second.handle.dispose();
  const storage = createAgentProjectSessionStorage({ ...options.projectStorage, sessionId: "parent" });
  const history = (await storage.restore()).entries;
  await storage.dispose();
  assert.equal(history.filter(entry => entry.type === "agent_turn_enqueued").length, 1);
  const starts = history.filter(entry => entry.type === "turn_started");
  assert.equal(starts.length, 1);
  assert.equal(starts[0].type === "turn_started" && starts[0].inboxItemId, item.itemId);
  assert.equal(history.filter(entry => entry.type === "turn_result").length, 1);
  assert.equal(await readFile(evidence.childPath, "utf8"), childBytes);
});
