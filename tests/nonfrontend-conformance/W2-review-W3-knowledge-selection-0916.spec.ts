import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { createKnowledgeAgentTools } from "../../src/composition/knowledgeAgentTools.js";
import type { ExternalModuleBinding, ModulePortSelection } from "../../src/composition/types.js";

const context = {} as Parameters<NonNullable<Awaited<ReturnType<typeof createKnowledgeAgentTools>>[number]["execute"]>>[1];
function binding(endpoint = "http://127.0.0.1:1"): ExternalModuleBinding {
  return { enabled: true, implementationId: "w2-review-knowledge", contract: "staffdeck.knowledge/v1",
    transport: "module-http-v2", endpoint, manifestPath: "/manifest", callPath: "/call",
    methods: ["query", "get_document"], agentMethods: ["query", "get_document"] };
}

test("W2: selection is the actual closed-over port record and stays out of wire", async t => {
  const requests: Record<string, unknown>[] = [];
  let discovery = 0;
  const server = createServer(async (request, response) => {
    response.setHeader("content-type", "application/json");
    if (request.method === "GET") {
      discovery += 1;
      response.end(JSON.stringify({ protocolVersion: "2.0", implementationId: "w2-review-knowledge",
        contract: "staffdeck.knowledge/v1", transport: "module-http-v2", methods: ["query", "get_document"] }));
      return;
    }
    let body = "";
    for await (const chunk of request) body += chunk;
    const call = JSON.parse(body) as Record<string, unknown>;
    requests.push(call);
    response.end(JSON.stringify({ kind: "response", messageId: "response", inReplyTo: call.messageId,
      requestId: call.requestId, ok: true, payload: { result: { operation: (call.payload as any).operation, reviewed: true } } }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const originalScope = { kind: "session" as const, id: "w2-original-session" };
  const selection: ModulePortSelection = { scope: originalScope, instancePolicy: "single" };
  const tools = await createKnowledgeAgentTools(binding(`http://127.0.0.1:${address.port}`), selection);
  assert.equal(Object.keys(tools).join(","), "0,1");
  const descriptor = Object.getOwnPropertyDescriptor(tools, "selection");
  assert.ok(descriptor); assert.equal(descriptor.enumerable, false); assert.equal(descriptor.writable, false); assert.equal(descriptor.configurable, false);
  const selected = tools.selection!;
  assert.equal(selected.adapterId, "module-http-v2:knowledge:call");
  assert.equal(selected.record.moduleId, "knowledge");
  assert.deepEqual(selected.record.scope, { kind: "session", id: "w2-original-session" });
  assert.equal(selected.record.instancePolicy, "single");
  assert.ok(Object.isFrozen(selected)); assert.ok(Object.isFrozen(selected.record));
  originalScope.id = "mutated-after-construction";
  assert.equal(selected.record.scope.id, "w2-original-session");
  await tools[0]!.execute({ query: "review" }, context);
  await tools[1]!.execute({ document_id: "doc" }, context);
  assert.equal(discovery, 1); assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.runId, "knowledge");
    assert.equal(request.scope, undefined); assert.equal(request.instanceId, undefined); assert.equal(request.adapterId, undefined);
    assert.equal(JSON.stringify(request).includes("w2-original-session"), false);
  }
  assert.equal(Reflect.get({ ...tools }, "selection"), undefined);
});

test("W2: omitted selection and disabled methods do not invent lifetime or construct a port", async () => {
  const legacy = await createKnowledgeAgentTools(binding());
  assert.deepEqual(legacy.map(tool => tool.name), ["knowledge_query", "knowledge_get_document"]);
  assert.equal(Object.hasOwn(legacy, "selection"), false);
  const disabled = await createKnowledgeAgentTools({ ...binding(), agentMethods: [] }, { scope: { kind: "session", id: "disabled" } });
  assert.deepEqual(disabled, []); assert.equal(Object.hasOwn(disabled, "selection"), false);
  await assert.rejects(createKnowledgeAgentTools(binding(), { scope: { kind: "session", id: "" } }), /scope.id/);
});

test("W2: REST selections are actual per-instance records", async t => {
  let capabilities = 0;
  const server = createServer((_request, response) => {
    capabilities += 1;
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ api_protocol: "knowledge-core/v1", modules: {}, operations: { query: { method: "POST", path: "/query" } } }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const configured: ExternalModuleBinding = { ...binding(`http://127.0.0.1:${address.port}`), contract: "knowledge-core/v1", transport: "rest-http-v1", methods: ["query"], agentMethods: ["query"] };
  const selection: ModulePortSelection = { scope: { kind: "operation", id: "preflight" } };
  const first = await createKnowledgeAgentTools(configured, selection);
  const second = await createKnowledgeAgentTools(configured, selection);
  assert.equal(capabilities, 2);
  assert.deepEqual(first.selection!.record.scope, selection.scope);
  assert.equal(first.selection!.record.instancePolicy, "parallel");
  assert.notEqual(first.selection!.record.instanceId, second.selection!.record.instanceId);
});
