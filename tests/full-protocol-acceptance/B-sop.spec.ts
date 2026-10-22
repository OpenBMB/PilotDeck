import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SopExecutionClient } from "../../src/sop/execution/SopExecutionClient.js";
import { SopExecutionHost } from "../../src/sop/execution/SopExecutionHost.js";
import { PortableSopRuntimeClient } from "../../src/sop/staffdeck/PortableSopRuntimeClient.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { assertCandidate, candidateRoot, eventually, deferred } from "./B-support.js";

assertCandidate();

import { readFile } from "node:fs/promises";
import { PortableSopHostClient } from "../../src/sop/staffdeck/PortableSopRuntimeClient.js";
import { SopStateStore } from "../../src/sop/staffdeck/SopStateStore.js";
import { SopAgentLoop } from "../../src/sop/staffdeck/SopAgentLoop.js";
import { createAgentSession } from "../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import type { CanonicalModelEvent } from "../../src/model/index.js";
import type { ModelInvokerPort, ToolPort } from "../../src/agent/modules/protocol.js";
import type { ProtocolSopRuntimeConfig, StaffDeckSopBundle } from "../../src/sop/staffdeck/types.js";

function registryFor(port: ToolPort): ToolRegistry {
  const registry = new ToolRegistry();
  for (const tool of port.list()) registry.register(tool);
  return registry;
}

// Preserve the original portable conformance body; only registry fixtures are completed.

const python = "/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python";
const token = "B-acceptance-local-only";
test("B13 original portable SOP composite conformance with actual ToolRegistry", {
  skip: !process.env.SOP_RUNTIME_PYTHON || !process.env.SOP_RUNTIME_SOURCE,
  timeout: 30000,
}, async () => {
  const root = await mkdtemp(join(tmpdir(), "portable-sop-"));
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  await new Promise<void>(resolve => server.close(() => resolve()));
  const child = spawn(process.env.SOP_RUNTIME_PYTHON!, ["-m", "uvicorn", "staffdeck_sop_runtime.api:app",
    "--host", "127.0.0.1", "--port", String(port)], {
    cwd: root, env: { ...process.env, PYTHONPATH: process.env.SOP_RUNTIME_SOURCE,
      SOP_RUNTIME_DB: join(root, "runtime.sqlite") }, stdio: "ignore",
  });
  const exit = new Promise<void>(resolve => child.once("exit", () => resolve()));
  try {
    const endpoint = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { ready = (await fetch(`${endpoint}/healthz`)).ok; } catch { /* Startup race. */ }
      if (ready) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(ready, "Runtime must start without StaffDeck backend on PYTHONPATH");
    const runtime = new PortableSopRuntimeClient(endpoint);
    const bundle: StaffDeckSopBundle = { sops: [{ id: "flow", version: "1", content: {
      start_node_id: "lookup", nodes: [{ node_id: "lookup", allowed_actions: ["call_tool:lookup"] }], terminal_node_ids: ["lookup"],
    } }] };
    await runtime.publishDefinition({ sop_id: "flow", version: "1", content: bundle.sops[0].content });
    const profile: ProtocolSopRuntimeConfig = { implementationId: "portable-sop", contract: "sop.lifecycle/v3",
      transport: "sop-http-v3", manifestPath: "/healthz", endpoint, definitionsPath: "unused", defaultSopId: "flow", stateRoot: root };
    let invocation = 0;
    const model: ModelInvokerPort = {
      async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
      async *stream(): AsyncIterable<CanonicalModelEvent> {
        if (invocation > 6) throw new Error("SOP submission did not converge");
        const toolCall = ++invocation === 1 ? { id: "lookup-call", name: "lookup", input: {} }
          : { id: "submit-call", name: "submit_step_result", input: { status: "completed", replyFragment: "Done" } };
        yield { type: "message_start", role: "assistant" };
        yield { type: "tool_call_start", id: toolCall.id, name: toolCall.name };
        yield { type: "tool_call_end", toolCall };
        yield { type: "message_end", finishReason: "tool_call" };
      },
    };
    const tools: ToolPort = { list: () => [{ name: "lookup", description: "Lookup", kind: "custom",
      inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
      execute: async () => ({ content: [{ type: "text", text: "found" }] }) }],
      async executeAll(calls) { return calls.map(call => ({ type: "success" as const, toolName: call.name,
        toolCallId: call.id, content: [{ type: "text" as const, text: "found" }],
        startedAt: new Date().toISOString(), completedAt: new Date().toISOString() })); } };
    const session = createAgentSession({ sessionId: "host-session", config: { provider: "test", model: "test",
      cwd: root, permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }), staffDeckSop: profile },
      dependencies: { router: {} as never, ports: { model, tools }, tools: {
        registry: registryFor(tools), scheduler: { executeAll: async () => [] } as never } },
      agentLoopFactory: input => new SopAgentLoop(input.config, input.sidecarModules!, input.seedState, { ...input, profile, bundle }),
    });
    const events = [];
    for await (const event of session.submit({ type: "text", text: "Start" }, { turnId: "turn" })) events.push(event);
    const remote = await runtime.session("host-session");
    assert.equal(remote.state.status, "completed", JSON.stringify(events.filter(event => event.type === "tool_result")));
    assert.equal(remote.state.revision, 1, "preparation and host receipts must not increment Runtime revision");
    assert.deepEqual(remote.state.metadata.consumed_receipt_ids, ["turn:lookup:lookup-call:lookup"]);
    await rm(join(root, "sessions"), { recursive: true, force: true });
    const recovered = await new SopStateStore(join(root, "sessions"), runtime).status("host-session");
    assert.equal(recovered?.state.status, "completed");
    assert.equal(recovered?.revision, 1);
    // Native catalog discovery and replaceable capabilities use logical IDs,
    // with no StaffDeck authority or local definition file.
    for (const scenario of ['success', 'missing', 'failed'] as const) {
      const id = `native-${scenario}`;
      const refs = { required_tool_ids: ['tool-resource'], required_general_skill_ids: ['skill-resource'], required_knowledge_base_ids: ['knowledge-resource'] };
      const content = { skill_id: id, version: '1', start_node_id: 'lookup', terminal_node_ids: ['lookup'], nodes: [{ node_id: 'lookup', capability_refs: refs }], edges: [] };
      const manage = async (operation: string, input: object) => {
        const response = await fetch(`${endpoint}/v1/management/call`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation, input }) });
        assert.ok(response.ok); return (await response.json()).result;
      };
      const draft = await manage('create', { content });
      await manage('publish', { sopId: id, draftId: draft.id, expectedRevision: 0 });
      const bindings = [{ kind: 'tool' as const, capabilityId: 'tool-resource', toolName: 'lookup' },
        { kind: 'skill' as const, capabilityId: 'skill-resource', toolName: 'lookup' },
        { kind: 'knowledge' as const, capabilityId: 'knowledge-resource', toolName: 'lookup' }];
      const nativeProfile = { ...profile, hostAdapter: 'pilotdeck' as const, defaultSopId: id,
        capabilityBindings: scenario === 'missing' ? bindings.slice(0, 2) : bindings };
      let count = 0;
      const nativeModel: ModelInvokerPort = { prepare: model.prepare,
        async *stream(): AsyncIterable<CanonicalModelEvent> {
          if (++count > 5) throw new Error('stop failed capability case');
          const toolCall = count === 1 ? { id: 'lookup', name: 'lookup', input: {} }
            : { id: `submit${count}`, name: 'submit_step_result', input: { status: 'completed', replyFragment: 'Done' } };
          yield { type: 'message_start', role: 'assistant' }; yield { type: 'tool_call_start', id: toolCall.id, name: toolCall.name };
          yield { type: 'tool_call_end', toolCall }; yield { type: 'message_end', finishReason: 'tool_call' };
        },
      };
      const nativeTools: ToolPort = scenario === 'failed' ? { list: tools.list, async executeAll(calls) { return calls.map(call => ({ type: 'error' as const, toolName: call.name, toolCallId: call.id,
        content: [{ type: 'text' as const, text: 'Knowledge double failure' }], error: { code: 'tool_execution_failed', message: 'Knowledge double failure' }, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() })); } } : tools;
      const nativeSession = createAgentSession({ sessionId: id, config: { provider: 'test', model: 'test', cwd: root,
        permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }), staffDeckSop: nativeProfile },
        dependencies: { router: {} as never, ports: { model: nativeModel, tools: nativeTools }, tools: {
          registry: registryFor(nativeTools), scheduler: { executeAll: async () => [] } as never } },
        agentLoopFactory: input => new SopAgentLoop(input.config, input.sidecarModules!, input.seedState, { ...input, profile: nativeProfile, bundle: { sops: [] } }),
      });
      try { for await (const _event of nativeSession.submit({ type: 'text', text: 'Start' }, { turnId: 'native-turn' })) { /* Consume the real loop. */ } }
      catch (error) { if (scenario === 'success') throw error; }
      const nativeState = await runtime.session(id);
      assert.equal(nativeState.state.status, scenario === 'success' ? 'completed' : 'active', scenario);
      if (scenario === 'success') assert.equal((nativeState.state.metadata.consumed_receipt_ids as string[]).length, 3);
    }
    const host = new PortableSopHostClient(runtime);
    // First prepare must use the Runtime node, including expanded child IDs,
    // rather than a stale host catalog cached before publication.
    {
      const managed = async (operation: string, input: object) => {
        const response = await fetch(`${endpoint}/v1/management/call`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation, input }) });
        assert.ok(response.ok); return (await response.json()).result;
      };
      const childDraft = await managed('create', { content: { skill_id: 'model-child', version: '1', start_node_id: 'child', nodes: [{ node_id: 'child', model: 'p/child-model', contextMode: 'inherit' }], terminal_node_ids: ['child'], edges: [] } });
      await managed('publish', { sopId: 'model-child', draftId: childDraft.id, expectedRevision: 0 });
      const parentDraft = await managed('create', { content: { skill_id: 'model-parent', version: '1',
        start_node_id: 'sub', nodes: [{ node_id: 'sub', type: 'subflow', sub_sop_id: 'model-child', sub_sop_version: '1' }], terminal_node_ids: ['sub'], edges: [] } });
      await managed('publish', { sopId: 'model-parent', draftId: parentDraft.id, expectedRevision: 0 });
      const observed: string[] = [];
      const port: ModelInvokerPort = { prepare: async ({ request }) => { observed.push(request.model); return { request, model: request.model, provider: request.provider }; },
        async *stream() {
          const toolCall = { id: 'finish', name: 'submit_step_result', input: { status: 'completed', replyFragment: 'Child finished' } };
          yield { type: 'message_start', role: 'assistant' }; yield { type: 'tool_call_start', id: toolCall.id, name: toolCall.name };
          yield { type: 'tool_call_end', toolCall }; yield { type: 'message_end', finishReason: 'tool_call' };
        } };
      const selected = { ...profile, hostAdapter: 'pilotdeck' as const, defaultSopId: 'model-parent' };
      const session = createAgentSession({ sessionId: 'pinned-child-model', config: { provider: 'test', model: 'wrong-caller', cwd: root,
        permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }), staffDeckSop: selected },
        dependencies: { router: {} as never, ports: { model: port, tools }, tools: { registry: registryFor(tools), scheduler: { executeAll: async () => [] } as never } },
        agentLoopFactory: input => new SopAgentLoop(input.config, input.sidecarModules!, input.seedState, { ...input, profile: selected,
          bundle: { sops: [{ id: 'model-parent', version: '1', content: { nodes: [{ node_id: 'sub', model: 'p/stale' }] } }] } }),
      });
      const events = [];
      for await (const event of session.submit({ type: 'text', text: 'Execute child' }, { turnId: 'child-turn' })) events.push(event);
      assert.equal(observed[0], 'child-model', JSON.stringify(events));
      assert.equal((await runtime.session('pinned-child-model')).state.status, 'completed');
    }
    const conformanceCases = JSON.parse(await readFile(join(process.cwd(),
      "tests/sop/fixtures/host_conformance.json"), "utf8")) as Array<{
      id: string; kind?: string; status: string; receipt?: boolean; required_field?: string;
      node_type?: string; next_node_id?: string; error?: string; expected_status?: string;
      expected_revision?: number; resume?: boolean;
    }>;
    for (const spec of conformanceCases) {
      const sessionId = `conformance-${spec.id}`;
      const content = { start_node_id: "work", terminal_node_ids: ["work"], nodes: [{
        node_id: "work", type: spec.node_type ?? "tool",
        ...(spec.required_field ? { expected_user_info: [spec.required_field] } : {}),
      }], ...(spec.kind ? { capability_requirements: [{ kind: spec.kind, capability_id: "double", node_id: "work", required: true }] } : {}) };
      await runtime.publishDefinition({ sop_id: sessionId, version: "1", content });
      const caseBundle: StaffDeckSopBundle = { sops: [{ id: sessionId, version: "1", content }] };
      const context = { runId: "run", sessionId, turnId: "turn", operationId: "prepare", requestId: "prepare" };
      const prepared = await host.prepare({ bundle: caseBundle, state: { selected_skill_id: sessionId }, context });
      const submission = { bundle: caseBundle, state: prepared.state, successfulToolNames: [],
        proposal: { status: spec.status, replyFragment: "Result", nextStepId: spec.next_node_id } as Parameters<typeof host.submit>[0]["proposal"],
        receipts: spec.receipt ? [{ capabilityId: "double", operationId: "call", nodeId: "work", sessionId, turnId: "turn", status: "succeeded" as const }] : [],
        context: { ...context, requestId: "submit", operationId: "submit", expectedRevision: 0 } };
      if (spec.error) await assert.rejects(host.submit(submission), { code: spec.error });
      else await host.submit(submission);
      const remote = await runtime.session(sessionId);
      assert.equal(remote.state.status, spec.expected_status ?? "active", spec.id);
      assert.equal(remote.state.revision, spec.expected_revision ?? 0, spec.id);
      if (spec.resume) {
        const input = { protocolVersion: "3.0" as const, sessionId, turnId: "resume", requestId: "resume", operationId: "resume",
          expectedRevision: 1, waitId: String(remote.state.pending_wait!.wait_id), slotUpdates: { name: "Ada" }, response: { source: "human" } };
        assert.deepEqual(await runtime.resume(input), await runtime.resume(input));
        await host.submit({ ...submission, proposal: { status: "completed", replyFragment: "Finished" },
          context: { ...context, turnId: "finish", requestId: "finish", operationId: "finish", expectedRevision: 2 } });
        assert.equal((await runtime.session(sessionId)).state.status, "completed", spec.id);
      }
    }
    const waits = { sop_id: "waits", version: "1", content: { start_node_id: "collect", nodes: [
      { node_id: "collect", expected_user_info: ["name"] }, { node_id: "done" }],
      edges: [{ source_node_id: "collect", next_node_id: "done" }], terminal_node_ids: ["done"] } };
    await runtime.publishDefinition(waits);
    const waitBundle: StaffDeckSopBundle = { sops: [{ id: "waits", version: "1", content: waits.content }] };
    const context = { runId: "run", sessionId: "wait-session", turnId: "wait-turn", operationId: "prepare", requestId: "prepare" };
    const prepared = await host.prepare({ bundle: waitBundle, state: { selected_skill_id: "waits" }, context });
    const waiting = await host.submit({ bundle: waitBundle, state: prepared.state, successfulToolNames: [],
      proposal: { status: "awaiting_user", replyFragment: "Name?" }, context: { ...context, operationId: "submit", requestId: "wait", expectedRevision: 0 } });
    assert.equal(waiting.state.status, "awaiting_user");
    const wait = waiting.state.awaiting_input_json as { wait_id: string };
    const resume = { protocolVersion: "3.0" as const, sessionId: "wait-session", turnId: "resume-turn",
      requestId: "resume", operationId: "resume", expectedRevision: 1, waitId: wait.wait_id, slotUpdates: { name: "Ada" } };
    assert.deepEqual(await runtime.resume(resume), await runtime.resume(resume));
    await host.submit({ bundle: waitBundle, state: waiting.state, successfulToolNames: [],
      proposal: { status: "completed", replyFragment: "Collected" }, context: { ...context, operationId: "advance", requestId: "advance", expectedRevision: 2 } });
    await host.submit({ bundle: waitBundle, state: waiting.state, successfulToolNames: [],
      proposal: { status: "completed", replyFragment: "Done" }, context: { ...context, operationId: "complete", requestId: "complete", expectedRevision: 3 } });
    assert.equal((await runtime.session("wait-session")).state.status, "completed");

    const scopedId = JSON.stringify(["staffdeck", "tenant", "agent", "local"]);
    await runtime.publishDefinition({ sop_id: scopedId, version: "1", content: waits.content });
    const scopedHost = new PortableSopHostClient(runtime, [], { tenantId: "tenant", agentId: "agent" });
    const scoped = await scopedHost.prepare({ bundle: { sops: [{ id: "local", version: "1", content: waits.content }] },
      state: { selected_skill_id: "local" }, context: { ...context, sessionId: "scoped-session", requestId: "scoped" } });
    assert.equal((await runtime.session("scoped-session")).state.sop_id, scopedId);
    assert.equal(scoped.state.active_skill_id, "local");
    assert.equal(scoped.step.skillId, "local");
    const scopedStore = new SopStateStore(join(root, "scoped-projection"), runtime);
    const restoredScoped = await scopedStore.loadOrCreate("scoped-session", { sops: [] }, "local");
    assert.equal(restoredScoped.bundle.sops[0].id, "local");
    const replayContext = { ...context, sessionId: "scoped-session", requestId: "scoped-replay", expectedRevision: 0 };
    const firstScopedPrepare = await scopedHost.prepare({ bundle: restoredScoped.bundle,
      state: restoredScoped.state, context: replayContext });
    const rereadScoped = await scopedStore.loadOrCreate("scoped-session", restoredScoped.bundle, "local");
    assert.deepEqual(await scopedHost.prepare({ bundle: rereadScoped.bundle,
      state: rereadScoped.state, context: replayContext }), firstScopedPrepare);

    for (const kind of ["tool", "skill", "knowledge"] as const) {
      const sopId = `capability-${kind}`;
      const definition = { sop_id: sopId, version: "1", content: { start_node_id: "invoke",
        nodes: [{ node_id: "invoke" }], terminal_node_ids: ["invoke"] },
        capability_requirements: [{ kind, capability_id: "host-double", node_id: "invoke", required: true }] };
      await runtime.publishDefinition(definition);
      await runtime.prepare({ protocolVersion: "3.0", sessionId: sopId, sopId,
        requestId: "prepare", operationId: "prepare", turnId: "turn" });
      const submission = { protocolVersion: "3.0" as const, sessionId: sopId, requestId: "submit",
        operationId: "submit", turnId: "turn", expectedRevision: 0,
        proposal: { status: "completed", reply: "Done" } };
      await assert.rejects(runtime.submit(submission), { code: "REQUIRED_CAPABILITY_NOT_INVOKED" });
      await assert.rejects(runtime.submit({ ...submission, receipts: [{ capabilityId: "host-double",
        operationId: "call", nodeId: "other", sessionId: sopId, turnId: "turn", status: "succeeded" }] }),
      { code: "RECEIPT_SCOPE_MISMATCH" });
      const completed = await runtime.submit({ ...submission, receipts: [{ capabilityId: "host-double",
        operationId: "call", nodeId: "invoke", sessionId: sopId, turnId: "turn", status: "succeeded" }] });
      assert.equal((completed.state as { status: string }).status, "completed");
      assert.deepEqual(await runtime.submit({ ...submission, receipts: [{ capabilityId: "host-double",
        operationId: "call", nodeId: "invoke", sessionId: sopId, turnId: "turn", status: "succeeded" }] }), completed);
      await assert.rejects(runtime.submit({ ...submission, requestId: "stale", operationId: "stale" }),
        { code: "SOP_REVISION_CONFLICT" });
    }

    for (const status of ["handoff", "waiting_external_task"] as const) {
      const sessionId = `host-${status}`;
      const definition = { sop_id: sessionId, version: "1", content: { start_node_id: "wait", nodes: [
        { node_id: "wait", type: status === "handoff" ? "handoff" : "tool_call", assignee_user_id: "reviewer" },
        { node_id: "done" }], edges: [{ source_node_id: "wait", next_node_id: "done" }], terminal_node_ids: ["done"] } };
      await runtime.publishDefinition(definition);
      await runtime.prepare({ protocolVersion: "3.0", sessionId, sopId: sessionId,
        requestId: "prepare", operationId: "prepare", turnId: "turn" });
      await runtime.submit({ protocolVersion: "3.0", sessionId, requestId: "wait", operationId: "wait",
        turnId: "turn", expectedRevision: 0, proposal: { status, reply: "Waiting" } });
      let store = new SopStateStore(join(root, "approval-tests"), runtime);
      const pending = await store.status(sessionId);
      assert.ok(pending?.wait);
      const input = { sessionId, requestId: "resume", waitId: pending.wait.id,
        expectedRevision: pending.revision, source: status === "handoff" ? "human" as const : "external_task" as const,
        message: "Approved", slotUpdates: { approved: true },
        ...(status === "handoff" ? { authority: { tenantId: "tenant", sessionId, subject: {
          tenantId: "tenant", userId: "reviewer", source: "web" as const, role: "member" as const, disabled: false } } } : {}) };
      if (status === "handoff") {
        await assert.rejects(store.resume({ ...input, authority: undefined }), { code: "SOP_APPROVAL_AUTH_REQUIRED" });
        const persistence = store as unknown as { write(value: { resumeIntent?: unknown; resumeRequests?: Record<string, unknown> }): Promise<void> };
        const originalWrite = persistence.write.bind(store);
        persistence.write = async value => {
          if (!value.resumeIntent && value.resumeRequests?.resume) throw new Error('crash after Runtime resume before local receipt');
          await originalWrite(value);
        };
        await assert.rejects(store.resume(input), /crash after Runtime/);
        assert.equal((await runtime.session(sessionId)).state.revision, 2);
        store = new SopStateStore(join(root, "approval-tests"), runtime);
        // A status refresh sees the new Runtime revision but must retain the
        // original durable resume command so its idempotent replay still works.
        assert.equal((await store.status(sessionId))!.revision, 2);
      }
      const resumed = await store.resume(input);
      assert.equal(resumed.revision, 2);
      assert.equal((await store.resume(input)).duplicate, true);
      assert.equal((await runtime.session(sessionId)).state.revision, 2);
      await runtime.submit({ protocolVersion: "3.0", sessionId, requestId: "advance", operationId: "advance",
        turnId: "after", expectedRevision: 2, proposal: { status: "completed", reply: "Approved" } });
      await runtime.submit({ protocolVersion: "3.0", sessionId, requestId: "done", operationId: "done",
        turnId: "after", expectedRevision: 3, proposal: { status: "completed", reply: "Done" } });
      assert.equal((await runtime.session(sessionId)).state.status, "completed");
    }
  } finally {
    child.kill();
    await exit;
    await rm(root, { recursive: true, force: true });
  }
});


async function service(root: string, version: 3 | 4) {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
  const port = (listener.address() as { port: number }).port;
  await new Promise<void>(resolve => listener.close(() => resolve()));
  const child = spawn(python, ["-m", "uvicorn", version === 4 ? "staffdeck_sop_runtime.execution_api_v4:app_factory" : "staffdeck_sop_runtime.api:app",
    ...(version === 4 ? ["--factory"] : []), "--host", "127.0.0.1", "--port", String(port)], {
    cwd: root, env: { ...process.env, PYTHONPATH: join(candidateRoot, "packages/sop-runtime/src"), SOP_V4_DB: join(root, "runtime.sqlite"),
      SOP_RUNTIME_DB: join(root, "runtime.sqlite"), SOP_V4_HOST_TOKEN: token }, stdio: ["ignore", "ignore", "pipe"],
  });
  let exited = false, errors = "";
  child.stderr!.on("data", chunk => { errors += String(chunk); });
  const exit = new Promise<{ code: number | null }>((resolve, reject) => {
    child.once("error", reject); child.once("close", code => { exited = true; resolve({ code }); });
  });
  const endpoint = `http://127.0.0.1:${port}`;
  let stopped: Promise<void> | undefined;
  const stop = () => stopped ??= (async () => {
    if (!exited) child.kill("SIGTERM");
    const timer = setTimeout(() => { if (!exited) child.kill("SIGKILL"); }, 3000);
    try { await exit; } finally { clearTimeout(timer); }
  })();
  try {
    await eventually(async () => {
      if (exited) throw new Error(`SOP service exited: ${errors}`);
      try { return (await fetch(`${endpoint}/healthz`, { signal: AbortSignal.timeout(300) })).ok; } catch { return false; }
    }, "current candidate SOP runtime starts");
    return { endpoint, stop };
  } catch (error) { await stop(); throw error; }
}

test("B14 TS control dispatchers use real Python HTTP events wait resume and successful retry", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-sop4-controls-"));
  let runtime: Awaited<ReturnType<typeof service>> | undefined;
  try {
    runtime = await service(root, 4);
    const client = new SopExecutionClient(runtime.endpoint, token);
    await client.request("/v4/definitions", undefined, { schema: "sop.definition/v4", skill_id: "approval", version: "1", start_node_id: "approve",
      terminal_node_ids: ["approve"], nodes: [{ node_id: "approve", type: "approval", assigneeUserId: "owner" }], edges: [] });
    const created = await client.call("run_sop", root, { requestId: "create", sopId: "approval", version: "1" });
    const runId = created.runId;
    const waiting = await client.call("sop_status", root, { runId });
    const call = (waiting.calls as Array<{ id: string; waitId: string }>)[0];
    const events = await client.call("sop_events", root, { runId, after: 0 });
    assert.ok((events.events as unknown[]).length > 0);
    assert.equal((await client.call("sop_wait", root, { runId, timeoutMs: 0 })).status, "running");
    const resume = { runId, requestId: "resume", callId: call.id, waitId: call.waitId, message: "approved", subjectUserId: "owner" };
    await assert.rejects(client.call("sop_resume_execution", root, { ...resume, subjectUserId: "other" }));
    const resumed = await client.call("sop_resume_execution", root, resume);
    assert.deepEqual(await client.call("sop_resume_execution", root, resume), resumed);
    const claim = async () => (await client.request<{ calls: Array<{ id: string; attempt: number; lease: { token: string } }> }>("/v4/worker/claim", undefined, { workerId: "B-controls", limit: 1 })).calls[0];
    const first = await claim();
    assert.equal(first.id, call.id);
    await client.request(`/v4/calls/${first.id}/submit`, undefined, { requestId: "failed", leaseToken: first.lease.token, status: "failed", error: { code: "FIXTURE" } });
    assert.equal((await client.call("sop_wait", root, { runId, timeoutMs: 0 })).status, "failed");
    const retry = { runId, requestId: "retry", callIds: [call.id] };
    const retried = await client.call("sop_retry", root, retry);
    assert.deepEqual(await client.call("sop_retry", root, retry), retried);
    const second = await claim();
    assert.equal(second.attempt, 2);
    await client.request(`/v4/calls/${second.id}/submit`, undefined, { requestId: "complete", leaseToken: second.lease.token, status: "completed", output: { approved: true } });
    assert.equal((await client.call("sop_wait", root, { runId, timeoutMs: 1000 })).status, "completed");
    const later = await client.call("sop_events", root, { runId, after: events.nextSequence });
    assert.ok((later.events as unknown[]).length > 0);
    assert.ok((later.events as Array<{ sequence: number }>).every(value => value.sequence > Number(events.nextSequence)));
    assert.deepEqual(((await client.call("sop_result", root, { runId })).items as Array<{ output: unknown }>).map(value => value.output), [{ approved: true }]);
    assert.equal((await client.request<{ calls: unknown[] }>("/v4/worker/claim", undefined, { workerId: "B-controls", limit: 1 })).calls.length, 0);
  } finally { await runtime?.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B14 failed Host preflight admits no claim and repeated dispose releases no leaf", async () => {
  const client = new SopExecutionClient("http://unused", token);
  const failure = new Error("preflight rejected");
  let requests = 0, effects = 0;
  client.preflight = async () => { throw failure; };
  client.request = async <T>(): Promise<T> => { requests++; throw new Error("unexpected request"); };
  const host = new SopExecutionHost(client, async () => { effects++; return { status: "completed" }; });
  await assert.rejects(host.start(), error => error === failure);
  const disposing = host.dispose();
  assert.equal(host.dispose(), disposing);
  await disposing;
  assert.equal(requests, 0); assert.equal(effects, 0);
});

test("B14 repeated Host starts share activation and drain the original pending claim", async () => {
  const client = new SopExecutionClient("http://unused", token);
  const first = deferred(), second = deferred();
  let claims = 0, effects = 0;
  client.preflight = async () => {};
  client.request = async <T>(path: string): Promise<T> => {
    if (path === "/healthz") return { maxConcurrency: 1 } as T;
    assert.equal(path, "/v4/worker/claim");
    claims++;
    await (claims === 1 ? first.promise : second.promise);
    return { calls: [] } as T;
  };
  const host = new SopExecutionHost(client, async () => { effects++; return { status: "completed" }; });
  try {
    const starting = host.start();
    assert.equal(host.start(), starting);
    await starting;
    assert.equal(claims, 1);
    let done = false;
    const draining = host.dispose().then(() => { done = true; });
    second.resolve(); await new Promise(resolve => setImmediate(resolve));
    assert.equal(done, false, "the first accepted claim still belongs to the original Host");
    first.resolve(); await draining;
    assert.equal(claims, 1); assert.equal(effects, 0);
    await assert.rejects(host.start(), /stopped/);
  } finally { first.resolve(); second.resolve(); await host.dispose(); }
});

test("B14 dispose during original Host preflight waits and suppresses late activation", async () => {
  const client = new SopExecutionClient("http://unused", token);
  const entered = deferred(), release = deferred();
  let requests = 0, effects = 0;
  client.preflight = async () => { entered.resolve(); await release.promise; };
  client.request = async <T>(): Promise<T> => { requests++; throw new Error("no late request"); };
  const host = new SopExecutionHost(client, async () => { effects++; return { status: "completed" }; });
  const starting = host.start();
  await entered.promise;
  let done = false;
  const draining = host.dispose().then(() => { done = true; });
  try {
    await new Promise(resolve => setImmediate(resolve)); assert.equal(done, false);
    release.resolve(); await starting; await draining;
    assert.equal(requests, 0); assert.equal(effects, 0);
  } finally { release.resolve(); await host.dispose(); }
});

test("B14 real v4 HTTP Host submitted fact survives SQLite process restart; duplicate request never reruns leaf", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-sop4-restart-"));
  let runtime: Awaited<ReturnType<typeof service>> | undefined, host: SopExecutionHost | undefined;
  const scope = { projectId: root, sessionId: "sop-parent", actorId: "host" };
  const entities = new RuntimeEntityStore(), observation = new RuntimeObservation({ ...scope, operationId: "parent-operation" }, entities);
  const query = createEntityQuery({ async authorize(input) {
    if (input.projectId !== root || input.sessionId !== scope.sessionId) throw new Error("forbidden"); return scope;
  }, async resolve(selected) { return [entities.source(selected)]; } });
  let effects = 0;
  try {
    runtime = await service(root, 4);
    let client = new SopExecutionClient(runtime.endpoint, token);
    await client.preflight();
    await client.request("/v4/definitions", undefined, { schema: "sop.definition/v4", skill_id: "leaf", version: "1", start_node_id: "work", terminal_node_ids: ["work"], nodes: [{ node_id: "work" }], edges: [] });
    const command = { requestId: "original-run", sopId: "leaf", version: "1" };
    const created = await client.call("run_sop", root, command);
    host = new SopExecutionHost(client, async () => { effects++; return { status: "completed", output: { effects: 1 } }; }, error => { throw error; }, 1, 100, () => observation);
    await host.start();
    await eventually(async () => (await client.call("sop_status", root, { runId: created.runId })).status === "completed", "original leaf commits");
    await host.dispose(); host = undefined;
    const page = await query({ ...scope, entityType: "sop.call" });
    assert.equal(page.records.length, 2); assert.equal((page.records[1].data.entityChange as { action: string }).action, "submitted");
    await assert.rejects(query({ projectId: root, sessionId: "other" }), /forbidden/);
    await runtime.stop(); runtime = await service(root, 4);
    client = new SopExecutionClient(runtime.endpoint, token);
    const repeated = await client.call("run_sop", root, command);
    assert.equal(repeated.runId, created.runId);
    assert.equal((await client.call("sop_status", root, { runId: created.runId })).status, "completed");
    const result = await client.call("sop_result", root, { runId: created.runId });
    assert.deepEqual((result.items as Array<{ output: unknown }>)[0].output, { effects: 1 });
    const claim = await client.request<{ calls: unknown[] }>("/v4/worker/claim", undefined, { workerId: "after-restart", limit: 1 });
    assert.equal(claim.calls.length, 0); assert.equal(effects, 1);
    await assert.rejects(client.call("sop_status", `${root}/foreign`, { runId: created.runId }));
  } finally { await host?.dispose(); await runtime?.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B13 real v3 HTTP operation replay after SQLite restart preserves state revision and current response identity", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-sop3-restart-"));
  let runtime: Awaited<ReturnType<typeof service>> | undefined;
  try {
    runtime = await service(root, 3);
    let client = new PortableSopRuntimeClient(runtime.endpoint);
    await client.publishDefinition({ sop_id: "leaf", version: "1", content: { start_node_id: "work", terminal_node_ids: ["work"], nodes: [{ node_id: "work" }], edges: [] } });
    const command = { protocolVersion: "3.0" as const, sessionId: "session", sopId: "leaf", version: "1", requestId: "transport-1", operationId: "prepare", turnId: "turn", idempotencyKey: "logical-prepare" };
    const first = await client.prepare(command);
    await runtime.stop(); runtime = await service(root, 3); client = new PortableSopRuntimeClient(runtime.endpoint);
    assert.deepEqual(await client.prepare({ ...command, requestId: "transport-2" }), first);
    assert.equal((await client.session("session")).state.revision, 0);
    assert.deepEqual(await client.prepare(command), first);
  } finally { await runtime?.stop(); await rm(root, { recursive: true, force: true }); }
});

for (const mode of ["submit-ack-loss", "cancel-drain"] as const) test(`B14 real Python Host ${mode} preserves one leaf and original result identity`, async () => {
  const root = await mkdtemp(join(tmpdir(), "B-sop4-host-failure-"));
  let runtime: Awaited<ReturnType<typeof service>> | undefined, host: SopExecutionHost | undefined;
  const entered = deferred(), cancelled = deferred(), release = deferred();
  const bodies: unknown[] = []; let effects = 0, finished = false;
  try {
    runtime = await service(root, 4);
    const client = new SopExecutionClient(runtime.endpoint, token);
    await client.request("/v4/definitions", undefined, { schema: "sop.definition/v4", skill_id: "failure", version: "1", start_node_id: "work", terminal_node_ids: ["work"], nodes: [{ node_id: "work" }], edges: [] });
    const command = { requestId: "original-run", sopId: "failure", version: "1" };
    const created = await client.call("run_sop", root, command);
    const request = client.request.bind(client);
    client.request = async <T>(path: string, scope?: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
      const response = await request<T>(path, scope, body, signal);
      if (path.endsWith("/submit")) {
        bodies.push(structuredClone(body));
        if (mode === "submit-ack-loss" && bodies.length === 1) throw new Error("response lost after actual Runtime commit");
      }
      return response;
    };
    host = new SopExecutionHost(client, async (_call, signal) => {
      effects++; entered.resolve();
      if (mode === "cancel-drain") {
        if (signal.aborted) cancelled.resolve(); else signal.addEventListener("abort", () => cancelled.resolve(), { once: true });
        await release.promise; signal.throwIfAborted();
      }
      return { status: "completed", output: { original: true } };
    }, () => {}, 1, 100);
    await host.start(); await entered.promise;
    if (mode === "cancel-drain") {
      const draining = host.dispose().then(() => { finished = true; });
      await cancelled.promise; await new Promise(resolve => setImmediate(resolve));
      assert.equal(finished, false, "Host disposal waits for the original admitted executor");
      release.resolve(); await draining;
    } else {
      await eventually(() => bodies.length === 2, "same result submit confirmed after ack loss");
      await host.dispose();
    }
    assert.equal(effects, 1);
    assert.equal(bodies.length, mode === "submit-ack-loss" ? 2 : 1);
    if (mode === "submit-ack-loss") assert.deepEqual(bodies[0], bodies[1]);
    const result = await client.call("sop_result", root, { runId: created.runId });
    const item = (result.items as Array<{ status: string; output?: unknown }>)[0];
    assert.equal(item.status, mode === "submit-ack-loss" ? "completed" : "result_unknown");
    assert.equal((await client.call("run_sop", root, command)).runId, created.runId);
    assert.equal((await client.request<{ calls: unknown[] }>("/v4/worker/claim", undefined, { workerId: "after-drain", limit: 1 })).calls.length, 0);
    const firstDispose = host.dispose(); assert.equal(host.dispose(), firstDispose); await firstDispose;
    host = undefined;
  } finally { release.resolve(); await host?.dispose(); await runtime?.stop(); await rm(root, { recursive: true, force: true }); }
});
