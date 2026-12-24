import { projectComputerUse } from "../../mcp/runtime/computerUseDirectory.js";
import { projectCompletedWrites } from "../../context/projection/projectCompletedWrites.js";
import {
  cloneMessages,
  materializeMediaReferences,
  messageContent,
  type CanonicalMessage,
  type CanonicalModelRequest,
  type CanonicalToolSchema,
  type ModelProtocol,
} from "../../model/index.js";
import type { AgentContextRuntime } from "../../context/ContextRuntime.js";
import type { ContextModelTarget, ContextPrepareInput, ModelContext } from "../../context/protocol/types.js";
import { NullContextRuntime } from "../../context/NullContextRuntime.js";
import { buildCachePlan } from "../../context/cache/CachePlan.js";
import type { PilotDeckToolDefinition, ToolRegistry } from "../../tool/index.js";
import { requiresPromptCapability } from "../../tool/userInteractionConstraints.js";
import { ASK_MODE_DESCRIPTION_SUFFIX, isAskModeAllowedTool } from "../../tool/askModeConstraints.js";
import { buildAskModeAgentToolSchema } from "../../tool/builtin/agent.js";
import type { AgentModelOverride } from "../protocol/input.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import { writeRecoveryTranscript } from "../../session/transcript/RecoveryTranscript.js";

export type ModelRequestConfig = Pick<AgentRuntimeConfig,
  "provider" | "model" | "cwd" | "transcriptPath" | "permissionMode" | "permissionContext" | "runMode" | "maxContextMessages" |
  "systemPrompt" | "pythonLease" | "pythonRuntime" | "toolChoice" | "maxOutputTokens" | "thinking" | "metadata">;

export type ModelRequestPreparationInput = {
  sessionId: string;
  turnId: string;
  messages: CanonicalMessage[];
  canPrompt?: boolean;
  allowPlanModeTools?: boolean;
  modelOverride?: AgentModelOverride;
  abortSignal?: AbortSignal;
  previewOnly?: boolean;
};

export type ModelRequestPreparationDependencies = {
  toolRegistry: Pick<ToolRegistry, "list">;
  context?: Pick<AgentContextRuntime, "prepareForModel" | "prepareForModelAttempt">;
  getModelProtocol?: (provider: string) => ModelProtocol | undefined;
  getModelSupportsPromptCache?: (provider: string, model: string) => boolean | undefined;
  getPromptAddendum?: () => string | undefined;
  /** Request-only Todo guidance; never part of the stable system prompt. */
  getTodoReminder?: () => string | undefined;
  getPlanDirectoryPath?: () => string | undefined;
  /** Omitted by silent budget previews; the caller owns lifecycle delivery. */
  onInstructionsLoaded?: (hasSystemPrompt: boolean) => void;
};

/** Assemble one request from current capabilities; routing and recovery stay in AgentLoop. */
export async function prepareModelRequest(
  config: ModelRequestConfig,
  dependencies: ModelRequestPreparationDependencies,
  input: ModelRequestPreparationInput,
): Promise<CanonicalModelRequest> {
  input.abortSignal?.throwIfAborted();
  const todoReminder = dependencies.getTodoReminder?.();
  const contextRuntime = dependencies.context ?? new NullContextRuntime();
  const contextInput = createContextInput(config, dependencies, input);
  await prepareRecoveryTranscript(contextInput);
  const prepared = await contextRuntime.prepareForModel(contextInput);
  return finishRequest(config, dependencies, input, contextInput, prepared, { todoReminder });
}

export type PreparedModelRequest = {
  request: CanonicalModelRequest;
  commit(finalRequest?: CanonicalModelRequest): void;
};

/** One candidate's external inputs, reused across budget and selected-route projections. */
export async function prepareModelRequestAttempt(
  config: ModelRequestConfig,
  dependencies: ModelRequestPreparationDependencies,
  input: ModelRequestPreparationInput,
): Promise<{ project(target?: Pick<ContextModelTarget, "provider" | "model">): Promise<PreparedModelRequest> }> {
  input.abortSignal?.throwIfAborted();
  const todoReminder = dependencies.getTodoReminder?.();
  // The staged API defers mutation itself; it projects the eventual committed
  // prompt, including a new compaction date, rather than a legacy preview.
  const contextInput = createContextInput(config, dependencies, { ...input, previewOnly: undefined });
  await prepareRecoveryTranscript(contextInput);
  const begin = dependencies.context?.prepareForModelAttempt;
  if (!begin) throw new Error("The context runtime does not support staged preparation.");
  const preparation = await begin.call(dependencies.context, contextInput);
  const projections = new Map<string, Promise<PreparedModelRequest>>();
  const media = new Map<CanonicalMessage[], ReturnType<typeof materializeMediaReferences>>();
  return {
    project(target = contextInput) {
      const key = JSON.stringify([target.provider, target.model]);
      let projection = projections.get(key);
      if (!projection) {
        projection = (async () => {
          const modelTarget = { ...target, protocol: dependencies.getModelProtocol?.(target.provider),
            supportsPromptCache: dependencies.getModelSupportsPromptCache?.(target.provider, target.model) };
          const prepared = preparation.project(modelTarget);
          let materialized = media.get(prepared.messages);
          if (!materialized) {
            materialized = materializeMediaReferences(prepared.messages, { signal: input.abortSignal });
            media.set(prepared.messages, materialized);
          }
          const request = await finishRequest(config, { ...dependencies, onInstructionsLoaded: undefined }, input, modelTarget, prepared, { media: materialized, todoReminder });
          let committed = false;
          let committedFingerprint: string | undefined;
          let generation: number | undefined;
          return { request, commit(finalRequest = request) {
            input.abortSignal?.throwIfAborted();
            if (committed && committedFingerprint === finalRequest.cachePlan?.fingerprint) {
              if (finalRequest.cachePlan && generation !== undefined) finalRequest.cachePlan.generation = generation;
              return;
            }
            prepared.cachePlan = finalRequest.cachePlan;
            preparation.commit(prepared);
            request.cachePlan = finalRequest.cachePlan;
            request.cacheBreakpoints = finalRequest.cacheBreakpoints;
            generation = finalRequest.cachePlan?.generation;
            committedFingerprint = finalRequest.cachePlan?.fingerprint;
            if (!committed) dependencies.onInstructionsLoaded?.(!!finalRequest.systemPrompt);
            committed = true;
          } };
        })();
        projections.set(key, projection);
      }
      return projection;
    },
  };
}

async function prepareRecoveryTranscript(input: ContextPrepareInput): Promise<void> {
  if (input.transcriptPath && input.messages.some(message => message.role === "user"
    && message.content.some(block => block.type === "text" && block.text.startsWith("<compact-boundary")))) {
    input.transcriptPath = await writeRecoveryTranscript(input.transcriptPath);
  }
}

function createContextInput(config: ModelRequestConfig, dependencies: ModelRequestPreparationDependencies,
  input: ModelRequestPreparationInput): ContextPrepareInput {
  const canPrompt = input.canPrompt ?? config.permissionContext.canPrompt;
  let toolDefinitions = dependencies.toolRegistry.list();
  if (!canPrompt) toolDefinitions = toolDefinitions.filter((tool) => !requiresPromptCapability(tool, {}));
  if (input.allowPlanModeTools !== true) {
    toolDefinitions = toolDefinitions.filter(
      (tool) => tool.name !== "enter_plan_mode" && tool.name !== "exit_plan_mode",
    );
  }
  const requestMessages = normalizeMessagesForModelRequest(input.messages);
  const ask = config.runMode === "ask";
  if (ask) toolDefinitions = toolDefinitions.filter(isAskModeAllowedTool);
  const tools = projectComputerUse(toolDefinitions, requestMessages, ask ? askModeSchema : toolToCanonicalSchema);
  const requestProvider = input.modelOverride?.provider ?? config.provider;
  const requestModel = input.modelOverride?.model ?? config.model;
  return {
    previewOnly: input.previewOnly,
    sessionId: input.sessionId,
    turnId: input.turnId,
    cwd: config.cwd,
    transcriptPath: config.transcriptPath,
    provider: requestProvider,
    model: requestModel,
    protocol: dependencies.getModelProtocol?.(requestProvider),
    supportsPromptCache: dependencies.getModelSupportsPromptCache?.(requestProvider, requestModel),
    permissionMode: config.permissionMode,
    runMode: config.runMode ?? "agent",
    additionalWorkingDirectories: config.permissionContext.additionalWorkingDirectories,
    messages: cloneMessages(requestMessages),
    tools,
    maxMessages: config.maxContextMessages,
    customSystemPrompt: config.systemPrompt,
    appendSystemPrompt: dependencies.getPromptAddendum?.(),
    pythonRuntime: config.pythonLease?.current().status ?? config.pythonRuntime,
    abortSignal: input.abortSignal,
  };
}

async function finishRequest(config: ModelRequestConfig, dependencies: ModelRequestPreparationDependencies,
  input: ModelRequestPreparationInput, target: Pick<ContextModelTarget, "provider" | "model">,
  prepared: ModelContext, options: { media?: ReturnType<typeof materializeMediaReferences>; todoReminder?: string } = {}): Promise<CanonicalModelRequest> {
  input.abortSignal?.throwIfAborted();
  const systemPrompt = prepared.systemPrompt ?? config.systemPrompt;
  dependencies.onInstructionsLoaded?.(!!systemPrompt);

  const materialized = await (options.media ?? materializeMediaReferences(prepared.messages, { signal: input.abortSignal }));
  input.abortSignal?.throwIfAborted();
  for (const diagnostic of materialized.diagnostics) {
    // eslint-disable-next-line no-console
    console.warn(
      `[pilotdeck] ${diagnostic.code}: ${diagnostic.message} (${diagnostic.mediaType}, ${diagnostic.path})`,
    );
  }

  const reminderMessages: CanonicalMessage[] = options.todoReminder?.trim()
    ? [...materialized.messages, { role: "user", content: [{ type: "text", text: options.todoReminder }],
      metadata: { synthetic: true, purpose: "todo_reminder" } }]
    : materialized.messages;
  const finalMessages = config.permissionMode === "plan"
    ? appendPlanModeReminder(reminderMessages, dependencies.getPlanDirectoryPath?.())
    : reminderMessages;
  const finalCachePlan = prepared.cachePlan
    ? buildCachePlan({
        provider: target.provider,
        model: target.model,
        systemPrompt,
        tools: prepared.tools,
        messages: finalMessages,
        enabled: true,
      }, prepared.cachePlan.generation)
    : undefined;
  const finalCacheBreakpoints = finalCachePlan?.messages ?? (
    config.permissionMode === "plan" ? undefined : prepared.cacheBreakpoints
  );

  return {
    provider: target.provider,
    model: target.model,
    messages: finalMessages,
    systemPrompt,
    tools: prepared.tools,
    toolChoice: config.toolChoice,
    maxOutputTokens: config.maxOutputTokens,
    speed: input.modelOverride?.speed,
    thinking: input.modelOverride?.thinking ?? config.thinking,
    stream: true,
    metadata: config.metadata,
    cacheBreakpoints: finalCacheBreakpoints,
    cachePlan: finalCachePlan,
  };
}

function planModeReminderMessage(planDirectory?: string): string {
  return [
    "Plan mode is active.",
    planDirectory
      ? `Read first using read-only tools, then use write_file/edit_file to write plan markdown ONLY under this absolute plan directory: ${planDirectory}`
      : "Read first using read-only tools, then write or refine plan markdown only under `.pilotdeck/plans/`.",
    ...(planDirectory ? ["Use that absolute directory for file paths and exit_plan_mode; do not assume cwd/.pilotdeck/plans is the plan directory."] : []),
    "Do not make implementation changes while planning.",
    "When the plan is ready for user review, call `exit_plan_mode` with the plan file path.",
  ].join("\n");
}

function askModeSchema(tool: PilotDeckToolDefinition): CanonicalToolSchema {
  const schema = toolToCanonicalSchema(tool);
  if (tool.name === "agent") {
    const agentOverride = buildAskModeAgentToolSchema();
    return { ...schema, description: agentOverride.description, inputSchema: agentOverride.inputSchema };
  }
  const suffix = ASK_MODE_DESCRIPTION_SUFFIX[tool.name];
  return suffix ? { ...schema, description: schema.description + suffix } : schema;
}

function toolToCanonicalSchema(tool: PilotDeckToolDefinition): CanonicalToolSchema {
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: structuredClone(tool.inputSchema),
  };
}

function appendPlanModeReminder(messages: CanonicalMessage[], planDirectory?: string): CanonicalMessage[] {
  return [
    ...messages,
    {
      role: "user",
      content: [{ type: "text", text: planModeReminderMessage(planDirectory) }],
      metadata: { synthetic: true, purpose: "plan_mode_reminder" },
    },
  ];
}

function normalizeMessagesForModelRequest(messages: CanonicalMessage[]): CanonicalMessage[] {
  const out: CanonicalMessage[] = [];
  for (const rawMessage of messages) {
    const message: CanonicalMessage = {
      ...rawMessage,
      content: messageContent(rawMessage),
    };
    const last = out[out.length - 1];
    if (
      last?.role === "assistant" &&
      message.role === "assistant" &&
      canMergeAssistantMessages(last, message)
    ) {
      out[out.length - 1] = {
        role: "assistant",
        content: [...messageContent(last), ...messageContent(message)],
        metadata: mergeMessageMetadata(last.metadata, message.metadata),
      };
      continue;
    }
    if (message.role === "assistant" && message.content.length === 0) {
      continue;
    }
    out.push(message);
  }
  return projectCompletedWrites(out);
}

function canMergeAssistantMessages(first: CanonicalMessage, second: CanonicalMessage): boolean {
  return !hasToolCallBlock(first) && !hasToolCallBlock(second);
}

function hasToolCallBlock(message: CanonicalMessage): boolean {
  return messageContent(message).some((block) => block.type === "tool_call");
}

function mergeMessageMetadata(
  first: CanonicalMessage["metadata"],
  second: CanonicalMessage["metadata"],
): CanonicalMessage["metadata"] {
  if (!first && !second) {
    return undefined;
  }
  return {
    ...(first ?? {}),
    ...(second ?? {}),
  };
}
