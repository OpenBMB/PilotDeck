import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../src/agent/session/AgentSession.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("prepare waits for the original factory, rejects conflicting admission, and executes no turn", async () => {
  const started = gate();
  const finish = gate();
  const calls: unknown[] = [];
  const session = { sessionId: "new", snapshot: () => ({ messages: [] }),
    async *submit() { assert.fail("preparation must not execute a turn"); } } as unknown as AgentSession;
  const handle = new AgentHandle(session);
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async context => {
    calls.push(context); started.resolve(); await finish.promise; return handle;
  } });
  const cwd: string[] = [];
  const gateway = new InProcessGateway(router, { setSessionCwd: (_key, value) => { cwd.push(value); } });
  const input = { sessionKey: "new", projectKey: "/project", channelKey: "api_server" as const, workspaceCwd: "/project/work" };
  let done = false;
  const preparing = gateway.prepareSession(input).then(value => { done = true; return value; });
  await started.promise;
  assert.equal(done, false);
  assert.equal(router.hasSession("new"), false);
  await assert.rejects(gateway.prepareSession(input), /new, unmaterialized/);
  const events = [];
  for await (const event of gateway.submitTurn({ ...input, message: "must not run" })) events.push(event);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "error");
  assert.deepEqual(cwd, ["/project/work"]);
  let closed = false;
  const closing = gateway.closeSession({ sessionKey: "new" }).then(() => { closed = true; });
  await Promise.resolve();
  assert.equal(closed, false);
  finish.resolve();
  assert.deepEqual(await preparing, { sessionKey: "new" });
  assert.equal(calls.length, 1);
  await closing;
  assert.equal(router.hasSession("new"), false);
  gateway.dispose();
});

test("invalid input and failed validation do not enter the factory or bind cwd", async () => {
  let binds = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => assert.fail("no creation") });
  const gateway = new InProcessGateway(router, { setSessionCwd: () => { binds++; },
    validateSessionPreparation: async () => { throw new Error("scope denied"); } });
  await assert.rejects(gateway.prepareSession({ sessionKey: "new", channelKey: "api_server", workspaceCwd: "relative" }), /absolute/);
  await assert.rejects(gateway.prepareSession({ sessionKey: "new", channelKey: "api_server", workspaceCwd: "/outside" }), /scope denied/);
  assert.equal(binds, 0);
  assert.equal(router.cachedSessionCount(), 0);
  gateway.dispose();
});
