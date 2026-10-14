import type { AgentLoopModelSessionState } from "../../src/agent/loop/model/AgentLoopModelState.js";
import { AgentLoop, type AgentLoopRunResult } from "../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput } from "../../src/agent/loop/AgentLoopInput.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { createRouterModelInvokerPort, createToolSchedulerPort } from "../../src/agent/modules/adapters.js";
import { createHostModelServices } from "../../src/agent/modules/llm/hostModelServices.js";
import { HostToolCheckpoint } from "../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import type { AgentLoopSeedState } from "../../src/agent/modules/checkpoint/ToolCheckpointState.js";
import { isAgentTurnCapabilities, type AgentTurnCapabilities, type ToolResultObserver } from "../../src/agent/loop/AgentTurnCapabilities.js";
import { createSidecarAgentTurnCapabilities, createAgentTurnContextPort, createLifecycleDispatchPort } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";

type TestDependencies = Omit<Partial<AgentRuntimeDependencies>, "tools"> & {
  tools?: Partial<AgentRuntimeDependencies["tools"]>;
  toolResultObserver?: ToolResultObserver;
};

/** Explicit ports for isolated kernel tests; production sessions always use sidecar. */
export function createKernelTestCapabilities(config: AgentRuntimeConfig, dependencies: TestDependencies): AgentTurnCapabilities {
  const model = dependencies.ports?.model ?? (dependencies.router
    ? createRouterModelInvokerPort(dependencies.router, { isMainAgent: !config.isSubagent, projectPath: config.cwd }) : undefined);
  const tools = dependencies.ports?.tools ?? (dependencies.tools?.registry && dependencies.tools.scheduler
    ? createToolSchedulerPort(dependencies.tools.registry, dependencies.tools.scheduler) : undefined);
  if (!model || !tools) throw new Error("Kernel test requires model and tool ports.");
  const services = createHostModelServices(dependencies as AgentRuntimeDependencies, config.cwd);
  return createSidecarAgentTurnCapabilities(config, {
    ports: { model, toolExecution: tools, metadata: services.metadata, budget: services.budget, auxiliary: services.auxiliary, materializePreparedRequest: services.routing?.materializeRequest, toolAuthorization: dependencies.ports?.authorization },
    ...(dependencies.context ? { context: createAgentTurnContextPort(dependencies.context) } : {}),
    ...(dependencies.lifecycle ? { lifecycle: createLifecycleDispatchPort(dependencies.lifecycle) } : {}),
    permission: dependencies.permission,
    eventEmitter: dependencies.eventEmitter, drainEvents: dependencies.drainEvents,
    now: dependencies.now, uuid: dependencies.uuid,
    auditRecorder: dependencies.auditRecorder, elicitation: dependencies.elicitation,
    userDialog: dependencies.userDialog, fileHistory: dependencies.fileHistory,
    fileUpdateNotifier: dependencies.fileUpdateNotifier, planFileManager: dependencies.planFileManager,
    planTodoManager: dependencies.planTodoManager, goalManager: dependencies.goalManager,
    oneShotSubagentPort: dependencies.oneShotSubagentPort, toolResultObserver: dependencies.toolResultObserver,
  });
}

/** A test-owned checkpoint supplies real tool state without putting state back in the kernel. */
export class KernelTestLoop extends AgentLoop {
  private readonly checkpoint: HostToolCheckpoint;
  private readonly runtimeConfig: AgentRuntimeConfig;

  constructor(config: AgentRuntimeConfig, input: AgentTurnCapabilities | TestDependencies,
    seed?: AgentLoopSeedState, modelState?: AgentLoopModelSessionState) {
    config = { ...config, agentLoop: config.agentLoop ?? { preset: "legacy" } };
    const capabilities = isAgentTurnCapabilities(input) ? input : createKernelTestCapabilities(config, input);
    const checkpoint = new HostToolCheckpoint(seed);
    const toolExecution = capabilities.toolExecution;
    super(config, { ...capabilities, toolExecution: {
      ...toolExecution,
      executeAll: (calls, context, execution) => toolExecution.executeAll(calls,
        { ...context, ...checkpoint.toolContextState() }, execution),
    } }, [], modelState ? { "pilotdeck.model-state": { version: 1, value: JSON.parse(JSON.stringify(modelState)) } } : {});
    this.checkpoint = checkpoint;
    this.runtimeConfig = config;
  }

  snapshotFileState(): AgentLoopSeedState { return this.checkpoint.snapshot(); }
  seedReadState(filePath: string, mtimeMs: number): Promise<{ applied: boolean }> {
    return this.checkpoint.seedReadState(this.runtimeConfig, filePath, mtimeMs);
  }

  async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
    this.checkpoint.allowReadFiles(input.policy?.allowedReadFiles);
    const steer = input.host?.steer;
    const pending = new Map<string, string[] | undefined>();
    const track = (messages: import("../../src/agent/protocol/steer.js").AgentSteerMessage[]) => {
      for (const message of messages) pending.set(message.itemId, message.allowedReadFiles);
      return messages;
    };
    return yield* super.run({ ...input, host: { ...input.host, steer: steer ? {
      ...steer,
      ...(steer.drainSteerMessages ? { drainSteerMessages: async () => track(await steer.drainSteerMessages!()) } : {}),
      ...(steer.drainOrCloseSteerMailbox ? { drainOrCloseSteerMailbox: async () => {
        const result = await steer.drainOrCloseSteerMailbox!();
        if (result) track(result.messages);
        return result;
      } } : {}),
      onSteerApplied: (itemId, message) => {
        this.checkpoint.allowReadFiles(pending.get(itemId));
        pending.delete(itemId);
        steer.onSteerApplied?.(itemId, message);
      },
    } : undefined } });
  }
}

export function createTestAgentLoop(config: AgentRuntimeConfig, dependencies: TestDependencies, seed?: AgentLoopSeedState, modelState?: AgentLoopModelSessionState): KernelTestLoop {
  config = { ...config, agentLoop: config.agentLoop ?? { preset: "legacy" } };
  return new KernelTestLoop(config, dependencies, seed, modelState);
}
