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
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalModelResponse, ModelRuntime } from "../../src/model/index.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

for (const delivery of ["confirmed", "rejected"] as const) {
  test(`W6 real builtin write retains tool host and ${delivery} delivery barriers`, { timeout: 15000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "w6-native-tool-"));
    const toolWritten = gate(), releaseTool = gate(), hostWritten = gate(), releaseHost = gate();
    const deliveryEntered = gate(), releaseDelivery = gate();
    const records: Array<{ name: string; data: Readonly<Record<string, unknown>>; correlation: RuntimeRecord["correlation"] }> = [];
    const originalRecord = RuntimeObservation.prototype.record;
    t.mock.method(RuntimeObservation.prototype, "record", function(this: RuntimeObservation, ...args: Parameters<RuntimeObservation["record"]>) {
      records.push({ name: args[1], data: args[2] ?? {}, correlation: args[3] ?? this.correlation });
      return originalRecord.apply(this, args);
    });
    const lifecycle: string[] = [];
    const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
    const requests: CanonicalModelRequest[] = [];
    let calls = 0, finished = false;
    const failure = new Error("original write final delivery refused");
    const model: ModelRuntime = {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        requests.push(request);
        calls++;
        yield { type: "request_started", provider: request.provider, model: request.model };
        yield { type: "message_start", role: "assistant" };
        if (calls === 1) {
          yield { type: "tool_call_start", id: "original-write", name: "write_file" };
          yield { type: "tool_call_end", toolCall: { id: "original-write", name: "write_file",
            input: { file_path: "owned-output.txt", content: "original native effect\n" } } };
          yield { type: "message_end", finishReason: "tool_call" };
          return;
        }
        yield { type: "text_delta", text: "Original write complete." };
        yield { type: "message_end", finishReason: "stop" };
      },
      async complete(): Promise<CanonicalModelResponse> { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
      getMultimodal() { return { input: ["text"] }; }, getProviderProtocol() { return "openai"; }, getProviderBaseUrl() { return undefined; },
    };
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models: { test: {} }
`);
    const registry = new FileRunRegistry(join(root, "runs", "registry.json"));
    const append = registry.append.bind(registry);
    registry.append = async input => {
      if (input.runId === "original" && input.event.type === "turn_completed" && input.event.resultType === "success") {
        deliveryEntered.open();
        await releaseDelivery.promise;
        if (delivery === "rejected") throw failure;
      }
      await append(input);
    };
    const local = createLocalGateway({
      projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions", runRegistry: registry,
      __testModelFactory: () => model,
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
            if (entry.turnId !== "original") return;
            if (entry.type === "tool_result" && entry.result.toolCallId === "original-write") {
              toolWritten.open(); await releaseTool.promise;
            }
            if (entry.type === "turn_result" && entry.result.type === "success") { hostWritten.open(); await releaseHost.promise; }
          };
          return storage;
        },
      },
    });
    const collect = async (runId: string) => {
      const events: GatewayEvent[] = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: "saved", projectKey: root,
        runId, channelKey: "test", message: "Write the original controlled file once." })) events.push(event);
      return events;
    };
    const events: GatewayEvent[] = [];
    const running = (async () => {
      for await (const event of local.gateway.submitTurn({ sessionKey: "saved", projectKey: root,
        runId: "original", channelKey: "test", message: "Write the original controlled file once." })) events.push(event);
    })().finally(() => { finished = true; });
    const at = (name: string, unitId?: string) => records.findIndex(record => record.name === name
      && record.correlation.runId === "original" && (unitId === undefined || record.correlation.unitId === unitId));
    const wait = (promise: Promise<void>) => Promise.race([promise,
      running.then(() => { throw new Error("Turn ended before gate: " + JSON.stringify(events)); })]);
    try {
      await wait(toolWritten.promise);
      const old = storages.find((storage, index) => storage.transcriptPath.endsWith("/saved.jsonl")
        && lifecycle.includes(`restore:${index}`) && !lifecycle.includes(`closed:${index}`))!;
      const oldIndex = storages.indexOf(old);
      const persisted = () => readFile(old.transcriptPath, "utf8").then(body => body.trim().split("\n").map(line => JSON.parse(line)));
      const originalEntries = (await persisted()).filter(entry => entry.turnId === "original");
      const toolResult = originalEntries.find(entry => entry.type === "tool_result");
      assert.equal(toolResult.result.toolCallId, "original-write");
      assert.equal(toolResult.result.toolName, "write_file");
      assert.equal(toolResult.result.type, "success");
      assert.equal(toolResult.runtimeCommit.operationId, "original:step:1:tool-results");
      assert.ok(toolResult.runtimeCommit.receiptId);
      assert.equal(await readFile(join(root, "owned-output.txt"), "utf8"), "original native effect\n");
      assert.equal(calls, 1);
      assert.equal(originalEntries.some(entry => entry.type === "step_completed" || entry.type === "turn_result"), false);
      assert.equal(at("unit.started", "host.turn.commit-result"), -1);
      assert.equal(at("delivery.drained"), -1);
      assert.equal(finished, false);
      await local.gateway.reloadExtensions!({ projectKey: root });
      assert.equal((await collect("during-tool-commit")).some(event => event.type === "input_accepted"), false);
      assert.equal(calls, 1);
      assert.equal(lifecycle.includes(`closed:${oldIndex}`), false);
      assert.equal(existsSync(`${old.transcriptPath}.writer.lock`), true);
      releaseTool.open();
      await wait(hostWritten.promise);
      assert.equal(calls, 2);
      assert.ok(requests[1].messages.some(message => message.content.some(block => block.type === "tool_result" && block.toolCallId === "original-write")));
      const committed = (await persisted()).filter(entry => entry.turnId === "original");
      assert.equal(committed.filter(entry => entry.type === "tool_result").length, 1);
      assert.equal(committed.filter(entry => entry.type === "step_completed").length, 2);
      assert.equal(committed.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(at("unit.completed", "host.turn.commit-result"), -1);
      assert.equal(at("unit.started", "host.turn.settle-session"), -1);
      assert.equal(events.some(event => event.type === "turn_completed"), false);
      releaseHost.open();
      await wait(deliveryEntered.promise);
      assert.ok(at("unit.completed", "host.turn.settle-session") > at("unit.completed", "host.turn.commit-result"));
      assert.equal(at("delivery.drained"), -1);
      assert.equal((await registry.get({ sessionKey: "saved", projectKey: root, runId: "original" }))?.state, "running");
      assert.equal((await collect("during-final-delivery")).some(event => event.type === "input_accepted"), false);
      assert.equal(calls, 2);
      releaseDelivery.open(); await running;
      assert.ok(at("delivery.drained") > at("unit.completed", "host.turn.settle-session"));
      const toolCommits = records.filter(record => record.name === "operation.committed"
        && (record.data.receipt as { operationId?: string } | undefined)?.operationId === "original:step:1:tool-results");
      assert.equal(toolCommits.length, 1);
      assert.equal((toolCommits[0].data.receipt as { receiptId: string }).receiptId, toolResult.runtimeCommit.receiptId);
      assert.equal(toolCommits[0].correlation.runId, "original");
      assert.ok(records.indexOf(toolCommits[0]) < at("unit.started", "host.turn.commit-result"));
      assert.equal(events.filter(event => event.type === "tool_call_finished" && event.toolCallId === "original-write" && event.ok).length, 1);
      assert.equal(events.filter(event => event.type === "turn_completed").length, delivery === "confirmed" ? 1 : 0);
      assert.equal(events.filter(event => event.type === "error" && event.code === "result_unknown").length, delivery === "rejected" ? 1 : 0);
      assert.equal((await registry.get({ sessionKey: "saved", projectKey: root, runId: "original" }))?.state,
        delivery === "confirmed" ? "completed" : "running");
      const final = (await persisted()).filter(entry => entry.turnId === "original");
      assert.equal(final.filter(entry => entry.type === "tool_result").length, 1);
      assert.equal(final.find(entry => entry.type === "turn_result").result.type, "success");
      const next = await collect("explicit-next");
      assert.equal(next.filter(event => event.type === "turn_completed").length, 1);
      assert.equal(calls, 3);
      assert.equal((await persisted()).filter(entry => entry.type === "tool_result" && entry.result.toolCallId === "original-write").length, 1);
      assert.ok(lifecycle.findIndex((value, index) => index > lifecycle.indexOf(`closed:${oldIndex}`)
        && value.startsWith("restore:")) > lifecycle.indexOf(`closed:${oldIndex}`));
      assert.equal(await readFile(join(root, "owned-output.txt"), "utf8"), "original native effect\n");
    } finally {
      releaseTool.open(); releaseHost.open(); releaseDelivery.open();
      await running;
      await local.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
}
