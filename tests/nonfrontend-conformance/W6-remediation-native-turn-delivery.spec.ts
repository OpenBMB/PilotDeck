import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import type { AgentLoopRunResult } from "../../src/agent/loop/AgentLoop.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const config = `schemaVersion: 1
agent:
  model: test/test
  maxContextTokens: 8192
  maxOutputTokens: 1024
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
            maxContextTokens: 8192
            maxOutputTokens: 1024
`;

for (const delivery of ["confirmed", "rejected"] as const) {
  test(`W6 native host result acknowledgement precedes settle and ${delivery} delivery drain`, { timeout: 15000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "w6-native-barrier-"));
    const committed = gate(), releaseCommit = gate(), delivering = gate(), releaseDelivery = gate();
    const lifecycle: string[] = [];
    const observations: { name: string; unitId?: string; runId?: string }[] = [];
    const originalRecord = RuntimeObservation.prototype.record;
    t.mock.method(RuntimeObservation.prototype, "record", function(this: RuntimeObservation, ...args: Parameters<RuntimeObservation["record"]>) {
      observations.push({ name: args[1], unitId: args[3]?.unitId, runId: args[3]?.runId ?? this.correlation.runId });
      return originalRecord.apply(this, args);
    });
    const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
    let executions = 0, finished = false;
    const failure = new Error("original final Registry append refused");
    await writeFile(join(root, "pilotdeck.yaml"), config);
    const registry = new FileRunRegistry(join(root, "runs", "registry.json"));
    const append = registry.append.bind(registry);
    registry.append = async input => {
      if (input.runId === "original" && input.event.type === "turn_completed") {
        delivering.open();
        await releaseDelivery.promise;
        if (delivery === "rejected") throw failure;
      }
      await append(input);
    };
    const local = createLocalGateway({
      projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions", runRegistry: registry,
      sessionTitleProviderFactory: () => ({ providerId: "test", generate: async () => null }),
      nativeSessionStorage: {
        getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
        createSessionStorage(input) {
          const storage = createAgentProjectSessionStorage(input);
          const index = storages.length;
          storages.push(storage);
          const restore = storage.restore.bind(storage), dispose = storage.dispose.bind(storage);
          storage.restore = async () => { lifecycle.push(`restore:${index}`); return restore(); };
          storage.dispose = async () => { await dispose(); lifecycle.push(`closed:${index}`); };
          const persist = storage.persistence.append.bind(storage.persistence);
          storage.persistence.append = async entry => {
            await persist(entry);
            if (entry.type === "turn_result" && entry.turnId === "original") {
              committed.open();
              await releaseCommit.promise;
            }
          };
          return storage;
        },
      },
      __testAgentLoopFactory: () => ({
        snapshotFileState: () => ({}),
        async *run(input) {
          executions++;
          assert.equal(input.execution?.identity?.runId, input.turn.turnId);
          assert.equal(input.execution?.identity?.operationId, input.turn.turnId);
          assert.ok(input.host?.observation);
          const result: AgentLoopRunResult["result"] = {
            type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
            stopReason: "completed", usage: { nativeCost: 0.25 }, permissionDenials: [], turns: 1,
            startedAt: "2026-10-24T00:00:00Z", completedAt: "2026-10-24T00:00:01Z",
          };
          yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
          return { result, messages: input.turn.messages };
        },
      }),
    });
    const collect = async (runId: string) => {
      const events: GatewayEvent[] = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: "saved", projectKey: root,
        runId, channelKey: "test", message: "original input" })) events.push(event);
      return events;
    };
    const events: GatewayEvent[] = [];
    const running = (async () => {
      for await (const event of local.gateway.submitTurn({ sessionKey: "saved", projectKey: root,
        runId: "original", channelKey: "test", message: "original input" })) events.push(event);
    })().finally(() => { finished = true; });
    const observed = (name: string, unitId?: string) => observations.findIndex(row => row.runId === "original"
      && row.name === name && (unitId === undefined || row.unitId === unitId));
    try {
      await Promise.race([committed.promise, running.then(() => { throw new Error("Turn ended before original commit: " + JSON.stringify(events)); })]);
      const old = storages.find((storage, index) => storage.transcriptPath.endsWith("/saved.jsonl")
        && lifecycle.includes(`restore:${index}`) && !lifecycle.includes(`closed:${index}`))!;
      const oldIndex = storages.indexOf(old);
      const persisted = () => readFile(old.transcriptPath, "utf8").then(body => body.trim().split("\n").map(line => JSON.parse(line)));
      assert.equal((await persisted()).filter(entry => entry.type === "turn_result" && entry.turnId === "original").length, 1);
      assert.ok(observed("unit.started", "host.turn.commit-result") >= 0);
      assert.equal(observed("unit.completed", "host.turn.commit-result"), -1);
      assert.equal(observed("unit.started", "host.turn.settle-session"), -1);
      assert.equal(observed("delivery.drained"), -1);
      assert.equal(finished, false);
      assert.equal(events.some(event => event.type === "turn_completed"), false);
      await local.gateway.reloadExtensions!({ projectKey: root });
      const busy = await collect("during-commit");
      assert.equal(busy.some(event => event.type === "input_accepted"), false);
      assert.ok(busy.some(event => event.type === "error"));
      assert.equal(executions, 1);
      assert.equal(lifecycle.includes(`closed:${oldIndex}`), false);
      assert.equal(existsSync(`${old.transcriptPath}.writer.lock`), true);
      releaseCommit.open();
      await delivering.promise;
      await flush();
      assert.ok(observed("unit.completed", "host.turn.settle-session") > observed("unit.completed", "host.turn.commit-result"));
      assert.equal(observed("delivery.drained"), -1);
      assert.equal(finished, false);
      assert.equal(events.some(event => event.type === "turn_completed"), false);
      const run = await registry.get({ sessionKey: "saved", projectKey: root, runId: "original" });
      assert.equal(run?.state, "running");
      assert.equal((await collect("during-delivery")).some(event => event.type === "input_accepted"), false);
      assert.equal(executions, 1);
      assert.equal(lifecycle.includes(`closed:${oldIndex}`), false);
      releaseDelivery.open();
      await running;
      assert.ok(observed("delivery.drained") > observed("unit.completed", "host.turn.settle-session"));
      assert.ok(observed("turn.settled") > observed("unit.completed", "host.turn.settle-session"));
      if (delivery === "confirmed") {
        assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
        assert.equal(events.some(event => event.type === "error"), false);
        assert.equal((await registry.get({ sessionKey: "saved", projectKey: root, runId: "original" }))?.state, "completed");
      } else {
        assert.equal(events.some(event => event.type === "turn_completed"), false);
        assert.equal(events.filter(event => event.type === "error" && event.code === "result_unknown").length, 1);
        assert.equal((await registry.get({ sessionKey: "saved", projectKey: root, runId: "original" }))?.state, "running");
      }
      const entries = await persisted();
      assert.equal(entries.filter(entry => entry.type === "turn_result" && entry.turnId === "original").length, 1);
      assert.equal(entries.find(entry => entry.type === "turn_result" && entry.turnId === "original").result.type, "success");
      const replacement = await collect("explicit-next");
      assert.equal(replacement.filter(event => event.type === "turn_completed").length, 1);
      assert.equal(executions, 2);
      assert.ok(lifecycle.indexOf(`closed:${oldIndex}`) >= 0);
      assert.ok(lifecycle.findIndex((value, index) => index > lifecycle.indexOf(`closed:${oldIndex}`)
        && value.startsWith("restore:")) > lifecycle.indexOf(`closed:${oldIndex}`));
      assert.deepEqual((await persisted()).filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["original", "explicit-next"]);
    } finally {
      releaseCommit.open(); releaseDelivery.open();
      await running;
      await local.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
}
