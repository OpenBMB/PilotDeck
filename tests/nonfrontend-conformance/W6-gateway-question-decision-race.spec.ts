import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalModelResponse, ModelRuntime } from "../../src/model/index.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

for (const winner of ["answer", "cancel"] as const) test(`W6 native question ${winner} wins competing socket decisions through original commit barriers`, { timeout: 20000 }, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, `question-${winner}-`));
  const questionSeen = gate(), questionWritten = gate(), releaseQuestion = gate();
  const toolWritten = gate(), releaseTool = gate(), turnWritten = gate(), releaseTurn = gate();
  const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
  const requests: CanonicalModelRequest[] = [];
  const events: GatewayEvent[] = [];
  let calls = 0, finished = false;
  const question = "Which original option?";
  const toolCallId = "original-question-tool";
  const model: ModelRuntime = {
    async *stream(request): AsyncIterable<CanonicalModelEvent> {
      requests.push(request);
      calls++;
      yield { type: "request_started", provider: request.provider, model: request.model };
      yield { type: "message_start", role: "assistant" };
      if (calls === 1) {
        yield { type: "tool_call_start", id: toolCallId, name: "ask_user_question" };
        yield { type: "tool_call_end", toolCall: { id: toolCallId, name: "ask_user_question", input: {
          questions: [{ question, header: "Choice", options: [
            { label: "A", description: "Original first option" },
            { label: "B", description: "Original second option" },
          ] }],
        } } };
        yield { type: "message_end", finishReason: "tool_call" };
        return;
      }
      yield { type: "text_delta", text: "Original answer consumed." };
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
          if (entry.turnId !== "original") return;
          if (entry.type === "question_completed") { questionWritten.open(); await releaseQuestion.promise; }
          if (entry.type === "tool_result" && entry.result.toolCallId === toolCallId) { toolWritten.open(); await releaseTool.promise; }
          if (entry.type === "turn_result") { turnWritten.open(); await releaseTurn.promise; }
        };
        return storage;
      },
    },
  });
  const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "native-question-only" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token });
  let running: Promise<void> | undefined;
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
        runId: "original", channelKey: "web", canPrompt: true, message: "Ask the original question once." })) {
        const event = value as GatewayEvent;
        events.push(event);
        if (event.type === "elicitation_request") questionSeen.open();
      }
    })().finally(() => { finished = true; });
    await wait(questionSeen.promise);
    const request = events.find((event): event is Extract<GatewayEvent, { type: "elicitation_request" }> => event.type === "elicitation_request");
    assert.ok(request);
    assert.equal(request.toolCallId, toolCallId);
    assert.equal(request.toolName, "ask_user_question");
    assert.equal(request.questions[0].question, question);
    assert.equal(calls, 1);
    const before = await original();
    const started = before.find(entry => entry.type === "question_started");
    assert.ok(started?.type === "question_started");
    assert.equal(started.toolCallId, toolCallId);
    assert.equal(before.some(entry => entry.type === "question_completed" || entry.type === "tool_result" || entry.type === "turn_result"), false);
    const params = { sessionKey: "saved", requestId: request.requestId, answer: { type: "answered", answers: { [question]: "B" } } };
    const cancelled = { ...params, answer: { type: "cancelled", reason: "competing-host-cancel" } };
    const first = client.request("elicitation_respond", winner === "answer" ? params : cancelled);
    const second = client.request("elicitation_respond", winner === "answer" ? cancelled : params);
    const decisions = await Promise.all([first, second]);
    assert.deepEqual(decisions, [{ delivered: true }, { delivered: false }]);
    await wait(questionWritten.promise);
    assert.deepEqual(await client.request("elicitation_respond", params), { delivered: false });
    assert.deepEqual(await client.request("elicitation_respond", cancelled), { delivered: false });
    const accepted = await original();
    const completed = accepted.find(entry => entry.type === "question_completed");
    assert.ok(completed?.type === "question_completed");
    assert.equal(completed.operationId, started.operationId);
    assert.equal(completed.status, winner === "answer" ? "answered" : "cancelled");
    if (winner === "cancel") assert.equal(completed.reason, "competing-host-cancel");
    assert.equal(completed.questionCount, 1);
    assert.equal(JSON.stringify([started, completed]).includes('"answers"'), false);
    assert.equal(accepted.some(entry => entry.type === "tool_result" || entry.type === "turn_result"), false);
    assert.equal(calls, 1);
    assert.equal(finished, false);
    releaseQuestion.open();
    await wait(toolWritten.promise);
    const consumed = await original();
    const result = consumed.find(entry => entry.type === "tool_result");
    assert.ok(result?.type === "tool_result");
    assert.equal(result.result.toolCallId, toolCallId);
    assert.equal(result.result.toolName, "ask_user_question");
    assert.equal(result.result.type, winner === "answer" ? "success" : "error");
    if (winner === "answer") {
      assert.equal(result.result.type, "success");
      assert.deepEqual(result.result.data, { questions: request.questions, answers: { [question]: "B" } });
    }
    else assert.match(JSON.stringify(result.result), /competing-host-cancel/);
    assert.equal(result.runtimeCommit?.operationId, "original:step:1:tool-results");
    assert.ok(result.runtimeCommit?.receiptId);
    assert.equal(calls, 1);
    assert.equal(events.some(event => event.type === "tool_call_finished" || event.type === "turn_completed"), false);
    releaseTool.open();
    await wait(turnWritten.promise);
    assert.equal(calls, 2);
    const modelResult = requests[1].messages.flatMap(message => message.content)
      .find(block => block.type === "tool_result" && block.toolCallId === toolCallId);
    assert.ok(modelResult?.type === "tool_result");
    if (winner === "answer") {
      assert.match(JSON.stringify(modelResult), /Which original option\?/);
      assert.match(JSON.stringify(modelResult), /B/);
    } else assert.match(JSON.stringify(modelResult), /competing-host-cancel/);
    assert.equal(events.filter(event => event.type === "tool_call_finished" && event.toolCallId === toolCallId && event.ok === (winner === "answer")).length, 1);
    assert.equal(events.some(event => event.type === "turn_completed"), false);
    releaseTurn.open();
    await running;
    assert.equal(finished, true);
    assert.equal(events.filter(event => event.type === "elicitation_request").length, 1);
    assert.equal(events.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
    assert.equal(events.filter(event => event.type === "error").length, 0);
    assert.equal(calls, 2);
    await local.dispose();
    const cold = await original();
    for (const type of ["question_started", "question_completed", "tool_result", "turn_result"] as const) {
      assert.equal(cold.filter(entry => entry.type === type).length, 1);
    }
    assert.equal(cold.find(entry => entry.type === "turn_result")?.result.type, "success");
    assert.equal(cold.find(entry => entry.type === "question_failed"), undefined);
    const observation = { winner, decisions, questionStatus: completed.status, questionOperationId: completed.operationId,
      toolOutcome: result.result.type, toolReceipt: result.runtimeCommit, modelCalls: calls,
      terminalCount: events.filter(event => event.type === "turn_completed").length,
      persistedCounts: Object.fromEntries(["question_started", "question_completed", "tool_result", "turn_result"].map(type =>
        [type, cold.filter(entry => entry.type === type).length])),
      originalHistoryPath: storages.find(value => value.transcriptPath.endsWith("/saved.jsonl"))!.transcriptPath,
      questionAckBlocksTool: true, toolAckBlocksModel: true, turnAckBlocksTerminal: true,
      boundary: "Two ordered competing elicitation decisions on one native WebSocket;controlled model/default stdio sidecar/native JSONL. Host-cancel response,not abort_turn/OS crash/arbitrary races." };
    await writeFile(join(root, "evidence.json"), JSON.stringify(observation, null, 2) + "\n");
    console.log("W6_GATEWAY_QUESTION_DECISION_RACE " + JSON.stringify(observation));
  } finally {
    releaseQuestion.open(); releaseTool.open(); releaseTurn.open();
    if (running && !finished) await local.gateway.abortTurn({ sessionKey: "saved" });
    try { await running; } finally {
      client.close();
      await server.close();
      await local.dispose();
      // Retain native history and observation in the frozen task artifact.
    }
  }
});
