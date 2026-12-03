/**
 * `SubAgentSession` — wraps `AgentLoop.run` for a forked subagent invocation
 * (C2 §6.2). Builds the forked message sequence, scopes the tool registry to
 * `allowedTools`, drops project-instructions / git-status from the system prompt, and
 * collects the final assistant report into a {@link SubagentReport}.
 *
 * The subagent always returns a single text report — even if the model
 * produces extra tool calls, we trust the AgentLoop to drive them to a
 * terminal `assistant_message` whose text we extract.
 */

import {
  AgentLoop,
  type AgentLoopRunResult,
} from "../loop/AgentLoop.js";
import type { AgentEvent } from "../protocol/events.js";
import type {
  CanonicalAssistantTextSummary,
} from "./types.js";
import type {
  CanonicalMessage,
  CanonicalUsage,
} from "../../model/index.js";
import { messageContent } from "../../model/protocol/clone.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies, SubagentExecutionRuntime } from "../runtime/AgentRuntimeDependencies.js";
import { ToolRegistry } from "../../tool/registry/ToolRegistry.js";
import type {
  PilotDeckReadFileStateMap,
  PilotDeckToolDefinition,
  PilotDeckWriteSnapshotMap,
} from "../../tool/index.js";
import { ConcurrentToolScheduler } from "../../tool/scheduler/ConcurrentToolScheduler.js";
import { ToolRuntime } from "../../tool/execution/ToolRuntime.js";
import { PermissionRuntime } from "../../permission/index.js";
import {
  buildForkedMessages,
} from "./buildForkedMessages.js";
import {
  buildSubagentSystemPrompt,
  type SubagentDefinition,
} from "./builtinSubagentTypes.js";
import {
  applySystemPromptFilters,
  cloneReadFileState,
  cloneWriteSnapshots,
} from "./contextInheritance.js";


const SUMMARY_FIELDS = ["Scope", "Result", "Key files", "Files changed", "Issues"] as const;

export type SubAgentSessionOptions = {
  /** The subagent preset (general-purpose / explore / plan). */
  definition: SubagentDefinition;
  /** Free-text directive from the parent (becomes the subagent's user prompt). */
  directive: string;
  /** Parent agent's runtime config (provider, model, permission mode, ...). */
  parentConfig: AgentRuntimeConfig;
  /** Parent agent's runtime dependencies (model, scheduler factory, ...). */
  parentDependencies: AgentRuntimeDependencies;
  /** Parent agent's read-file deduplication cache (cloned into the child). */
  parentReadFileState?: PilotDeckReadFileStateMap;
  /** Parent agent's write snapshots (cloned into the child). */
  parentWriteSnapshots?: PilotDeckWriteSnapshotMap;
  /** Parent session/turn scope used for forwarding child activity to hosts. */
  parentSessionId: string;
  parentTurnId: string;
  /** New session id for the fork's transcript writer (C3 sidechain hook). */
  subagentSessionId: string;
  /** Stable subagent UUID — mirrors C3 sidechain naming. */
  subagentId: string;
  /** Optional cap on AgentLoop turns inside the fork. Unbounded when omitted. */
  maxTurns?: number;
  /** Abort signal forwarded to the child loop. */
  abortSignal?: AbortSignal;
  /**
   * Optional sidechain transcript writer for C3. When provided, each
   * AgentLoop event that produces a durable message is mirrored here. The
   * parent transcript only gets the started/completed reference entries.
   */
  sidechainTranscript?: SidechainTranscriptWriter;
};

/**
 * Minimal sidechain writer surface used by SubAgentSession. Lives in this
 * module so `agent/sub` doesn't import the session storage layer directly
 * (the parent constructs the writer and passes it in).
 */
export type SidechainTranscriptWriter = {
  recordAcceptedInput(
    sessionId: string,
    turnId: string,
    messages: CanonicalMessage[],
    metadata?: Record<string, unknown>,
  ): Promise<void>;
  recordDurableMessage(sessionId: string, turnId: string, message: CanonicalMessage): Promise<void>;
};

export type SubagentReport = {
  subagentId: string;
  definitionId: string;
  /** Final assistant text (the 5-field report). */
  markdown: string;
  /** Parsed `Scope/Result/Key files/Files changed/Issues` summary. */
  parsed?: CanonicalAssistantTextSummary;
  /** Aggregate usage from the AgentLoop run. */
  usage: CanonicalUsage;
  /** Number of internal turns taken. */
  turns: number;
  durationMs: number;
};

export class SubAgentSession {
  constructor(private readonly options: SubAgentSessionOptions) {}

  async run(): Promise<SubagentReport> {
    const execution = await this.options.parentDependencies.prepareSubagentExecution?.({
      parentSessionId: this.options.parentSessionId,
      subagentSessionId: this.options.subagentSessionId,
      subagentId: this.options.subagentId,
      subagentType: this.options.definition.id,
      abortSignal: this.options.abortSignal,
    });
    try { return await this.runPrepared(execution); }
    finally { await execution?.dispose(); }
  }

  private async runPrepared(execution?: SubagentExecutionRuntime): Promise<SubagentReport> {
    const startedAt = Date.now();

    const messages = this.buildInitialMessages();
    const parentArtifacts = !execution ? await this.options.parentDependencies.prepareSubagentArtifacts?.({
      parentSessionId: this.options.parentSessionId,
      subagentSessionId: this.options.subagentSessionId,
      abortSignal: this.options.abortSignal,
    }) : undefined;
    if (parentArtifacts?.length) {
      messages[0]!.content.push({ type: "text", text: `Attachments inherited from the parent and available in this session:\n${parentArtifacts.map(artifact => artifact.description).join("\n")}` });
    }
    const subRegistry = this.buildScopedRegistry(execution?.registry);
    const subDependencies = this.cloneDependencies(subRegistry, execution);
    const subConfig = this.buildConfig(execution);

    const loop = new AgentLoop(subConfig, subDependencies, {
      readFileState: execution ? undefined : cloneReadFileState(this.options.parentReadFileState),
      writeSnapshots: execution ? undefined : cloneWriteSnapshots(this.options.parentWriteSnapshots),
    });

    let last: AgentLoopRunResult | undefined;
    const inheritedArtifacts = new Map<string, string>();
    const turnId = `${this.options.subagentId}-t0`;
    let complete = false;
    await execution?.fileHistory?.beginTurn?.(this.options.subagentSessionId, turnId, messages, this.options.abortSignal);
    try {
      if (this.options.sidechainTranscript) {
        await this.options.sidechainTranscript.recordAcceptedInput(
          this.options.subagentSessionId,
          turnId,
          messages,
        );
      }
      const generator = loop.run({
        sessionId: this.options.subagentSessionId,
        turnId,
        messages,
        maxTurns: this.options.maxTurns,
        abortSignal: this.options.abortSignal,
      });
      while (true) {
        const next = await generator.next();
        if (next.done) {
          last = next.value;
          break;
        }
        const event = next.value;
        if (event.type === "tool_result") {
          const artifact = !execution ? await this.options.parentDependencies.inheritSubagentToolResult?.({
            parentSessionId: this.options.parentSessionId,
            subagentSessionId: this.options.subagentSessionId,
            result: event.result,
          }) : undefined;
          if (artifact) inheritedArtifacts.set(artifact.key, artifact.description);
        }
        this.forwardActivity(event);
        if (
          this.options.sidechainTranscript &&
          (event.type === "assistant_message" || event.type === "tool_results_projected")
        ) {
          await this.options.sidechainTranscript.recordDurableMessage(
            this.options.subagentSessionId,
            turnId,
            event.type === "assistant_message" ? event.message : event.message,
          );
        }
      }
      if (!last) {
        throw new Error("SubAgentSession: AgentLoop returned no result");
      }
      if (last.result.type === "aborted") {
        throw new Error(
          `SubAgentSession: subagent turn aborted (${last.result.stopReason})`,
        );
      }
      if (last.result.type === "error") {
        const details = last.result.errors?.map((error) => error.message).join("; ");
        throw new Error(
          `SubAgentSession: subagent turn failed (${last.result.stopReason})${details ? `: ${details}` : ""}`,
        );
      }
      const text = extractFinalAssistantText(last.messages);
      const parsed = parseSummary(text);
      complete = true;
      return {
        subagentId: this.options.subagentId,
        definitionId: this.options.definition.id,
        markdown: inheritedArtifacts.size
          ? `${text}\n\nAttachments available in the parent session:\n${[...inheritedArtifacts.values()].join("\n")}`
          : text,
        parsed,
        usage: last.result.usage,
        turns: last.result.turns,
        durationMs: Date.now() - startedAt,
      };
    } finally { await execution?.fileHistory?.finishTurn?.(complete ? "complete" : "incomplete"); }
  }

  private buildInitialMessages(): CanonicalMessage[] {
    return buildForkedMessages(this.options.directive);
  }

  private buildScopedRegistry(source = this.options.parentDependencies.tools.registry): ToolRegistry {
    const scoped = new ToolRegistry();
    for (const tool of source.list()) {
      if (!this.includesTool(tool)) continue;
      scoped.register(tool as PilotDeckToolDefinition);
    }
    return scoped;
  }

  private includesTool(tool: PilotDeckToolDefinition): boolean {
    const allowed = this.options.definition.allowedTools;
    return (allowed.includes("*") || allowed.includes(tool.name))
      && !["enter_plan_mode", "exit_plan_mode", "agent", "ask_user_question"].includes(tool.name)
      && !tool.name.startsWith("always_on_");
  }

  private forwardActivity(event: AgentEvent): void {
    const emit = this.options.parentDependencies.eventEmitter;
    if (!emit) return;
    const base = {
      sessionId: this.options.parentSessionId,
      turnId: this.options.parentTurnId,
      subagentId: this.options.subagentId,
      subagentType: this.options.definition.id,
    };
    if (event.type === "model_event") {
      emit({
        type: "subagent_model_event",
        ...base,
        event: event.event,
        timeline: event.timeline,
        blockId: event.blockId,
        streamBoundary: event.streamBoundary,
      });
      return;
    }
    if (event.type === "tool_calls_detected") {
      emit({
        type: "subagent_tool_calls_detected",
        ...base,
        calls: event.calls,
      });
      return;
    }
    if (event.type === "compact_started" || event.type === "compact_completed") {
      emit({ type: "agent_status", ...base, event: `subagent_${event.type}`, timeline: event.timeline,
        detail: { ...event, subagentId: base.subagentId } });
      return;
    }
    if (event.type === "assistant_message") {
      for (const block of event.message.content) {
        if ((block.type === "text" || block.type === "thinking") && block.timeline) emit({
          type: "agent_status", ...base, event: "subagent_assistant_block", timeline: block.timeline,
          detail: { subagentId: base.subagentId, kind: block.type, text: block.text, blockId: block.blockId },
        });
      }
      return;
    }
    if (event.type === "tool_result") {
      emit({
        type: "subagent_tool_result",
        ...base,
        result: event.result,
        timeline: event.timeline,
      });
    }
  }

  private cloneDependencies(registry: ToolRegistry, execution?: SubagentExecutionRuntime): AgentRuntimeDependencies {
    const refresh = execution ? execution.refreshToolCatalog : this.options.parentDependencies.refreshToolCatalog;
    const permissionRuntime = new PermissionRuntime();
    const toolRuntime = new ToolRuntime(
      registry,
      permissionRuntime,
      this.options.parentDependencies.lifecycle,
      this.options.parentDependencies.eventEmitter,
    );
    const scheduler = new ConcurrentToolScheduler(toolRuntime, registry);
    return {
      router: this.options.parentDependencies.router,
      tools: { scheduler, registry },
      refreshToolCatalog: refresh
        ? (target, signal, include) => refresh(target, signal,
          tool => this.includesTool(tool) && (include?.(tool) ?? true))
        : undefined,
      context: this.options.parentDependencies.context,
      now: this.options.parentDependencies.now,
      uuid: this.options.parentDependencies.uuid,
      auditRecorder: this.options.parentDependencies.auditRecorder,
      lifecycle: this.options.parentDependencies.lifecycle,
      tokenAccounting: this.options.parentDependencies.tokenAccounting,
      getModelMaxContextTokens: this.options.parentDependencies.getModelMaxContextTokens,
      getModelMaxOutputTokens: this.options.parentDependencies.getModelMaxOutputTokens,
      getModelTokenLimits: this.options.parentDependencies.getModelTokenLimits,
      getModelProtocol: this.options.parentDependencies.getModelProtocol,
      getModelSupportsPromptCache: this.options.parentDependencies.getModelSupportsPromptCache,
      subagentTranscript: this.options.parentDependencies.subagentTranscript,
      // Inherited tools join the parent turn; independent execution owns its journal.
      fileHistory: execution ? execution.fileHistory : this.options.parentDependencies.fileHistory,
    };
  }

  private buildConfig(execution?: SubagentExecutionRuntime): AgentRuntimeConfig {
    const parent = this.options.parentConfig;
    const subagentModel = parent.subagentModel;
    const {
      maxContextTokens: _parentMaxContextTokens,
      maxOutputTokens: _parentMaxOutputTokens,
      ...parentWithoutTokenCaps
    } = parent;
    const subagentSystem = buildSubagentSystemPrompt(this.options.definition);
    const filteredParentSystem = applySystemPromptFilters(
      parent.systemPrompt ?? "",
      this.options.definition,
    );
    const systemPrompt = filteredParentSystem.length > 0
      ? `${subagentSystem}\n\n${filteredParentSystem}`
      : subagentSystem;
    return {
      ...(subagentModel ? parentWithoutTokenCaps : parent),
      ...(subagentModel
        ? {
            provider: subagentModel.provider,
            model: subagentModel.model,
            ...(subagentModel.modelMultimodal
              ? { modelMultimodal: subagentModel.modelMultimodal }
              : {}),
          }
        : {}),
      // Ask mode performs read-only checks against each tool call's real
      // input. Do not probe dynamic isReadOnly implementations with a dummy
      // object while constructing the registry.
      runMode: this.isReadOnlySession() ? "ask" : parent.runMode,
      isSubagent: true,
      permissionContext: {
        ...parent.permissionContext,
        rules: {
          allow: parent.permissionContext.rules.allow,
          deny: parent.permissionContext.rules.deny,
          ask: parent.permissionContext.rules.ask,
        },
      },
      ...(execution ? { ...execution.config, pythonRuntime: undefined } : {}),
      systemPrompt,
      stopOnStructuredOutput: false,
      metadata: {
        ...(parent.metadata ?? {}),
        subagentId: this.options.subagentId,
        subagentType: this.options.definition.id,
      },
    };
  }

  private isReadOnlySession(): boolean {
    return this.options.definition.isReadOnly
      || this.options.parentConfig.permissionMode === "plan"
      || this.options.parentConfig.runMode === "ask";
  }
}

function extractFinalAssistantText(messages: CanonicalMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!;
    if (message.role !== "assistant") continue;
    const parts: string[] = [];
    for (const block of messageContent(message)) {
      if (block.type === "text") parts.push(block.text);
    }
    if (parts.length > 0) return parts.join("\n").trim();
  }
  return "";
}

function parseSummary(text: string): CanonicalAssistantTextSummary | undefined {
  const lines = text.split("\n");
  const summary: Partial<CanonicalAssistantTextSummary> = {};
  for (const field of SUMMARY_FIELDS) {
    const idx = lines.findIndex((line) => line.startsWith(`${field}:`));
    if (idx === -1) return undefined;
    let value = lines[idx]!.slice(`${field}:`.length).trim();
    for (let j = idx + 1; j < lines.length; j++) {
      const next = lines[j]!;
      if (SUMMARY_FIELDS.some((f) => next.startsWith(`${f}:`))) break;
      value += "\n" + next;
    }
    (summary as Record<string, string>)[field] = value.trim();
  }
  return summary as CanonicalAssistantTextSummary;
}
