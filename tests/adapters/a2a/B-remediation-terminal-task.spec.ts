import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { createProjectId } from "../../../src/pilot/paths.js";
import { readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import { ChainModel, createChainFixture, requestText, textResponse } from "../../sdk/E-phase2-chain-fixture.js";

test("terminal task rejects another message unchanged while the same context can create a new task", { timeout: 30000 }, async () => {
  const model = new ChainModel(async function* (_request, index) { yield* textResponse(`completed ${index}`); });
  const fixture = await createChainFixture("B-terminal-task", model, false);
  const scope = await createA2AServerScope({ token: "fixture", projectRoot: fixture.root, skills: [] });
  const registration = join(fixture.pilotHome, "projects", createProjectId(scope.projectRoot));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), scope.projectRoot);
  const server = await startA2AServer({ scope, gateway: fixture.local.gateway,
    prepare: (sessionKey, skills) => fixture.local.prepareA2AServerSession({ sessionKey,
      projectKey: scope.projectRoot, workspaceCwd: scope.projectRoot, skills }),
    facts: { read: (...args) => fixture.local.registry.readA2AServerTask(...args),
      admit: input => fixture.local.registry.admitA2AServerTask(input),
      append: fact => fixture.local.registry.appendA2AServerTaskEvent(fact) },
  });
  const rpc = async (message: unknown) => {
    const response = await fetch(server.endpoint, { method: "POST", signal: AbortSignal.timeout(10000),
      headers: { authorization: "Bearer fixture", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message } }) });
    return response.json();
  };
  try {
    const first = await rpc({ messageId: "first", role: "ROLE_USER", parts: [{ text: "Private first task input" }] });
    assert.equal(first.error, undefined, JSON.stringify(first));
    const task = first.result.task;
    assert.equal(task.status.state, "TASK_STATE_COMPLETED");
    await server.dispose();
    const before = await readAgentProjectSessionPersistence({ projectRoot: scope.projectRoot,
      pilotHome: fixture.pilotHome, sessionId: task.id });
    const reopened = await startA2AServer({ scope, gateway: fixture.local.gateway,
      prepare: (sessionKey, skills) => fixture.local.prepareA2AServerSession({ sessionKey,
        projectKey: scope.projectRoot, workspaceCwd: scope.projectRoot, skills }),
      facts: { read: (...args) => fixture.local.registry.readA2AServerTask(...args),
        admit: input => fixture.local.registry.admitA2AServerTask(input),
        append: fact => fixture.local.registry.appendA2AServerTaskEvent(fact) },
    });
    const nextRpc = async (message: unknown) => {
      const response = await fetch(reopened.endpoint, { method: "POST", signal: AbortSignal.timeout(10000),
        headers: { authorization: "Bearer fixture", "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message } }) });
      return response.json();
    };
    try {
      const rejected = await nextRpc({ messageId: "forbidden", role: "ROLE_USER", taskId: task.id,
        contextId: task.contextId, parts: [{ text: "Append to terminal task" }] });
      assert.equal(rejected.error?.code, -32004);
      assert.equal(model.requests.length, 1);
      assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: scope.projectRoot,
        pilotHome: fixture.pilotHome, sessionId: task.id })).entries, before.entries);
      const next = await nextRpc({ messageId: "second", role: "ROLE_USER", contextId: task.contextId,
        referenceTaskIds: [task.id], parts: [{ text: "New explicit task input" }] });
      assert.equal(next.error, undefined, JSON.stringify(next));
      assert.notEqual(next.result.task.id, task.id);
      assert.equal(next.result.task.contextId, task.contextId);
      assert.equal(next.result.task.status.state, "TASK_STATE_COMPLETED");
      assert.equal(model.requests.length, 2);
      assert.ok(requestText(model.requests[1]).includes("New explicit task input"));
      assert.ok(!requestText(model.requests[1]).includes("Private first task input"), "references do not grant implicit history copying");
      assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: scope.projectRoot,
        pilotHome: fixture.pilotHome, sessionId: task.id })).entries, before.entries);
    } finally { await reopened.dispose(); }
  } finally { await server.dispose(); await fixture.dispose(); }
});
