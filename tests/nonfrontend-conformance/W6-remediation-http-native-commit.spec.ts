import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { decodeTranscriptEntry } from "../../src/session/transcript/TranscriptFormat.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

test("W6 HTTP native successful tool waits original receipt before continuation and host settlement", { timeout: 25000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "w6-http-commit-"));
  const written = gate(), release = gate();
  const records: Array<{ name: string; data: Readonly<Record<string, unknown>>; correlation: RuntimeRecord["correlation"] }> = [];
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    records.push(structuredClone(record));
    return originalEmit.call(this, record);
  });
  const calls: Array<{ slot: string; body: Record<string, unknown> }> = [];
  const modelRequests: unknown[] = [];
  let storage: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  let streams = 0, tools = 0, finished = false;
  const server = createServer(async (req, res) => {
    try {
      const slot = req.url!.slice(1);
      assert.ok(["model", "tools", "context"].includes(slot));
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") {
        res.end(JSON.stringify({ protocolVersion: "2.0", implementationId: slot,
          contract: `pilotdeck.${slot}/v1`, transport: "module-http-v2",
          methods: slot === "model" ? ["prepare", "stream"] : slot === "tools" ? ["execute"] : ["prepare_for_model"] }));
        return;
      }
      const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      calls.push({ slot, body });
      let payload: unknown;
      if (slot === "model") {
        if (body.payload.operation === "prepare") {
          payload = { prepared: { request: body.payload.request, provider: "remote", model: "m" } };
        } else {
          modelRequests.push(body.payload.request); streams++;
          payload = { events: [
            { type: "request_started", provider: "remote", model: "m" }, { type: "message_start", role: "assistant" },
            ...(streams === 1 ? [{ type: "tool_call_end", toolCall: { id: "original-http-tool", name: "remote_lookup", input: { key: "original" } } }]
              : [{ type: "text_delta", text: "HTTP_ORIGINAL_ANSWER" }]),
            { type: "message_end", finishReason: streams === 1 ? "tool_call" : "stop" },
          ] };
        }
      } else if (slot === "tools") {
        tools++;
        assert.equal(body.payload.toolCallId, "original-http-tool");
        assert.deepEqual(body.payload.arguments, { key: "original" });
        payload = { type: "success", toolCallId: "original-http-tool", toolName: "remote_lookup",
          content: [{ type: "text", text: "HTTP_ORIGINAL_RESULT" }],
          startedAt: "2026-10-24T00:00:00.000Z", completedAt: "2026-10-24T00:00:00.001Z" };
      } else {
        payload = { result: { messages: body.payload.input.messages, tools: body.payload.input.tools,
          systemPrompt: "HTTP_CONTEXT_ORIGINAL", systemPromptParts: ["HTTP_CONTEXT_ORIGINAL"], diagnostics: [], boundaries: [] } };
      }
      res.end(JSON.stringify({ kind: "response", messageId: `response-${body.messageId}`,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    } catch (error) { res.destroy(error as Error); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const endpoint = `http://127.0.0.1:${address.port}`;
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: remote/m }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    remote:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: fixture
      models: { m: {} }
modules:
  modelProvider:
    enabled: true
    implementationId: model
    contract: pilotdeck.model/v1
    transport: module-http-v2
    endpoint: ${endpoint}
    manifestPath: /model
    callPath: /model
    methods: [prepare, stream]
  tools:
    enabled: true
    implementationId: tools
    contract: pilotdeck.tools/v1
    transport: module-http-v2
    endpoint: ${endpoint}
    manifestPath: /tools
    callPath: /tools
    methods: [execute]
    catalog:
      - name: remote_lookup
        description: Controlled original lookup
        inputSchema: { type: object }
        readOnly: true
        concurrencySafe: true
  context:
    enabled: true
    implementationId: context
    contract: pilotdeck.context/v1
    transport: module-http-v2
    endpoint: ${endpoint}
    manifestPath: /context
    callPath: /context
    methods: [prepare_for_model]
  skills: { enabled: false }
  knowledge: { enabled: false }
`);
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) {
        const created = createAgentProjectSessionStorage(input);
        if (input.sessionId === "original") storage = created;
        const append = created.persistence.append.bind(created.persistence);
        created.persistence.append = async entry => {
          await append(entry);
          if (entry.type === "tool_result" && entry.result.toolCallId === "original-http-tool") {
            written.open(); await release.promise;
          }
        };
        return created;
      },
    },
  });
  const events: GatewayEvent[] = [];
  const running = (async () => {
    for await (const event of local.gateway.submitTurn({ sessionKey: "original", projectKey: root,
      runId: "original-run", channelKey: "test", message: "HTTP_ORIGINAL_INPUT" })) events.push(event);
  })().finally(() => { finished = true; });
  const persisted = async () => {
    assert.ok(storage);
    return (await readFile(storage.transcriptPath, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  };
  try {
    await Promise.race([written.promise, running.then(() => { throw new Error("Turn ended before original tool receipt: " + JSON.stringify(events)); })]);
    const before = await persisted();
    const toolResult = before.find(entry => entry.type === "tool_result");
    assert.equal(toolResult.result.type, "success"); assert.equal(toolResult.result.toolCallId, "original-http-tool");
    assert.equal(toolResult.runtimeCommit.operationId, "original-run:step:1:tool-results");
    assert.ok(toolResult.runtimeCommit.receiptId);
    assert.equal(streams, 1); assert.equal(tools, 1); assert.equal(finished, false);
    assert.equal(before.some(entry => entry.type === "step_completed" || entry.type === "turn_result"), false);
    assert.equal(events.some(event => event.type === "turn_completed"), false);
    assert.equal(records.some(record => record.name === "unit.started" && record.correlation.unitId === "host.turn.commit-result"), false);
    release.open(); await running;
    assert.equal(streams, 2); assert.equal(tools, 1);
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    const after = await persisted();
    assert.deepEqual(after.filter(entry => entry.type === "tool_result"), [toolResult]);
    assert.equal(after.filter(entry => entry.type === "turn_result").length, 1);
    const savedRequests = after.filter(entry => entry.type === "model_request").map(entry => entry.request);
    assert.deepEqual(savedRequests, modelRequests);
    assert.ok(JSON.stringify(modelRequests[1]).includes("HTTP_ORIGINAL_RESULT"));
    assert.ok(modelRequests.every(request => JSON.stringify(request).includes("HTTP_CONTEXT_ORIGINAL")));
    const canonical = records.filter(record => record.name === "request.canonical");
    assert.deepEqual(canonical.map(record => record.data.request), modelRequests);
    const committed = records.findIndex(record => record.name === "operation.committed"
      && (record.data.receipt as { receiptId?: string } | undefined)?.receiptId === toolResult.runtimeCommit.receiptId);
    const at = (name: string, unit: string) => records.findIndex(record => record.name === name && record.correlation.unitId === unit);
    assert.ok(committed >= 0);
    assert.ok(at("unit.started", "host.turn.commit-result") > committed);
    assert.ok(at("unit.completed", "host.turn.commit-result") >= 0);
    assert.ok(at("unit.completed", "host.turn.settle-session") >= 0);
    assert.ok(at("unit.started", "host.turn.settle-session") > at("unit.completed", "host.turn.commit-result"));
    assert.ok(records.findIndex(record => record.name === "delivery.drained") > at("unit.completed", "host.turn.settle-session"));
    await local.dispose();
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "original" });
    try {
      const history = await cold.persistence.load(); assert.deepEqual(history.diagnostics, []);
      assert.deepEqual(history.entries.filter(entry => entry.type === "tool_result"), [decodeTranscriptEntry(toolResult)]);
      assert.equal(history.entries.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(streams, 2); assert.equal(tools, 1);
    } finally { await cold.dispose(); }
  } finally {
    release.open();
    try { await running; } finally {
      await local.dispose(); server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  }
});
