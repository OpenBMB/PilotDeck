import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelEvent, CanonicalModelResponse, ModelRuntime } from "../../src/model/index.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

for (const outcome of ["timeout", "host-cancel", "abort"] as const) {
  test(`W6 native question ${outcome} rejects late socket answers and recovers on explicit next turn`, { timeout: 20000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "w6-question-cancel-"));
    const questionSeen = gate(), cancellationWritten = gate(), releaseCancellation = gate();
    const events: GatewayEvent[] = [];
    const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
    let calls = 0, finished = false;
    const model: ModelRuntime = {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        calls++;
        yield { type: "request_started", provider: request.provider, model: request.model };
        yield { type: "message_start", role: "assistant" };
        if (calls === 1) {
          yield { type: "tool_call_start", id: "original-question", name: "ask_user_question" };
          yield { type: "tool_call_end", toolCall: { id: "original-question", name: "ask_user_question", input: {
            questions: [{ question: "Continue original?", header: "Choice", options: [
              { label: "A", description: "First option" }, { label: "B", description: "Second option" },
            ] }],
          } } };
          yield { type: "message_end", finishReason: "tool_call" };
          return;
        }
        yield { type: "text_delta", text: "Explicit continuation complete." };
        yield { type: "message_end", finishReason: "stop" };
      },
      async complete(): Promise<CanonicalModelResponse> { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
      getMultimodal() { return { input: ["text"] }; },
      getProviderProtocol() { return "openai"; },
      getProviderBaseUrl() { return undefined; },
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
    const local = createLocalGateway({
      projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
      elicitationTimeoutMs: outcome === "timeout" ? 20 : 60000,
      __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: "test", generate: async () => null }),
      nativeSessionStorage: {
        getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
        createSessionStorage(input) {
          const storage = createAgentProjectSessionStorage(input);
          storages.push(storage);
          const persist = storage.persistence.append.bind(storage.persistence);
          storage.persistence.append = async entry => {
            await persist(entry);
            if (entry.turnId === "original" && entry.type === "question_completed") {
              cancellationWritten.open();
              await releaseCancellation.promise;
            }
          };
          return storage;
        },
      },
    });
    const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "question-cancel-only" });
    const client = new GatewayWsClient({ url: server.wsUrl, token: server.token });
    let running: Promise<void> | undefined;
    let aborting: Promise<unknown> | undefined;
    const persisted = async (): Promise<AgentTranscriptEntry[]> => {
      const storage = storages.find(value => value.transcriptPath.endsWith("/saved.jsonl"));
      assert.ok(storage);
      return (await readFile(storage.transcriptPath, "utf8")).trim().split("\n").map(line => JSON.parse(line) as AgentTranscriptEntry);
    };
    const original = async () => (await persisted()).filter(entry => entry.turnId === "original");
    const wait = (promise: Promise<void>) => Promise.race([promise,
      running!.then(() => { throw new Error("Turn ended before gate: " + JSON.stringify(events)); })]);
    try {
      await client.connect();
      running = (async () => {
        for await (const value of client.stream("submit_turn", { sessionKey: "saved", projectKey: root,
          runId: "original", channelKey: "web", canPrompt: true, message: "Ask once then handle cancellation." })) {
          const event = value as GatewayEvent;
          events.push(event);
          if (event.type === "elicitation_request") questionSeen.open();
        }
      })().finally(() => { finished = true; });
      await wait(questionSeen.promise);
      const request = events.find((event): event is Extract<GatewayEvent, { type: "elicitation_request" }> => event.type === "elicitation_request");
      assert.ok(request);
      assert.equal(request.toolCallId, "original-question");
      if (outcome === "host-cancel") {
        assert.deepEqual(await client.request("elicitation_respond", { sessionKey: "saved", requestId: request.requestId,
          answer: { type: "cancelled", reason: "original-user-declined" } }), { delivered: true });
      }
      if (outcome === "abort") aborting = client.request("abort_turn", { sessionKey: "saved", runId: "original", reason: "original-host-abort" });
      await wait(cancellationWritten.promise);
      const held = await original();
      const started = held.find(entry => entry.type === "question_started");
      const completed = held.find(entry => entry.type === "question_completed");
      assert.ok(started?.type === "question_started");
      assert.ok(completed?.type === "question_completed");
      assert.equal(completed.operationId, started.operationId);
      assert.equal(completed.status, "cancelled");
      assert.equal(completed.reason, outcome === "timeout" ? "timeout" : outcome === "host-cancel" ? "original-user-declined" : "aborted");
      assert.equal(held.some(entry => entry.type === "tool_result" || entry.type === "turn_result"), false);
      assert.equal(calls, 1);
      assert.equal(finished, false);
      assert.deepEqual(await client.request("elicitation_respond", { sessionKey: "saved", requestId: request.requestId,
        answer: { type: "answered", answers: { "Continue original?": "B" } } }), { delivered: false });
      releaseCancellation.open();
      await running;
      await aborting;
      const settled = await original();
      assert.equal(settled.filter(entry => entry.type === "question_started").length, 1);
      assert.equal(settled.filter(entry => entry.type === "question_completed").length, 1);
      assert.equal(settled.filter(entry => entry.type === "question_failed").length, 0);
      assert.equal(settled.some(entry => entry.type === "tool_result" && entry.result.type === "success"), false);
      assert.equal(events.filter(event => event.type === "elicitation_request").length, 1);
      assert.equal(events.filter(event => event.type === "tool_call_finished" && event.ok).length, 0);
      if (outcome === "abort") {
        assert.equal(calls, 1);
        assert.equal(events.some(event => event.type === "turn_completed" && event.resultType === "success"), false);
      } else {
        assert.equal(calls, 2);
        assert.equal(settled.filter(entry => entry.type === "tool_result" && entry.result.type === "error").length, 1);
        assert.equal(events.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
      }
      const beforeNext = calls;
      const next: GatewayEvent[] = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: "saved", projectKey: root,
        runId: "explicit-next", channelKey: "web", canPrompt: true, message: "Continue explicitly." })) next.push(event);
      assert.equal(calls, beforeNext + 1);
      assert.equal(next.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
      assert.equal(next.some(event => event.type === "elicitation_request"), false);
      await local.dispose();
      const cold = await original();
      assert.deepEqual(cold, settled);
    } finally {
      releaseCancellation.open();
      if (running && !finished) await local.gateway.abortTurn({ sessionKey: "saved" });
      try { await running; await aborting; } finally {
        client.close();
        await server.close();
        await local.dispose();
        await rm(root, { recursive: true, force: true });
      }
    }
  });
}
