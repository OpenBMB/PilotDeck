import assert from "node:assert/strict";
import { createAgentSessionWithStorageAsync } from "../../../../src/agent/session/createAgentSession.js";
import { createAgentProjectSessionStorage, createSubagentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.js";
import { SubagentSessionHost } from "../../../../src/agent/sub/SubagentSessionHost.js";
import { SubagentContinuationManager } from "../../../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentProviderRegistry } from "../../../../src/agent/sub/SubagentProviderRegistry.js";
import { createSidecarSubagentProvider } from "../../../../src/agent/sub/SubagentProvider.js";
import { SUBAGENT_DEFINITIONS } from "../../../../src/agent/sub/builtinSubagentTypes.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { NullContextRuntime } from "../../../../src/context/NullContextRuntime.js";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.js";
import { createDefaultPermissionContext } from "../../../../src/permission/index.js";
import type { AgentRuntimeDependencies } from "../../../../src/agent/runtime/AgentRuntimeDependencies.js";

const root = process.argv[2];
let modelCalls = 0;
const config = { provider: "fixture", model: "local", cwd: root, isSubagent: true,
  permissionMode: "bypassPermissions" as const, permissionContext: createDefaultPermissionContext({ cwd: root,
    mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }) };
const dependencies: AgentRuntimeDependencies = {
  router: {
    async *stream() { assert.fail("execute only"); },
    async decide({ request }) { return { provider: request.provider, model: request.model, scenarioType: "default",
      isSubagent: true, orchestrating: false, resolvedFrom: "fallback", mutations: {} }; },
    async *execute() { modelCalls++; yield { type: "text_delta", text: "child done" }; yield { type: "message_end", finishReason: "stop" }; },
  }, context: new NullContextRuntime(), subagentComposition: { createContext: () => new NullContextRuntime() },
  tools: { registry: new ToolRegistry(), scheduler: { async executeAll() { assert.fail("no tools"); } } },
};
const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "parent" });
const { handle: parent } = await createAgentSessionWithStorageAsync({ sessionId: "parent", config, dependencies,
  storage, transcript: storage.transcript, __agentLoopFactory: () => ({ snapshotFileState: () => ({}),
    async *run() { assert.fail("parent must not start before process exit"); } }) });
// Stop only this test process before the original queue claim; enqueue remains real.
parent.session.submitQueuedTurn = async function* () { await new Promise(() => {}); };
let resolveNotice!: () => void;
const notice = new Promise<void>(resolve => { resolveNotice = resolve; });
const followup = parent.followup.bind(parent);
parent.followup = async (input, options) => {
  const accepted = await followup(input, options);
  if (options?.metadata?.subagentResultReference) resolveNotice();
  return accepted;
};
const host = new SubagentSessionHost();
host.bindParent({ parent, config, dependencies, projectStorage: { projectRoot: root, pilotHome: root },
  agentLoopFactory: createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: {} })) });
const providers = new SubagentProviderRegistry();
providers.register("local", createSidecarSubagentProvider());
const manager = new SubagentContinuationManager({ providers, host,
  agents: { get: id => id === "parent" ? parent : undefined } });
const admission = await manager.start({ provider: "local", label: "cold parent notice", parent, definition: SUBAGENT_DEFINITIONS.explore,
  parentConfig: config, parentDependencies: dependencies, input: { type: "text", text: "finish once" } });
await notice;
await manager.dispose();
const entries = (await storage.events.read()).entries;
assert.equal(entries.filter(entry => entry.type === "agent_turn_enqueued").length, 1);
assert.equal(entries.filter(entry => entry.type === "turn_started").length, 0);
const child = createSubagentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: admission.childSessionId,
  parentSessionId: "parent", sidechainId: admission.childSessionId });
const childPath = child.transcriptPath;
await child.dispose();
await storage.dispose();
await providers.dispose();
dependencies.tools.registry.dispose();
process.stdout.write(`${JSON.stringify({ modelCalls, childPath, childSessionId: admission.childSessionId })}\n`, () => process.exit(0));
