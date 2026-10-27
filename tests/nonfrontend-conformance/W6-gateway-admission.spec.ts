import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import type { AgentSession, AgentSubmitOptions } from "../../src/agent/index.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";

test("W6 current session identity admits the original run and durable replay avoids second execution", { timeout: 10000 }, async t => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "gateway-admission-"));
  const registry = new FileRunRegistry(join(root, "runs.json"));
  let executions = 0;
  const sessionId = "W6-session";
  const session = { sessionId,
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      executions++;
      const turnId = options.turnId ?? "W6-turn";
      yield { type: "input_accepted", sessionId, turnId, messages: [] } as const;
      yield { type: "turn_completed", sessionId, turnId, result: { type: "success", sessionId, turnId,
        stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-10-22T00:00:00.000Z", completedAt: "2026-10-22T00:00:01.000Z" } } as const;
    },
    snapshot() { return { sessionId, messages: [], usage: {}, status: "idle", permissionDenials: [] }; },
    abort() {},
  } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => session });
  const gateway = new InProcessGateway(router, { runRegistry: registry });
  t.after(async () => { await gateway.dispose(); await router.shutdown(); });
  const input = { sessionKey: sessionId, channelKey: "test" as const, projectKey: root, message: "W6-same", runId: "W6-run" };
  const collect = async (message = input.message) => { const events = []; for await (const e of gateway.submitTurn({ ...input, message })) events.push(e); return events; };
  const first = await collect();
  assert.equal(executions, 1);
  assert.equal(first.at(-1)?.type, "turn_completed");
  assert.deepEqual(await collect(), first);
  assert.equal(executions, 1);
  assert.equal((await new FileRunRegistry(join(root, "runs.json")).get(input))?.state, "completed");
  assert.equal((await collect("W6-conflict"))[0]?.type, "error");
  assert.equal(executions, 1);
});
