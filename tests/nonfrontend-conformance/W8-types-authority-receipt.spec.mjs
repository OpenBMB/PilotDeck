import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.ts";
import { MODULE_SLOT_CONTRACTS } from "../../src/composition/contracts.ts";
import { MODULE_HTTP_TRANSPORT } from "../../src/composition/types.ts";
import {
  MODULE_PROTOCOL_VERSION,
  validateModuleMessage,
} from "../../src/agent/modules/protocol.ts";

const root = new URL("../../", import.meta.url);

test("W8 type authority keeps domain, Module Protocol, Gateway, and ACP sources distinct", async () => {
  assert.deepEqual(MODULE_SLOT_CONTRACTS, {
    agentLoop: "pilotdeck.agent-loop/v1",
    skills: "pilotdeck.skills/v1",
    tools: "pilotdeck.tools/v1",
    context: "pilotdeck.context/v1",
    modelProvider: "pilotdeck.model/v1",
    knowledge: "staffdeck.knowledge/v1",
  });
  assert.equal(MODULE_HTTP_TRANSPORT, "module-http-v2");
  assert.equal(MODULE_PROTOCOL_VERSION, "2.0");

  const moduleCall = {
    kind: "request",
    messageId: "message-1",
    method: "module_call",
    runId: "run-1",
    operationId: "operation-1",
    requestId: "request-1",
    module: "model",
    payload: {},
  };
  assert.deepEqual(validateModuleMessage(moduleCall), { ok: true });
  assert.equal(validateModuleMessage({ ...moduleCall, module: "gateway" }).code, "INVALID_MODULE");

  const schema = JSON.parse(await readFile(new URL("docs/pilotdeck-module-protocol-v2.schema.json", root), "utf8"));
  assert.equal(schema.$id, "https://pilotdeck.dev/schema/module-protocol-2.0.json");
  assert.equal(schema.title, "PilotDeck Module Protocol v2.0");
  assert.deepEqual(schema.$defs.moduleCallRequest.required, [
    "kind", "messageId", "method", "runId", "operationId", "requestId", "module", "payload",
  ]);
  assert.deepEqual(schema.$defs.error.properties.retryability.enum, ["safe", "unsafe", "retry_after_status"]);
});

test("W8 Gateway and ACP authorities remain separate protocol boundaries", async () => {
  const gatewaySource = await readFile(new URL("src/gateway/protocol/types.ts", root), "utf8");
  assert.match(gatewaySource, /export interface Gateway \{/);
  for (const method of ["submitTurn", "newSession", "closeSession", "describeServer"]) {
    assert.match(gatewaySource, new RegExp(`\\b${method}\\s*\\(`));
  }

  const acpSource = await readFile(new URL("src/adapters/acp/AcpGatewayAdapter.ts", root), "utf8");
  assert.match(acpSource, /contract: "AcpGatewayAdapter\.Gateway"/);
  assert.match(acpSource, /input\.protocolVersion !== 1/);
  assert.match(acpSource, /protocolVersion: 1/);

  const gateway = {
    newSession: async () => ({ sessionKey: "session" }),
    submitTurn: async function* () {},
    closeSession: async () => {},
    abortTurnWithConfirmation: async () => ({
      sessionKey: "session", runId: "run", request: "no_active_turn", cleanup: "normal_path_completed",
    }),
  };
  const adapterOptions = {
    gateway,
    projectKey: "project",
    prepareSession: async ({ sessionKey }) => ({ sessionKey }),
    sendUpdate: async () => {},
  };
  const unsupported = new AcpGatewayAdapter(adapterOptions);
  assert.throws(() => unsupported.initialize({ protocolVersion: 2 }), (error) => error?.code === "UNSUPPORTED_VERSION");
  const adapter = new AcpGatewayAdapter(adapterOptions);
  assert.equal(adapter.initialize({ protocolVersion: 1 }).protocolVersion, 1);
  assert.throws(() => adapter.initialize({ protocolVersion: 2 }), /cannot initialize again/);
});
