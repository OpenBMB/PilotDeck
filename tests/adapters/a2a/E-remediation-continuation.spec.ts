import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createProjectId } from "../../../src/pilot/paths.js";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { ChainModel, createChainFixture, requestText, textResponse, toolResponse } from "../../sdk/E-phase2-chain-fixture.js";

test("executing native input drains before cold continuation, terminal task stays fixed and a new context task accepts followup", { timeout: 30000 }, async () => {
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("request_user_input", { prompt: "Which project value?" });
    else yield* textResponse(`completed ${index}`);
  });
  const fixture = await createChainFixture("a2a-executing-input", model, false);
  let server: Awaited<ReturnType<typeof startA2AServer>> | undefined;
  const scope = await createA2AServerScope({ token: "fixture", projectRoot: fixture.root, skills: [] });
  const registration = join(fixture.pilotHome, "projects", createProjectId(scope.projectRoot));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), scope.projectRoot);
  const open = async () => startA2AServer({ scope, gateway: fixture.local.gateway,
    prepare: (sessionKey, skills) => fixture.local.prepareA2AServerSession({ sessionKey, projectKey: scope.projectRoot, workspaceCwd: scope.projectRoot, skills }),
    facts: {
      read: (...args) => fixture.local.registry.readA2AServerTask(...args),
      admit: input => fixture.local.registry.admitA2AServerTask(input),
      append: fact => fixture.local.registry.appendA2AServerTaskEvent(fact),
      suspend: input => fixture.local.registry.suspendA2AServerTask(input),
      consume: input => fixture.local.registry.consumeA2AServerTask(input),
      release: input => fixture.local.registry.releaseA2AServerTaskWait(input),
    },
  });
  const rpc = async (method: string, params: unknown) => {
    const response = await fetch(server!.endpoint, { method: "POST", headers: { authorization: "Bearer fixture", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "fixture", method, params }), signal: AbortSignal.timeout(12000) });
    return response.json();
  };
  try {
    server = await open();
    const sent = await rpc("SendMessage", { message: { messageId: "first", role: "ROLE_USER", parts: [{ text: "Ask me for a value." }] } });
    assert.equal(sent.error, undefined, JSON.stringify(sent));
    assert.equal(sent.result.task.status.state, "TASK_STATE_INPUT_REQUIRED");
    const taskId = sent.result.task.id;
    const scopeKey = { projectKey: scope.projectRoot, sessionId: taskId, taskId };
    const waiting = await fixture.local.registry.readA2AServerTask(scopeKey);
    assert.equal(waiting?.wait?.release.kind, "terminal_drained");
    assert.equal(waiting?.wait?.wait.request.profile, "executing_input");
    assert.equal(model.requests.length, 1);
    await server.dispose(); server = undefined;
    await fixture.restart();
    server = await open();
    const message = { messageId: "answer", taskId, contextId: sent.result.task.contextId, role: "ROLE_USER", parts: [{ text: "chosen value" }] };
    const continued = await rpc("SendMessage", { message });
    assert.equal(continued.error, undefined, JSON.stringify(continued));
    assert.equal(continued.result.task.status.state, "TASK_STATE_COMPLETED");
    assert.equal(model.requests.length, 2);
    assert.ok(requestText(model.requests[1]).some(text => text.includes("chosen value")));
    const followup = { ...message, messageId: "next", parts: [{ text: "One more input." }] };
    const before = await fixture.local.registry.readA2AServerTask(scopeKey);
    assert.equal((await rpc("SendMessage", { message: followup })).error.code, -32004);
    assert.deepEqual(await fixture.local.registry.readA2AServerTask(scopeKey), before);
    const { taskId: _old, ...newMessage } = followup;
    const next = await rpc("SendMessage", { message: { ...newMessage, referenceTaskIds: [taskId] } });
    assert.equal(next.error, undefined, JSON.stringify(next));
    assert.equal(next.result.task.status.state, "TASK_STATE_COMPLETED");
    assert.notEqual(next.result.task.id, taskId);
    assert.equal(next.result.task.contextId, message.contextId);
    assert.equal(model.requests.length, 3);
    await rpc("SendMessage", { message: followup });
    assert.equal(model.requests.length, 3, "same message must never authorize another input");
  } finally { await server?.dispose(); await fixture.dispose(); }
});
