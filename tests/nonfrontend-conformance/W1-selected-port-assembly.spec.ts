import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { createRuntimeModulePorts } from "../../src/composition/runtimePorts.js";
import { createKnowledgeModulePort, createSkillManagementPort, createSkillModulePort } from "../../src/composition/domainPorts.js";
import { readSelectedPortAssembly, retainSelectedPortAssembly } from "../../src/composition/portAssembly.js";
import { validateModuleAssembly } from "../../src/composition/moduleAssembly.js";
import { MODULE_DOMAIN_IDS, MODULE_SLOT_CONTRACTS, type ExternalModuleBinding } from "../../src/composition/types.js";

function binding(slot: keyof typeof MODULE_DOMAIN_IDS, implementationId = "selected-service"): ExternalModuleBinding {
  return { enabled: true, implementationId, contract: MODULE_SLOT_CONTRACTS[slot], transport: "module-http-v2",
    endpoint: "http://127.0.0.1:1", manifestPath: "/manifest", callPath: "/call",
    methods: slot === "modelProvider" ? ["prepare", "stream"] : slot === "tools" ? ["execute"]
      : slot === "context" ? ["prepare_for_model"] : slot === "skills" ? ["list", "read"] : ["query"] };
}

test("W1 actual runtime factories retain distinct instances in same/different sessions with stable domain and adapter identities", () => {
  const bindings = { modelProvider: binding("modelProvider"), tools: binding("tools"), context: binding("context") };
  const first = createRuntimeModulePorts(bindings, "session-a");
  const same = createRuntimeModulePorts(bindings, "session-a");
  const other = createRuntimeModulePorts({ ...bindings, context: binding("context", "replacement-service") }, "session-b");
  const ids = new Set<string>();
  for (const [ports, session] of [[first, "session-a"], [same, "session-a"], [other, "session-b"]] as const) {
    for (const [name, domain] of [["model", "model"], ["tools", "tools"], ["context", "context"]] as const) {
      const port = ports[name]!;
      const selected = readSelectedPortAssembly(port)!;
      assert.ok(selected); assert.equal(selected.record.moduleId, domain);
      assert.deepEqual(selected.record.scope, { kind: "session", id: session });
      assert.equal(selected.record.instancePolicy, "parallel");
      assert.notEqual(selected.adapterId, selected.record.contract);
      assert.notEqual(selected.adapterId, selected.record.implementationId);
      assert.equal(readSelectedPortAssembly(port), selected);
      assert.equal(ids.has(selected.record.instanceId), false); ids.add(selected.record.instanceId);
      assert.equal(readSelectedPortAssembly({ ...port }), undefined);
    }
  }
  assert.equal(ids.size, 9);
  assert.notEqual(first.context, same.context);
  assert.equal(readSelectedPortAssembly(first.context!)!.adapterId, readSelectedPortAssembly(other.context!)!.adapterId);
  assert.equal(readSelectedPortAssembly(other.context!)!.record.implementationId, "replacement-service");
  assert.deepEqual(Object.keys(first), ["model", "tools", "context"]);
  assert.deepEqual(createRuntimeModulePorts(undefined, "session"), {});
});

test("W1 selected records own immutable scope and method snapshots while original Ports and callbacks remain intact", () => {
  const originalMethod = () => "original-result";
  const port = { originalMethod };
  const scope = { kind: "project" as const, id: "original-project" };
  const methods = ["originalMethod"];
  const input = { moduleId: "tools", adapterId: "module-http-v2:tools", contract: "ToolPort", version: "1",
    implementationId: "selected-service", owner: "test", scope, methods,
    lifecycle: { activate: "existing", ready: "existing", stopAccepting: "existing", drain: "existing", dispose: "existing", rollback: "existing" },
    gaps: "Local adapter only" };
  assert.equal(retainSelectedPortAssembly(port, input), port);
  scope.id = "later-project"; methods.push("laterMethod");
  const selected = readSelectedPortAssembly(port)!;
  assert.deepEqual(selected.record.scope, { kind: "project", id: "original-project" });
  assert.deepEqual(selected.record.provides[0]!.methods, ["originalMethod"]);
  assert.ok(Object.isFrozen(selected)); assert.ok(Object.isFrozen(selected.record));
  assert.ok(Object.isFrozen(selected.record.scope)); assert.ok(Object.isFrozen(selected.record.provides[0]!.methods));
  assert.throws(() => { (selected.record.scope as { id: string }).id = "changed"; }, TypeError);
  assert.throws(() => retainSelectedPortAssembly(port, input), /already retained/);
  assert.deepEqual(Object.keys(port), ["originalMethod"]);
  assert.equal(port.originalMethod, originalMethod); assert.equal(port.originalMethod(), "original-result");
  assert.equal(readSelectedPortAssembly(Object.create(port)), undefined);
});

test("W1 explicit local scope does not change Context wire binding; single policy is validated only in original assembly set", () => {
  const selection = { scope: { kind: "operation" as const, id: "descriptor-read" }, instancePolicy: "single" as const };
  const first = createRuntimeModulePorts({ tools: binding("tools") }, "session-a", selection);
  const second = createRuntimeModulePorts({ tools: binding("tools") }, "session-a", selection);
  const one = readSelectedPortAssembly(first.tools!)!.record;
  const two = readSelectedPortAssembly(second.tools!)!.record;
  assert.deepEqual(one.scope, selection.scope); assert.equal(one.instancePolicy, "single");
  assert.throws(() => validateModuleAssembly([one, two]), /Conflicting single/);
  assert.throws(() => createRuntimeModulePorts({ context: binding("context") }, "session", {
    scope: { kind: "session", id: "" },
  }), /scope.id/);
});

test("W1 domain factories bind explicit caller scopes to actual final frozen objects and leave legacy scope unknown", () => {
  const scope = { scope: { kind: "session" as const, id: "session-a" } };
  const factories = [
    () => createSkillModulePort(binding("skills"), scope),
    () => createSkillManagementPort(binding("skills"), { scope: { kind: "operation", id: "management-call" } }),
    () => createKnowledgeModulePort(binding("knowledge"), scope),
    () => createKnowledgeModulePort({ ...binding("knowledge"), contract: "knowledge-core/v1", transport: "rest-http-v1" }, scope),
  ];
  const ids = new Set<string>();
  for (const factory of factories) {
    const first = factory(); const second = factory();
    assert.ok(Object.isFrozen(first));
    const selected = readSelectedPortAssembly(first)!;
    const repeated = readSelectedPortAssembly(second)!;
    assert.notEqual(selected.record.instanceId, repeated.record.instanceId);
    ids.add(selected.record.instanceId);
    assert.equal(selected.record.implementationId, "selected-service");
    assert.equal(selected.record.observation.tracking, "incomplete");
    assert.equal(selected.record.state.some(item => item.kind === "authority"), false);
    assert.equal(selected.record.requires.length, 0);
  }
  assert.equal(ids.size, 4);
  const discovery = factories[0]!(); const management = factories[1]!();
  assert.equal(readSelectedPortAssembly(discovery)!.record.moduleId, "skills");
  assert.equal(readSelectedPortAssembly(management)!.record.moduleId, "skills");
  assert.notEqual(readSelectedPortAssembly(discovery)!.adapterId, readSelectedPortAssembly(management)!.adapterId);
  assert.equal(readSelectedPortAssembly(createSkillModulePort(binding("skills"))), undefined);
  assert.equal(readSelectedPortAssembly(createSkillManagementPort(binding("skills"))), undefined);
  assert.equal(readSelectedPortAssembly(createKnowledgeModulePort(binding("knowledge"))), undefined);
});

test("W1 selected metadata leaves native HTTP payloads, cached discovery and original Context/Skill/Knowledge results unchanged", async t => {
  const requests: Record<string, any>[] = []; let discoveries = 0;
  const server = createServer(async (request, response) => {
    response.setHeader("content-type", "application/json");
    const slot = request.url!.split("/")[1] as "context" | "skills" | "knowledge" | "tools";
    const selected = binding(slot);
    if (request.method === "GET") {
      discoveries++;
      response.end(JSON.stringify({ protocolVersion: "2.0", implementationId: selected.implementationId,
        contract: selected.contract, transport: selected.transport, methods: selected.methods })); return;
    }
    let body = ""; for await (const chunk of request) body += chunk;
    const value = JSON.parse(body); requests.push(value);
    const payload = slot === "tools" ? { type: "success", toolCallId: value.payload.toolCallId, toolName: value.payload.name,
      content: [{ type: "text", text: "original-tool" }], startedAt: "2026-10-24T00:00:00Z", completedAt: "2026-10-24T00:00:01Z" }
      : { result: slot === "context" ? { systemPromptParts: ["original-context"] }
        : slot === "skills" ? [{ name: "original-skill", path: "/skill" }] : { original: true } };
    response.end(JSON.stringify({ kind: "response", messageId: "response-" + requests.length, inReplyTo: value.messageId,
      requestId: value.requestId, ok: true, payload }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const configured = (slot: "context" | "skills" | "knowledge" | "tools") => ({ ...binding(slot),
    endpoint: `http://127.0.0.1:${address.port}`, manifestPath: `/${slot}/manifest`, callPath: `/${slot}/call` });
  const context = createRuntimeModulePorts({ context: configured("context") }, "wire-session", {
    scope: { kind: "operation", id: "local-descriptor-scope" },
  }).context!;
  const input = { sessionId: "wire-session", turnId: "turn", cwd: "/fixture", provider: "remote", model: "model",
    permissionMode: "default" as const, additionalWorkingDirectories: [], messages: [], tools: [] };
  assert.deepEqual(await context.prepareForModel(input), { systemPromptParts: ["original-context"] });
  const skills = createSkillModulePort(configured("skills"), { scope: { kind: "session", id: "wire-session" } });
  assert.deepEqual(await skills.list({ projectKey: "project" }), [{ name: "original-skill", path: "/skill" }]);
  const knowledge = createKnowledgeModulePort(configured("knowledge"), { scope: { kind: "session", id: "wire-session" } });
  const metadata = readSelectedPortAssembly(knowledge);
  for (let i = 0; i < 2; i++) assert.deepEqual(await knowledge.call("query", { query: "original" }), { original: true });
  const tools = createRuntimeModulePorts({ tools: { ...configured("tools"), tools: [{ name: "remote_tool", description: "original",
    inputSchema: { type: "object" }, readOnly: true, concurrencySafe: true }] } }, "wire-session").tools!;
  const results = await tools.executeAll([{ id: "tool-call", name: "remote_tool", input: { original: true } }], {
    ...input, permissionContext: { mode: "default", rules: { allow: [], deny: [], ask: [] }, cwd: "/fixture",
      additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false },
  } as never, { sessionId: "wire-session", turnId: "turn", runId: "run" });
  assert.equal(results[0]!.type, "success"); assert.equal(results[0]!.toolCallId, "tool-call");
  assert.deepEqual(results[0]!.content, [{ type: "text", text: "original-tool" }]);
  assert.equal(discoveries, 4); assert.equal(requests.length, 5);
  assert.equal(requests[0]!.runId, "wire-session"); assert.equal(requests[0]!.operationId, "context-wire-session");
  assert.equal(requests[0]!.payload.input.sessionId, "wire-session");
  for (const request of requests) {
    assert.equal(request.expectedWaitId, undefined); assert.equal(request.adapterId, undefined);
    assert.equal(request.scope, undefined); assert.equal(request.instanceId, undefined);
    assert.equal(JSON.stringify(request).includes("local-descriptor-scope"), false);
  }
  assert.equal(readSelectedPortAssembly(knowledge), metadata);
});
