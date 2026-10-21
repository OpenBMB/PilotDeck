import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { createProjectId } from "../../../src/pilot/paths.js";
import { ChainModel, createChainFixture, gate, toolResponse } from "../../sdk/E-phase2-chain-fixture.js";

for (const failure of ["before_save", "after_save"] as const) {
  test(`executing input release ${failure} cannot authorize a cold resend`, { timeout: 30000 }, async () => {
    const model = new ChainModel(async function* () {
      yield* toolResponse("request_user_input", { prompt: "Wait for an answer" });
    });
    const fixture = await createChainFixture(`B-input-release-${failure}`, model, false);
    const scope = await createA2AServerScope({ token: "fixture", projectRoot: fixture.root, skills: [] });
    const registration = join(fixture.pilotHome, "projects", createProjectId(scope.projectRoot));
    await mkdir(registration, { recursive: true });
    await writeFile(join(registration, ".cwd"), scope.projectRoot);
    const reached = gate(), release = gate(), unknownSaved = gate();
    let prepares = 0;
    const open = () => startA2AServer({ scope, gateway: fixture.local.gateway,
      prepare: async (sessionKey, skills) => {
        prepares++;
        return fixture.local.prepareA2AServerSession({ sessionKey, projectKey: scope.projectRoot, workspaceCwd: scope.projectRoot, skills });
      },
      facts: {
        read: (...args) => fixture.local.registry.readA2AServerTask(...args),
        admit: input => fixture.local.registry.admitA2AServerTask(input),
        append: async fact => {
          const receipt = await fixture.local.registry.appendA2AServerTaskEvent(fact);
          if (fact.event.kind === "result_unknown") unknownSaved.resolve();
          return receipt;
        },
        suspend: input => fixture.local.registry.suspendA2AServerTask(input),
        consume: input => fixture.local.registry.consumeA2AServerTask(input),
        release: async input => {
          reached.resolve(); await release.promise;
          if (failure === "after_save") await fixture.local.registry.releaseA2AServerTaskWait(input);
          throw new Error("Injected release confirmation failure");
        },
      },
    });
    let server = await open();
    const rpc = async (params: unknown) => {
      const response = await fetch(server.endpoint, { method: "POST", signal: AbortSignal.timeout(10000),
        headers: { authorization: "Bearer fixture", "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage", params }) });
      return response.json();
    };
    const initial = rpc({ message: { messageId: "first", role: "ROLE_USER", parts: [{ text: "Ask for input" }] } });
    try {
      await reached.promise;
      const sessions = await fixture.local.gateway.listSessions({ projectKey: scope.projectRoot });
      assert.equal(sessions.sessions.length, 1);
      const taskId = sessions.sessions[0].sessionId;
      const taskScope = { projectKey: scope.projectRoot, sessionId: taskId, taskId };
      const pending = await fixture.local.registry.readA2AServerTask(taskScope);
      assert.equal(pending?.wait?.release.kind, "pending");
      const message = { messageId: "answer", role: "ROLE_USER", taskId, contextId: pending!.binding.contextId,
        parts: [{ text: "Do not replay the old run" }] };
      assert.ok((await rpc({ message })).error);
      assert.equal(model.requests.length, 1); assert.equal(prepares, 1);
      release.resolve(); await unknownSaved.promise; await initial;
      assert.equal((await fixture.local.registry.readA2AServerTask(taskScope))?.execution.kind, "result_unknown");
      assert.ok((await rpc({ message })).error);
      assert.equal(model.requests.length, 1); assert.equal(prepares, 1);
      await assert.rejects(server.dispose(), AggregateError);
      await fixture.restart();
      server = await open();
      const cold = await fixture.local.registry.readA2AServerTask(taskScope);
      assert.equal(cold?.execution.kind, "result_unknown");
      assert.equal(cold?.wait?.consumed, undefined);
      assert.ok((await rpc({ message })).error);
      assert.equal(model.requests.length, 1);
      assert.equal(prepares, 1);
    } finally {
      release.resolve(); await initial.catch(() => {});
      await server.dispose().catch(() => {}); await fixture.dispose();
    }
  });
}
