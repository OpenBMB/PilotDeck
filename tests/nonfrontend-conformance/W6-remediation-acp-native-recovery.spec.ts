import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import type { ContextSnapshot } from "../../src/agent/runtime/context/ContextStore.js";
import type { CanonicalModelRequest } from "../../src/model/index.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

test("W6 ACP native recovery loads original facts without replay and binds next request to restored Context", { timeout: 25000 }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-acp-recovery-")));
  const records: RuntimeRecord[] = [];
  const modelRequests: CanonicalModelRequest[] = [];
  const sent: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    records.push(structuredClone(record));
    originalEmit.call(this, record);
  });
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: fixture
      models: { test: {} }
`);
  function connect() {
    const input = new PassThrough(), output = new PassThrough();
    const messages: Array<Record<string, unknown>> = [];
    let fragment = "";
    const listeners = new EventEmitter();
    output.on("data", chunk => {
      fragment += String(chunk);
      while (fragment.includes("\n")) {
        const index = fragment.indexOf("\n");
        messages.push(JSON.parse(fragment.slice(0, index)) as Record<string, unknown>);
        fragment = fragment.slice(index + 1);
        listeners.emit("response");
      }
    });
    const running = runAcpCli({ cwd: root, input, output, signals: new EventEmitter(),
      createRoot: options => createLocalGateway({ ...options, pilotHome: root, env: { PILOT_HOME: root },
        sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
        __testModelFactory: snapshot => {
          const model = createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
            const body = init?.body;
            assert.equal(typeof body, "string");
            sent.push(JSON.parse(body as string));
            const text = sent.length === 1 ? "FIRST_NATIVE_ANSWER" : "SECOND_NATIVE_ANSWER";
            return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }],
              usage: { prompt_tokens: 2, completion_tokens: 1 } })}\n\ndata: [DONE]\n\n`,
            { headers: { "content-type": "text/event-stream" } });
          } });
          return { ...model, stream(request, options) {
            modelRequests.push(structuredClone(request));
            return model.stream(request, options);
          } };
        },
      }),
    });
    void running.catch(() => {});
    return { messages,
      async request(id: number, method: string, params: unknown) {
        input.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
        for (;;) {
          const message = messages.find(value => value.id === id);
          if (message) { assert.equal(message.error, undefined); return message.result; }
          await Promise.race([new Promise<void>(resolve => listeners.once("response", resolve)),
            running.then(() => { throw new Error("CLI stopped before response"); })]);
        }
      },
      async close() { input.end(); await running; assert.equal(fragment, ""); },
    };
  }
  let connection: ReturnType<typeof connect> | undefined;
  let sessionId = "";
  const persisted = () => readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId });
  try {
    connection = connect();
    await connection.request(1, "initialize", { protocolVersion: 1 });
    sessionId = (await connection.request(2, "session/new", { cwd: root, mcpServers: [] }) as { sessionId: string }).sessionId;
    assert.ok(sessionId);
    const firstText = "FIRST_NATIVE_INPUT";
    assert.deepEqual(await connection.request(3, "session/prompt", { sessionId, prompt: [{ type: "text", text: firstText }] }),
      { stopReason: "end_turn" });
    await connection.close(); connection = undefined;
    assert.equal(sent.length, 1);
    const before = (await persisted()).entries;
    const firstInput = before.filter(entry => entry.type === "accepted_input");
    assert.equal(firstInput.length, 1);
    assert.deepEqual(firstInput[0].messages, [{ role: "user", content: [{ type: "text", text: firstText }] }]);
    const firstResult = before.filter(entry => entry.type === "turn_result");
    assert.equal(firstResult.length, 1);
    const recordBoundary = records.length;
    connection = connect();
    const initialized = await connection.request(1, "initialize", { protocolVersion: 1 }) as { agentCapabilities: { loadSession: boolean } };
    assert.equal(initialized.agentCapabilities.loadSession, true);
    await connection.request(2, "session/load", { sessionId, cwd: root, mcpServers: [] });
    assert.equal(sent.length, 1);
    const loaded = (await persisted()).entries;
    assert.deepEqual(loaded.filter(entry => entry.type === "accepted_input"), firstInput);
    assert.deepEqual(loaded.filter(entry => entry.type === "turn_result"), firstResult);
    assert.ok(connection.messages.some(message => message.method === "session/update" && JSON.stringify(message).includes(firstText)));
    assert.ok(connection.messages.some(message => message.method === "session/update" && JSON.stringify(message).includes("FIRST_NATIVE_ANSWER")));
    const secondText = "SECOND_NATIVE_INPUT";
    assert.deepEqual(await connection.request(3, "session/prompt", { sessionId, prompt: [{ type: "text", text: secondText }] }),
      { stopReason: "end_turn" });
    await connection.close(); connection = undefined;
    assert.equal(sent.length, 2);
    const wire = sent[1].messages.filter(message => message.role !== "system");
    assert.deepEqual(wire.map(message => message.role), ["user", "assistant", "user"]);
    assert.ok(JSON.stringify(wire[0].content).includes(firstText));
    assert.ok(JSON.stringify(wire[1].content).includes("FIRST_NATIVE_ANSWER"));
    assert.ok(JSON.stringify(wire[2].content).includes(secondText));
    const cold = (await persisted()).entries;
    const inputs = cold.filter(entry => entry.type === "accepted_input");
    assert.equal(inputs.length, 2); assert.deepEqual(inputs[0], firstInput[0]);
    assert.deepEqual(inputs[1].messages, [{ role: "user", content: [{ type: "text", text: secondText }] }]);
    assert.ok(inputs.every(entry => entry.runtimeCommit?.receiptId));
    assert.notEqual(inputs[0].turnId, inputs[1].turnId);
    assert.equal(cold.filter(entry => entry.type === "turn_result").length, 2);
    const secondRecords = records.slice(recordBoundary);
    const canonical = secondRecords.find(record => record.name === "request.canonical");
    assert.ok(canonical);
    const context = secondRecords.find(record => record.name === "context.initialized"
      && (record.data.snapshot as ContextSnapshot).contextId === canonical.data.contextId);
    assert.ok(context);
    const snapshot = context.data.snapshot as ContextSnapshot;
    assert.deepEqual(snapshot.messages.map(message => message.value.role), ["user", "assistant", "user"]);
    assert.ok(JSON.stringify(snapshot.messages[0].value).includes(firstText));
    assert.ok(JSON.stringify(snapshot.messages[1].value).includes("FIRST_NATIVE_ANSWER"));
    assert.ok(JSON.stringify(snapshot.messages[2].value).includes(secondText));
    assert.equal(canonical.correlation.contextId, snapshot.contextId);
    const request = canonical.data.request as CanonicalModelRequest;
    assert.ok(JSON.stringify(request.messages).includes(firstText));
    assert.ok(JSON.stringify(request.messages).includes(secondText));
    assert.equal(modelRequests.length, 2);
    // The sidecar observation is JSON; optional undefined properties are omitted.
    assert.deepEqual(request, JSON.parse(JSON.stringify(modelRequests[1])));
    const savedRequest = cold.filter(entry => entry.type === "model_request" && entry.turnId === inputs[1].turnId);
    assert.equal(savedRequest.length, 1);
    assert.ok(savedRequest[0].type === "model_request");
    assert.deepEqual(savedRequest[0].request, request);
    assert.equal((canonical.data.sourceMapping as { status: string }).status, "unavailable");
  } finally {
    await connection?.close();
    await rm(root, { recursive: true, force: true });
  }
});
