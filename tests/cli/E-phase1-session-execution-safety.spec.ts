import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { sessionExecutionAssemblyRecords } from "../../src/cli/ProjectRuntimeResourcesBundle.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { SessionExecutionProviderError, type SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";

async function fixture(t: test.TestContext, capabilities?: Record<string, boolean>, requirements?: string[], selected = true) {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-execution-safety-"));
  await writeFile(join(root, "pilotdeck.yaml"), `
schemaVersion: 1
agent:
  model: test/test
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
`);
  let local: ReturnType<typeof createLocalGateway> | undefined;
  t.after(async () => { await local?.dispose(); await rm(root, { recursive: true, force: true }); });
  const calls = { probe: 0, create: 0, run: 0, disposeHandle: 0, nativeWorld: 0 };
  const provider: SessionExecutionProvider = {
    id: "arbitrary-host-provider", contractVersion: 1,
    async probe() { calls.probe++; return { ready: true, providerId: this.id, capabilities }; },
    async createSession(binding) {
      calls.create++;
      const world = createNodeExecutionWorldBundle({ projectRoot: root });
      return {
        sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: root, world, async stop() {},
        async dispose() { calls.disposeHandle++; await world.dispose(); },
      };
    },
    async dispose() {},
  };
  const options = {
    projectRoot: root, pilotHome: root, requiredSessionExecutionCapabilities: requirements,
    executionWorldBundleFactory: () => { calls.nativeWorld++; return createNodeExecutionWorldBundle({ projectRoot: root }); },
    ...(selected ? { sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, "execution") } : {}),
    sessionTitleProviderFactory: () => ({ providerId: "fixture", async generate() { return null; } }),
  };
  const create = () => local = createLocalGateway({
    ...options,
    __testAgentLoopFactory: () => ({
      snapshotFileState: () => ({}),
      async *run(input) {
        calls.run++;
        const result = {
          type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          finalMessage: { role: "assistant" as const, content: [{ type: "text" as const, text: "ok" }] },
          stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date(0).toISOString(), completedAt: new Date(1).toISOString(),
        };
        yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
        return { result, messages: input.turn.messages };
      },
    }),
  });
  const submit = async (local: ReturnType<typeof create>) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "session", runId: "run", channelKey: "test", message: "hello" })) events.push(event);
    return events;
  };
  return { root, calls, provider, create, submit };
}

test("dirty CLI recreation drains the old execution owner before preparing the next same-key generation", { timeout: 10_000 }, async t => {
  const { root, calls, provider, create } = await fixture(t);
  const order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const draining = new Promise<void>(resolve => { started = resolve; });
  const createExecution = provider.createSession.bind(provider);
  provider.createSession = async binding => {
    order.push(`prepare:${binding.generation}`);
    const execution = await createExecution(binding);
    const dispose = execution.dispose.bind(execution);
    execution.dispose = async () => {
      if (binding.generation === 1) { order.push("drain:1"); started(); await gate; }
      await dispose();
      order.push(`released:${binding.generation}`);
    };
    return execution;
  };
  t.after(() => { release(); });
  const local = create();
  const submit = async (runId: string) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "session", projectKey: root,
      runId, channelKey: "test", message: "hello" })) events.push(event);
    return events;
  };
  assert.equal((await submit("before-reload")).filter(event => event.type === "turn_completed").length, 1);
  await local.gateway.reloadExtensions!({ projectKey: root, changedPaths: [] });
  const second = submit("after-reload");
  await draining;
  assert.deepEqual(order, ["prepare:1", "drain:1"]);
  assert.equal(calls.create, 1);
  assert.equal(calls.run, 1);
  release();
  const events = await second;
  assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
  assert.deepEqual(order, ["prepare:1", "drain:1", "released:1", "prepare:2"]);
  assert.equal(calls.create, 2);
  assert.equal(calls.run, 2);
});

for (const capabilities of [{ filesystemIsolation: false }, {}, undefined] as (Record<string, boolean> | undefined)[]) {
  test(`required capability ${capabilities === undefined ? "unreported" : capabilities.filesystemIsolation === false ? "false" : "missing"} rejects before session creation and native execution`, async t => {
    const { root, calls, create, submit } = await fixture(t, capabilities, ["filesystemIsolation"]);
    const local = create();
    const runtime = local.registry.resolve(root);
    await assert.rejects(runtime.createSessionExecution!({ sessionKey: "direct", generation: 1 }),
      error => error instanceof SessionExecutionProviderError && error.code === "provider_unavailable");
    const events = await submit(local);
    assert.ok(events.some(event => event.type === "error"), JSON.stringify(events));
    assert.equal(events.some(event => event.type === "turn_completed" || event.type === "input_accepted"), false);
    assert.equal(calls.probe, 2);
    assert.equal(calls.create, 0);
    assert.equal(calls.run, 0);
    assert.equal(existsSync(join(root, "execution")), false, "failed gate must precede generation/lease side effects");
  });
}

test("requirements without a selected provider reject before native runtime factories", async t => {
  const { calls, create } = await fixture(t, undefined, ["filesystemIsolation"], false);
  assert.throws(create, error => error instanceof SessionExecutionProviderError && error.code === "provider_unavailable");
  assert.deepEqual(calls, { probe: 0, create: 0, run: 0, disposeHandle: 0, nativeWorld: 0 });
});

test("all explicit requirements must be true and host mutation cannot remove or add accepted requirements", async t => {
  const requirements = ["filesystemIsolation", "processIsolation"];
  const capabilities = { filesystemIsolation: true, processIsolation: false };
  const { root, calls, create, submit, provider } = await fixture(t, capabilities, requirements);
  const local = create();
  requirements.splice(0, requirements.length, "not-an-accepted-requirement");
  await assert.rejects(local.registry.resolve(root).createSessionExecution!({ sessionKey: "blocked", generation: 1 }),
    error => error instanceof SessionExecutionProviderError && error.code === "provider_unavailable");
  assert.equal(calls.create, 0, "mutating the original array cannot remove processIsolation");
  capabilities.processIsolation = true;
  const events = await submit(local);
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
  assert.equal(calls.create, 1);
  assert.equal(calls.run, 1);
  await local.gateway.closeSession({ sessionKey: "session", reason: "test" });
  assert.equal(calls.disposeHandle, 1);
  const records = sessionExecutionAssemblyRecords(provider, "session", 1, capabilities, ["filesystemIsolation", "processIsolation"]);
  assert.deepEqual(records[1]!.safetyCapabilities.map(value => value.capability), ["filesystemIsolation", "processIsolation"]);
  assert.equal(Object.isFrozen(records[1]!.safetyCapabilities), true);
  capabilities.processIsolation = false;
  await assert.rejects(local.registry.resolve(root).createSessionExecution!({ sessionKey: "later", generation: 1 }),
    error => error instanceof SessionExecutionProviderError && error.code === "provider_unavailable");
  assert.equal(calls.create, 1, "each new admission rechecks the actual probe");
});

for (const requirements of [undefined, []]) {
  test(`${requirements ? "empty" : "omitted"} requirements retain legacy admission without reporting safety certification`, async t => {
    const { calls, provider, create, submit } = await fixture(t, undefined, requirements);
    const local = create();
    const events = await submit(local);
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
    assert.equal(calls.create, 1);
    assert.equal(calls.run, 1);
    const records = sessionExecutionAssemblyRecords(provider, "session", 1);
    assert.deepEqual(records[0]!.provides[0]!.capabilities, []);
    assert.deepEqual(records[1]!.safetyCapabilities, []);
  });
}

test("empty requirements allow the original no-provider native path", async t => {
  const { calls, create, submit } = await fixture(t, undefined, [], false);
  const local = create();
  const events = await submit(local);
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
  assert.equal(calls.probe, 0);
  assert.equal(calls.create, 0);
  assert.equal(calls.run, 1);
});
