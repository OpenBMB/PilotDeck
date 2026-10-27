import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewayTurnEventCoordinator } from "../../src/gateway/client/GatewayTurnEventCoordinator.js";
import type { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { readWebSessionMessages } from "../../src/web/server/readSessionMessages.js";

for (const transition of ["settled", "replaced", "cleared"] as const) {
  test(`W6 native history retries a ${transition} replay epoch without losing committed messages`, async t => {
    const root = await mkdtemp(join(tmpdir(), "W6-history-epoch-"));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
    const coordinator = new GatewayTurnEventCoordinator();
    t.after(async () => {
      coordinator.dispose();
      await storage.dispose();
      await rm(root, { recursive: true, force: true });
    });
    await storage.transcript.recordAcceptedInput("s", "r1", [{ role: "user", content: [{ type: "text", text: "question" }] }]);
    coordinator.start("s", "r1", () => undefined);
    coordinator.record("s", { type: "assistant_text_delta", runId: "r1", text: "committed answer" });
    if (transition === "cleared") coordinator.retainTerminal("s", "r1");
    let reads = 0;
    let committedBytes: Buffer | undefined;
    const gateway = new InProcessGateway({} as SessionRouter, {
      turnEventCoordinator: coordinator,
      readSessionMessages: async input => {
        reads++;
        const history = await readWebSessionMessages(input, { projectRoot: root, pilotHome: root,
          storage, sessionCatalog: { async list() { return []; } } });
        if (reads === 1) {
          assert.equal(history.messages.some(message => message.text === "committed answer"), false);
          await storage.transcript.recordDurableMessage("s", "r1", {
            role: "assistant", content: [{ type: "text", text: "committed answer" }],
          });
          await storage.transcript.recordTurnResult("s", "r1", {
            type: "success", sessionId: "s", turnId: "r1", stopReason: "completed", turns: 1,
            permissionDenials: [], usage: {}, startedAt: "now", completedAt: "now",
          });
          committedBytes = await readFile(storage.transcriptPath);
          if (transition === "cleared") coordinator.dispose();
          else {
            coordinator.retainTerminal("s", "r1");
            if (transition === "replaced") {
              coordinator.start("s", "r2", () => undefined);
              coordinator.record("s", { type: "assistant_text_delta", runId: "r2", text: "next answer" });
            }
          }
        }
        return history;
      },
    });
    const result = await gateway.readSessionMessages({ sessionKey: "s", projectKey: root });
    assert.equal(reads, 2);
    const answer = result.messages.filter(message => message.text === "committed answer");
    assert.equal(answer.length, 1);
    assert.equal(answer[0].turnId, "r1");
    assert.ok(Number.isSafeInteger(answer[0].sequence));
    assert.equal(result.stream?.active, transition === "replaced");
    assert.equal(result.stream?.runId, transition === "cleared" ? undefined : transition === "replaced" ? "r2" : "r1");
    if (transition === "replaced") assert.deepEqual(result.stream?.events, [
      { type: "assistant_text_delta", runId: "r2", text: "next answer" },
    ]);
    assert.deepEqual(await readFile(storage.transcriptPath), committedBytes);
    const { entries } = await storage.events.read();
    assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(entries.filter(entry => entry.type === "assistant_message").length, 1);
  });
}

test("W6 history refuses continuously changing epochs after three reads and permits an explicit retry", async t => {
  const coordinator = new GatewayTurnEventCoordinator();
  t.after(() => coordinator.dispose());
  coordinator.start("s", "r0", () => undefined);
  let reads = 0;
  let changing = true;
  const gateway = new InProcessGateway({} as SessionRouter, {
    turnEventCoordinator: coordinator,
    readSessionMessages: async () => {
      reads++;
      if (changing) coordinator.start("s", `r${reads}`, () => undefined);
      return { messages: [], total: reads,
        session: { sessionKey: "s", sessionId: "s", summary: "fixture", lastModified: 0 } };
    },
  });
  await assert.rejects(gateway.readSessionMessages({ sessionKey: "s" }), /Session changed during transcript synchronization/);
  assert.equal(reads, 3);
  changing = false;
  const result = await gateway.readSessionMessages({ sessionKey: "s" });
  assert.equal(reads, 4);
  assert.equal(result.total, 4);
  assert.equal(result.stream?.runId, "r3");
});

test("W6 history preserves an original read failure without retrying or consuming replay", async t => {
  const coordinator = new GatewayTurnEventCoordinator();
  t.after(() => coordinator.dispose());
  coordinator.start("s", "r", () => undefined);
  coordinator.record("s", { type: "assistant_text_delta", runId: "r", text: "pending" });
  const before = coordinator.snapshot({ sessionKey: "s" });
  const failure = new Error("original durable read refused");
  let reads = 0;
  const gateway = new InProcessGateway({} as SessionRouter, {
    turnEventCoordinator: coordinator,
    readSessionMessages: async () => { reads++; throw failure; },
  });
  await assert.rejects(gateway.readSessionMessages({ sessionKey: "s" }), error => error === failure);
  assert.equal(reads, 1);
  assert.deepEqual(coordinator.snapshot({ sessionKey: "s" }), before);
});
