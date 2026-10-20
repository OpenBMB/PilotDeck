import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { readAgentProjectSessionPersistence, createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import type { PilotDeckToolDefinition } from "../../src/tool/index.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

test("default CLI stdio Loop naturally invokes a tool auxiliary model with original accounting and cancellation", { timeout: 30_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "E-natural-auxiliary-"));
  const oldHome = process.env.PILOT_HOME, oldStorage = process.env.PILOTDECK_STORAGE_ROOT;
  process.env.PILOT_HOME = root;
  process.env.PILOTDECK_STORAGE_ROOT = join(root, "storage");
  const entered = gate(), release = gate(), cancelled = gate();
  const sends: Array<{ model: string; cancelled: boolean }> = [];
  let toolCalls = 0, toolReturns = 0, mainCalls = 0, cancelling = false;
  const modelConfig = { providers: { p: { protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
    models: { main: { capabilities: { supportsStreaming: true, supportsToolUse: true } },
      aux: { capabilities: { supportsStreaming: false } } } } } };
  const model = createModelRuntime(parseModelConfig(modelConfig), { fetch: async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const row = { model: String(body.model), cancelled: false }; sends.push(row);
    assert.ok(sends.length <= 5, "three success requests and two cancellation requests only");
    const tool = body.model === "main" && (++mainCalls === 1 || cancelling);
    const payload = JSON.stringify({ choices: [{ message: tool
      ? { role: "assistant", content: null, tool_calls: [{ id: `helper-${toolCalls}`, type: "function",
          function: { name: "auxiliary_probe", arguments: "{}" } }] }
      : { role: "assistant", content: body.model === "aux" ? "AUXILIARY_RESULT" : "MAIN_COMPLETE" },
      finish_reason: tool ? "tool_calls" : "stop" }],
      usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: body.model === "aux" ? 0.125 : 0.25 } });
    if (body.model === "aux" && cancelling) {
      init?.signal?.addEventListener("abort", () => { row.cancelled = true; cancelled.open(); }, { once: true });
      return new Response(new ReadableStream({ async start(controller) {
        entered.open(); await release.promise;
        controller.enqueue(new TextEncoder().encode(payload)); controller.close();
      } }), { headers: { "content-type": "application/json" } });
    }
    return new Response(payload, { headers: { "content-type": "application/json" } });
  } });
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: p/main", "  maxContextTokens: 8192", "  maxOutputTokens: 1024",
    "extension:", "  builtinPluginsEnabled:", "    funasr: false",
    "model:", "  providers:", "    p:", "      protocol: openai", "      url: https://example.test/v1", "      apiKey: fixture",
    "      models:", "        main:", "          capabilities:", "            supportsToolUse: true", "        aux:", "          capabilities:", "            supportsStreaming: false",
    "router:", "  enabled: true", "  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false",
    "  zeroUsageRetry:", "    enabled: false", "  stats:", "    enabled: true", "",
  ].join("\n"));
  const extraTool: PilotDeckToolDefinition = { name: "auxiliary_probe", description: "Read the auxiliary model result", kind: "custom",
    inputSchema: { type: "object", properties: {} }, isReadOnly: () => true, isConcurrencySafe: () => true,
    async execute(_input, context) {
      toolCalls++;
      assert.ok(context.model, "original tool runtime provides its auxiliary port");
      let text = "";
      try {
        for await (const event of context.model.stream({ provider: "p", model: "aux",
          messages: [{ role: "user", content: [{ type: "text", text: "Auxiliary request" }] }] }, context.abortSignal)) {
          if (event.type === "text_delta") text += event.text;
        }
        return { content: [{ type: "text", text }] };
      } finally { toolReturns++; }
    } };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { ...process.env, PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, "storage"), PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio" },
    permissionMode: "bypassPermissions", extraTools: [extraTool], __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
  const submit = async (sessionKey: string) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey, projectKey: root, channelKey: "test", runId: `run-${sessionKey}`,
      message: "Call auxiliary_probe once and report its result.", allowedTools: ["auxiliary_probe"] })) events.push(event);
    return events;
  };
  try {
    const success = await submit("success");
    assert.equal(success.some(event => event.type === "error"), false, JSON.stringify(success));
    assert.match(JSON.stringify(success), /MAIN_COMPLETE/);
    assert.equal(toolCalls, 1); assert.equal(toolReturns, 1);
    assert.deepEqual(sends.map(row => row.model), ["main", "aux", "main"]);
    const runtime = local.registry.resolve();
    const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "success" });
    const settled = history.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(settled.length, 3);
    assert.equal(new Set(settled.map(entry => entry.invocationId)).size, 3);
    const aux = settled.find(entry => entry.accounting.attempts[0]?.model === "aux")!;
    assert.ok(aux);
    for (const entry of settled) {
      assert.deepEqual([entry.sessionId, entry.turnId, entry.runId, entry.operationId],
        [aux.sessionId, aux.turnId, aux.runId, aux.operationId]);
      assert.equal(entry.accounting.attempts.length, 1);
    }
    assert.equal(aux.accounting.knownCostUsd, 0.125);
    assert.match(JSON.stringify(history.entries), /AUXILIARY_RESULT/);
    const rows = runtime.router.stats.sessionSnapshot!("success")!.requestLog;
    assert.equal(rows.length, 3);
    assert.equal(rows.filter(row => row.invocationId === aux.invocationId).length, 1);
    assert.equal(rows.find(row => row.invocationId === aux.invocationId)!.attemptId, aux.accounting.attempts[0]!.attemptId);
    await local.gateway.closeSession({ sessionKey: "success" });
    const workspaces = await readdir(join(root, "storage", "workspaces"));
    assert.equal(workspaces.length, 1);
    const readCompletions = async (sessionId: string) => {
      const lines = await readFile(join(root, "storage", "workspaces", workspaces[0]!, "sessions", sessionId,
        "runtime", `run-${sessionId}.jsonl`), "utf8");
      return lines.trim().split("\n").map(line => JSON.parse(line)).filter(row => row.record?.name === "model.auxiliary.completed");
    };
    const completions = await readCompletions("success");
    assert.equal(completions.length, 1);
    assert.equal(completions[0].record.correlation.modelInvocationId, aux.invocationId);
    assert.deepEqual(completions[0].record.data.accounting, aux.accounting);
    assert.equal(completions[0].record.data.delivery, "process_local");
    assert.equal(completions[0].record.data.durability, "unconfirmed");
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "success" });
    try {
      await cold.restore();
      for (const entry of settled) assert.deepEqual(await cold.transcript.queryInvocationAccounting!({ sessionId: "success",
        turnId: entry.turnId, runId: entry.runId, operationId: entry.operationId, invocationId: entry.invocationId }),
      { state: "settled", accounting: entry.accounting });
    } finally { await cold.dispose(); }
    cancelling = true;
    let finished = false;
    const pending = submit("cancel").finally(() => { finished = true; });
    await entered.promise;
    const abort = local.gateway.abortTurn({ sessionKey: "cancel", reason: "cancel natural auxiliary" });
    await cancelled.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(finished, false, "actual provider body drain remains a terminal barrier");
    assert.equal(toolReturns, 1);
    release.open();
    await abort;
    const cancelEvents = await pending;
    assert.equal(toolCalls, 2); assert.equal(toolReturns, 2);
    assert.equal(sends.length, 5);
    assert.ok(cancelEvents.some(event => event.type === "turn_completed" && event.finishReason !== "completed"), JSON.stringify(cancelEvents));
    await local.gateway.closeSession({ sessionKey: "cancel" });
    const cancelledHistory = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "cancel" });
    const cancelledSettlements = cancelledHistory.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(cancelledSettlements.length, 2);
    const cancelAux = cancelledSettlements.find(entry => entry.accounting.attempts[0]?.model === "aux")!;
    assert.ok(cancelAux);
    assert.equal(new Set(cancelledSettlements.map(entry => entry.invocationId)).size, 2);
    for (const entry of cancelledSettlements) {
      assert.deepEqual([entry.sessionId, entry.turnId, entry.runId, entry.operationId],
        [cancelAux.sessionId, cancelAux.turnId, cancelAux.runId, cancelAux.operationId]);
      assert.equal(entry.accounting.attempts.length, 1);
    }
    assert.equal(cancelAux.accounting.attempts[0]!.status, "cancelled");
    assert.ok(cancelAux.accounting.completeness);
    assert.equal(cancelAux.accounting.completeness.unknownUsageCount, 1);
    assert.equal(cancelAux.accounting.completeness.unknownCostCount, 1);
    const cancelCompletions = await readCompletions("cancel");
    assert.equal(cancelCompletions.length, 1);
    assert.equal(cancelCompletions[0].record.correlation.modelInvocationId, cancelAux.invocationId);
    assert.deepEqual(cancelCompletions[0].record.data.accounting, cancelAux.accounting);
    const cancelRows = runtime.router.stats.sessionSnapshot!("cancel")!.requestLog;
    assert.equal(cancelRows.length, 2);
    assert.equal(cancelRows.filter(row => row.invocationId === cancelAux.invocationId).length, 1);
    const reopened = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "cancel" });
    try {
      await reopened.restore();
      assert.deepEqual(await reopened.transcript.queryInvocationAccounting!({ sessionId: "cancel", turnId: cancelAux.turnId,
        runId: cancelAux.runId, operationId: cancelAux.operationId, invocationId: cancelAux.invocationId }),
      { state: "settled", accounting: cancelAux.accounting });
    } finally { await reopened.dispose(); }
    const artifact = new URL("../../docs/plan/phase-1/E-artifacts/natural-tool-auxiliary/", import.meta.url);
    await mkdir(artifact, { recursive: true });
    await writeFile(new URL("facts.json", artifact), JSON.stringify({ root, boundary: "default CLI stdio Loop; native parser; fixture fetch only",
      sends, toolCalls, toolReturns, success, history, rows, completions, cancelEvents, cancelledHistory, cancelRows, cancelCompletions }, null, 2));
  } finally {
    release.open(); await local.dispose();
    if (oldHome === undefined) delete process.env.PILOT_HOME; else process.env.PILOT_HOME = oldHome;
    if (oldStorage === undefined) delete process.env.PILOTDECK_STORAGE_ROOT; else process.env.PILOTDECK_STORAGE_ROOT = oldStorage;
  }
});
