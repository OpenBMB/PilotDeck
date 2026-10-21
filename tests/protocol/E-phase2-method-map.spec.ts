import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { Ajv2020 } from "ajv/dist/2020.js";
import * as protocol from "../../src/agent/modules/protocol.js";
import { GatewayWsConnection, type GatewayTextConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../../src/gateway/protocol/version.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION as SDK_VERSION } from "../../packages/sdk/src/gateway-protocol.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB } from "../../src/web/client/protocol.js";
import { experimentalEntities } from "../../packages/sdk/src/entities.js";
import { experimentalExecutionEntities } from "../../packages/sdk/src/execution-entities.js";
import { createSidecarDefaultModuleDispatcher } from "../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostSteerCommit } from "../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

function source(path: string): ts.SourceFile {
  return ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function descendants(node: ts.Node): ts.Node[] {
  const result: ts.Node[] = [];
  const visit = (child: ts.Node) => { result.push(child); child.forEachChild(visit); };
  visit(node);
  return result;
}

function literal(node: ts.Node | undefined): string | undefined {
  return node && ts.isStringLiteral(node) ? node.text : undefined;
}

function line(node: ts.Node): number {
  return node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;
}

function named(sourceFile: ts.SourceFile, name: string): ts.Node {
  const found = descendants(sourceFile).find(node => (ts.isTypeAliasDeclaration(node)
    || ts.isInterfaceDeclaration(node) || ts.isMethodDeclaration(node)
    || ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && "name" in node
    && (node.name as ts.Node | undefined)?.getText(sourceFile) === name);
  assert.ok(found, name);
  return found;
}

function literals(node: ts.Node): string[] {
  return descendants(node).filter(ts.isStringLiteral).map(item => item.text);
}

const frames = source("src/gateway/protocol/frames.ts");
const server = source("src/gateway/server/GatewayWsConnection.ts");
const gateway = source("src/gateway/protocol/types.ts");
const declaration = named(frames, "WsGatewayMethod") as ts.TypeAliasDeclaration;
assert.ok(ts.isUnionTypeNode(declaration.type));
const methods = declaration.type.types.map(type => {
  assert.ok(ts.isLiteralTypeNode(type));
  assert.ok(ts.isStringLiteral(type.literal));
  return type.literal.text;
});
const gatewayInterface = named(gateway, "Gateway") as ts.InterfaceDeclaration;
const signatures = new Map(gatewayInterface.members.filter(ts.isMethodSignature).map(member => [member.name.getText(), member]));
const capabilityDeclaration = named(gateway, "GatewayCapability");
const capabilityNames = literals(capabilityDeclaration);
const inProcess = source("src/gateway/client/InProcessGateway.ts");
const capabilityProducer = named(inProcess, "capabilities") as ts.VariableDeclaration;
assert.ok(capabilityProducer.initializer && ts.isAsExpression(capabilityProducer.initializer));
const advertisedNames = [...new Set(literals(capabilityProducer.initializer.expression))];
const dispatch = named(server, "dispatchRequest");
const cases = descendants(dispatch).filter(ts.isCaseClause);
const routes = new Map(cases.map(clause => [literal(clause.expression)!, clause]));

type SdkCall = { method: string; path: string; line: number; expression: string };
const sdkCalls: SdkCall[] = [];
const dynamicCalls: { path: string; line: number; expression: string }[] = [];
for (const file of readdirSync("packages/sdk/src").filter(file => file.endsWith(".ts"))) {
  const path = `packages/sdk/src/${file}`;
  for (const node of descendants(source(path)).filter(ts.isCallExpression)) {
    const callee = node.expression;
    const operation = ts.isPropertyAccessExpression(callee) ? callee.name.text
      : ts.isIdentifier(callee) ? callee.text : undefined;
    if (!["request", "requestOptional", "stream"].includes(operation ?? "")) continue;
    // The public SDK request wrappers forward the first argument to the transport.
    // Filter model/collection streams, which do not carry a wire method string.
    const method = literal(node.arguments[0]);
    if (method) sdkCalls.push({ method, path, line: line(node), expression: callee.getText() });
    else if (node.arguments[0]?.getText() === "method") dynamicCalls.push({ path, line: line(node), expression: callee.getText() });
  }
}

function routeHandler(method: string): string {
  if (method === "submit_turn") return "submitTurn";
  const clause = routes.get(method)!;
  const calls = descendants(clause).filter(ts.isCallExpression);
  const direct = calls.find(call => ts.isPropertyAccessExpression(call.expression)
    && call.expression.expression.getText() === "this.options.gateway");
  if (direct) return (direct.expression as ts.PropertyAccessExpression).name.text;
  const capability = calls.find(call => call.expression.getText() === "this.requireCapability");
  if (capability) return literal(capability.arguments[1])!;
  const skill = calls.find(call => call.expression.getText() === "requireSkillMethod");
  assert.ok(skill && skill.arguments[0] && ts.isPropertyAccessExpression(skill.arguments[0]), method);
  return skill.arguments[0].name.text;
}

const gatewayRows = methods.map(method => {
  const handler = routeHandler(method);
  const signature = signatures.get(handler);
  assert.ok(signature, `${method} -> ${handler}`);
  const route = method === "submit_turn" ? named(server, "handleRequest") : routes.get(method)!;
  return { method, handler, routeLine: line(route), signatureLine: line(signature),
    signature: signature.getText(), optional: Boolean(signature.questionToken),
    sdk: sdkCalls.filter(call => call.method === method).map(call => `${call.path}:${call.line}`),
    missing: !signature.questionToken ? "required port" : literals(route).includes("CAPABILITY_UNAVAILABLE")
      || descendants(route).some(node => ts.isCallExpression(node) && node.expression.getText() === "this.requireCapability")
      ? "CAPABILITY_UNAVAILABLE" : method.startsWith("skill_") ? "not_configured"
      : "explicit legacy fallback / error; inspect route" };
});

const moduleSource = source("src/agent/modules/protocol.ts");
const moduleDispatcher = source("src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts");
const moduleSchema = JSON.parse(readFileSync("docs/pilotdeck-module-protocol-v2.schema.json", "utf8"));
const moduleGroups = ["context", "model", "budget", "turn", "capability", "permission", "lifecycle", "event"] as const;
const consumers = {
  context: ["context/hostContextRuntime.ts"], model: ["llm/hostModelInvokerPort.ts", "../../cli/pilotdeck-agent-loop-default-factory.ts"],
  budget: ["budget/hostModelBudgetPort.ts"], turn: ["turn/hostTurnCallbacks.ts"],
  capability: ["capability/hostToolPort.ts", "capability/hostPlanTodoPort.ts"],
  permission: ["permission/hostPermissionDecisionPort.ts"], lifecycle: ["lifecycle/hostLifecycleRuntime.ts"],
  event: ["events/hostAgentEventBridge.ts"],
};
const manifest = named(moduleDispatcher, "hostModuleCapabilities");
const moduleRows = moduleGroups.flatMap(module => {
  const key = `HOST_${module.toUpperCase()}_MODULE_METHODS` as keyof typeof protocol;
  const supported = protocol[key] as readonly string[];
  return supported.map(method => {
    const branches = descendants(moduleDispatcher).filter(ts.isBinaryExpression).filter(node =>
      node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken && literal(node.right) === method
      && (node.left.getText() === "operation" || node.left.getText() === 'stringField(call.payload, "operation")'));
    // Single-method permission/lifecycle/event handlers reject with !==.
    const guards = descendants(moduleDispatcher).filter(ts.isBinaryExpression).filter(node =>
      node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken && literal(node.right) === method
      && node.left.getText() === 'stringField(call.payload, "operation")');
    return { module, method, declarationLine: line(named(moduleSource, key)),
      branchLines: [...branches, ...guards].map(line), manifest: literals(manifest).includes(method),
      consumers: consumers[module].flatMap(file => {
        const path = `src/agent/modules/${file}`;
        return descendants(source(path)).filter(ts.isStringLiteral).filter(node => node.text === method)
          .map(node => `${path}:${line(node)}`);
      }) };
  });
});

test("current Gateway declarations, routes, port signatures and all SDK literal calls agree", t => {
  assert.equal(new Set(methods).size, methods.length);
  assert.deepEqual([...routes.keys(), "submit_turn"].sort(), [...methods].sort());
  assert.deepEqual([...new Set(sdkCalls.map(call => call.method))].filter(method => !methods.includes(method)), []);
  assert.deepEqual(dynamicCalls.map(({ path, expression }) => [path, expression]).sort(), [
    ["packages/sdk/src/client.ts", "this.transport.request"],
    ["packages/sdk/src/client.ts", "transport.request"],
  ]);
  assert.equal(SDK_VERSION, PILOTDECK_GATEWAY_PROTOCOL_VERSION);
  assert.equal(PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB, PILOTDECK_GATEWAY_PROTOCOL_VERSION);
  assert.deepEqual([...capabilityNames].sort(), [...advertisedNames].sort());
  const catalog = readFileSync("docs/plan/phase-2/current-method-map.md", "utf8");
  assert.deepEqual([...catalog.matchAll(/^\| `gateway\.([^`]+)` /gm)].map(match => match[1]), methods);
  t.diagnostic(`${gatewayRows.length} Gateway methods, ${new Set(sdkCalls.map(call => call.method)).size} SDK methods, ${dynamicCalls.length} transparent wrappers`);
});

test("every current host method has the same schema enum, dispatcher branch and manifest declaration", t => {
  for (const module of moduleGroups) {
    const actual = moduleRows.filter(row => row.module === module).map(row => row.method);
    assert.deepEqual(moduleSchema.$defs.hostModules.properties[module].properties.methods.items.enum, actual);
  }
  for (const row of moduleRows) {
    assert.ok(row.branchLines.length, `${row.module}.${row.method} dispatcher`);
    assert.equal(row.manifest, true, `${row.module}.${row.method} manifest`);
    assert.ok(row.consumers.length, `${row.module}.${row.method} consumer`);
  }
  assert.deepEqual(literals(named(moduleSource, "ModuleOutcome")), moduleSchema.$defs.outcome.enum);
  assert.deepEqual(literals(named(moduleSource, "ModuleRetryability")), moduleSchema.$defs.error.properties.retryability.enum);
  const schemaMethods = [moduleSchema.$defs.executeRequest.properties.method.const,
    moduleSchema.$defs.moduleCallRequest.properties.method.const,
    ...moduleSchema.$defs.controlRequest.properties.method.enum];
  for (const method of schemaMethods) {
    assert.ok(descendants(named(moduleSource, "validateModuleMessage")).some(node =>
      ts.isBinaryExpression(node) && node.left.getText() === "message.method" && literal(node.right) === method), method);
  }
  t.diagnostic(`${moduleRows.length} host operations across ${moduleGroups.length} modules; ${schemaMethods.length} request envelope methods`);
  if (process.env.PILOTDECK_E_METHOD_MAP) writeFileSync(process.env.PILOTDECK_E_METHOD_MAP,
    JSON.stringify({ gateway: gatewayRows, modules: moduleRows, dynamicCalls, capabilityNames }, null, 2));
});

test("schema matches runtime for reserved unknown execute fields and extension fields", () => {
  const ajv = new Ajv2020({ strict: false, formats: { "date-time": value => Number.isFinite(Date.parse(value)) } });
  const validate = ajv.compile(moduleSchema);
  const base = { kind: "request", messageId: "m", method: "execute", runId: "r", operationId: "o", requestId: "q", payload: {} };
  for (const field of ["attemptId", "stepId"]) {
    const sample = { ...base, [field]: "not-public" };
    assert.equal(protocol.validateModuleMessage(sample).ok, false, field);
    assert.equal(validate(sample), false, `${field}: ${JSON.stringify(validate.errors)}`);
  }
  assert.equal(validate({ ...base, extension: { future: true } }), true);
  assert.equal(protocol.validateModuleMessage({ ...base, extension: { future: true } }).ok, true);
  assert.equal(validate({ ...base, method: "future_method" }), false);
  assert.equal(protocol.validateModuleMessage({ ...base, method: "future_method" }).ok, false);
});

test("actual Gateway frame path rejects unknown method and absent optional capabilities without effects", async () => {
  let receive!: (message: string) => void;
  let resolve!: (value: Record<string, unknown>) => void;
  let descriptions = 0;
  const channel: GatewayTextConnection = { onMessage(handler) { receive = handler; }, onClose() {},
    sendText(message) { resolve(JSON.parse(message)); }, close() { assert.fail("unexpected close"); } };
  new GatewayWsConnection(channel, { token: "fixture", serverVersion: "fixture", gateway: {
    async describeServer() { descriptions++; return { mode: "remote", capabilities: [] }; },
  } as unknown as Gateway });
  const send = (frame: unknown) => new Promise<Record<string, unknown>>(done => {
    resolve = done; receive(JSON.stringify(frame));
  });
  assert.equal((await send({ type: "hello", protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
    clientName: "test", clientVersion: "fixture", token: "fixture" })).type, "hello_ok");
  for (const [method, code] of [["future_method", "gateway_request_failed"], ["entities_query_v2", "CAPABILITY_UNAVAILABLE"],
    ["project_files_list", "CAPABILITY_UNAVAILABLE"], ["skill_read", "not_configured"]]) {
    const response = await send({ type: "request", id: method, method, params: { extension: "ignored" } });
    assert.equal(response.ok, false);
    assert.equal((response.error as { code: string }).code, code);
  }
  assert.equal(descriptions, 1);
});

test("SDK entity capability negatives send no request and do not fall back to legacy history", async () => {
  let requests = 0;
  const transport = { async connect() { return { mode: "remote" as const, protocolVersion: SDK_VERSION, serverVersion: "fixture", capabilities: ["entities_query"] }; },
    async request() { requests++; throw new Error("must not send"); } };
  const unavailable = (error: unknown) => (error as { code?: string }).code === "CAPABILITY_UNAVAILABLE";
  await assert.rejects(experimentalEntities(transport).query({ projectId: "p", sessionId: "s" }), unavailable);
  await assert.rejects(experimentalExecutionEntities(transport).query("s"), unavailable);
  assert.equal(requests, 0);
});

test("legacy single-tool payload without operation is rejected before any tool effect", async () => {
  let effects = 0;
  const dispatcher = createSidecarDefaultModuleDispatcher({
    config: { provider: "fixture", model: "m", cwd: process.cwd(), permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
    input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
    steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
    capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    modules: createSidecarModuleComposition({ model: {
      async prepare({ request }) { return { request, provider: "fixture", model: "m" }; }, async *stream() {},
    }, toolExecution: { list: () => [], executeAll: async () => { effects++; return []; } } }),
  });
  try {
    await assert.rejects(dispatcher.handlers.capability!({ kind: "request", method: "module_call", module: "capability",
      messageId: "m", runId: "r", operationId: "o", requestId: "q",
      payload: { name: "fixture", toolCallId: "tool", arguments: {} } }), /operation must be a non-empty string/);
    assert.equal(effects, 0);
  } finally { await dispatcher.dispose(); }
});
