import assert from "node:assert/strict";
import test from "node:test";

import { HttpModuleClient } from "../../src/composition/HttpModuleClient.ts";
import { createKnowledgeModulePort } from "../../src/composition/domainPorts.ts";

const binding = {
  enabled: true,
  implementationId: "w8.knowledge",
  contract: "staffdeck.knowledge/v1",
  transport: "module-http-v2",
  endpoint: "http://module.test",
  manifestPath: "/manifest",
  callPath: "/call",
  methods: ["query"],
};

function response(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function manifest(methods = ["query"]) {
  return { protocolVersion: "2.0", implementationId: binding.implementationId, contract: binding.contract,
    transport: binding.transport, methods };
}

test("W8 incompatible manifest is rejected before domain call and can be retried", async () => {
  let manifestCalls = 0;
  let callRequests = 0;
  const fetchImpl = async (url) => {
    if (new URL(url).pathname === "/manifest") {
      manifestCalls += 1;
      return response(manifest(manifestCalls === 1 ? ["other"] : ["query"]));
    }
    callRequests += 1;
    return response({ kind: "response", messageId: "response-1", inReplyTo: "module-http-1", requestId: "request",
      ok: true, payload: { result: { accepted: true } } });
  };
  const client = new HttpModuleClient(binding, fetchImpl);
  await assert.rejects(() => client.call({ runId: "run", operationId: "operation", requestId: "request", module: "knowledge", payload: {} }),
    (error) => error?.code === "MODULE_PROTOCOL_INCOMPATIBLE");
  const result = await client.call({ runId: "run", operationId: "operation", requestId: "request", module: "knowledge", payload: {} });
  assert.equal(result.ok, true);
  assert.equal(manifestCalls, 2);
  assert.equal(callRequests, 1, "incompatible manifest must not dispatch a module call");
});

test("W8 structured module errors map without losing compatibility fields", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (new URL(url).pathname === "/manifest") return response(manifest());
    const request = JSON.parse(String(init?.body));
    return response({ kind: "response", messageId: "response-1", inReplyTo: request.messageId, requestId: request.requestId,
      ok: false, code: "KNOWLEDGE_BASE_NOT_FOUND",
      error: { code: "KNOWLEDGE_BASE_NOT_FOUND", message: "Knowledge base does not exist.", retryability: "unsafe", details: { knowledgeBaseId: "missing" } },
    }, 422);
  };
  try {
    const knowledge = createKnowledgeModulePort(binding);
    await assert.rejects(() => knowledge.call("query", { query: "missing" }), (error) => {
      assert.equal(error?.code, "KNOWLEDGE_BASE_NOT_FOUND");
      assert.equal(error?.message, "Knowledge base does not exist.");
      assert.equal(error?.retryability, "unsafe");
      assert.deepEqual(error?.details, { knowledgeBaseId: "missing" });
      return true;
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
