import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionAgentConfigBundle } from "../../src/cli/SessionAgentConfigBundle.js";
import type { PilotConfigSnapshot } from "../../src/pilot/config/types.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import { createAgentSessionWithStorageAsync } from "../../src/agent/session/createAgentSession.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createSubagentRuntimeComposition } from "../../src/agent/sub/SubagentRuntimeComposition.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";
import { NullContextRuntime } from "../../src/context/NullContextRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import type { AgentRuntimeDependencies } from "../../src/agent/runtime/AgentRuntimeDependencies.js";

function compose(input: { env?: string; sdk?: number; agent?: number; org?: number; capacity?: number; root?: string } = {}) {
  const root = input.root ?? "/project";
  const snapshot = { config: { agent: { model: { provider: "fixture", model: "main" },
    ...(input.agent === undefined ? {} : { maxOutputTokens: input.agent }),
    subagents: { default: { provider: "fixture", model: "child" } } },
    extension: { builtinPluginsEnabled: {} } } } as PilotConfigSnapshot;
  const model: ModelRuntime = { async *stream() {},
    async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, maxOutputTokens: input.capacity ?? 4096 }; },
    getMultimodal() { return { input: ["text"] }; }, getProviderProtocol() { return "openai"; },
    getProviderBaseUrl() { return undefined; } };
  return new SessionAgentConfigBundle({ runtime: { projectRoot: root, snapshot,
    profile: { runtimeContextSurface: "system_prompt" }, model },
    permissionRules: { allow: [], deny: [], ask: [] }, permissionMode: "bypassPermissions",
    interaction: { canPrompt: false }, env: input.env === undefined ? {} : { PILOTDECK_MAX_OUTPUT_TOKENS: input.env },
    ...(input.sdk === undefined ? {} : { sdkSessionConfig: { settings: { agent: { maxOutputTokens: input.sdk } } } }),
    ...(input.org === undefined ? {} : { organizationPolicy: { settings: { maxOutputTokens: input.org } } }),
  }).compose();
}

test("CLI separates explicit request output policy from model capacity with existing source precedence", () => {
  for (const [input, expected] of [
    [{}, undefined], [{ capacity: 8192 }, undefined], [{ agent: 700 }, 700],
    [{ sdk: 600, agent: 700 }, 600], [{ env: "500", sdk: 600, agent: 700 }, 500],
    [{ env: "500", sdk: 600, org: 300 }, 300], [{ org: 250 }, 250],
    [{ agent: 200, org: 300 }, 200], [{ env: "invalid", sdk: 600 }, 600],
    [{ env: "-1", agent: 700 }, 700], [{ env: "512suffix" }, 512],
  ] as const) {
    const config = compose(input);
    assert.equal(config.requestMaxOutputTokens, expected, JSON.stringify(input));
    assert.equal(Object.hasOwn(config, "requestMaxOutputTokens"), expected !== undefined);
  }
  assert.equal(compose().maxOutputTokens, 4096);
  for (const input of [{ agent: 0 }, { sdk: 1.5 }, { org: Number.MAX_SAFE_INTEGER + 1 },
    { env: String(Number.MAX_SAFE_INTEGER + 1) }, { sdk: Number.MAX_SAFE_INTEGER + 1, org: 100 },
    { agent: 100, org: 1.5 }]) {
    assert.throws(() => compose(input), /positive safe integer/);
  }
});

test("CLI explicit output cap survives child composition and official default stdio to actual model send", { timeout: 45_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "E-request-cap-stdio-"));
  const registry = new ToolRegistry();
  const sent: number[] = [];
  const dependencies: AgentRuntimeDependencies = { context: new NullContextRuntime(),
    subagentComposition: { createContext: () => new NullContextRuntime() },
    tools: { registry, scheduler: { async executeAll() { assert.fail("no tools"); } } },
    router: { async *stream() { assert.fail("must execute prepared request"); },
      async decide({ request }) { return { provider: request.provider, model: request.model,
        scenarioType: "default", isSubagent: true, orchestrating: false, resolvedFrom: "fallback", mutations: {} }; },
      async *execute(_decision, request) {
        sent.push(request.maxOutputTokens!);
        yield { type: "text_delta", text: "bounded child" };
        yield { type: "message_end", finishReason: "stop" };
      } } };
  const child = createSubagentRuntimeComposition({ definition: SUBAGENT_DEFINITIONS.explore,
    subagentId: "child", parentSessionId: "parent", parentConfig: compose({ sdk: 73, root }),
    parentDependencies: dependencies });
  assert.equal(child.config.requestMaxOutputTokens, 73);
  const profile = resolveAgentLoopDeploymentProfile({ env: {} });
  assert.equal(profile.transport, "stdio");
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "child" });
  const { handle } = await createAgentSessionWithStorageAsync({ sessionId: "child", config: child.config,
    dependencies: child.dependencies, storage, transcript: storage.transcript,
    agentLoopFactory: createAgentLoopDeploymentFactory(profile) });
  t.after(async () => { await handle.dispose(); await child.dispose(); registry.dispose(); await rm(root, { recursive: true, force: true }); });
  for await (const event of handle.submit({ type: "text", text: "Bound output" }, { turnId: "child-turn" })) {
    assert.notEqual(event.type, "error", JSON.stringify(event));
  }
  assert.deepEqual(sent, [73]);
});
