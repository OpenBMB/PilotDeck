import { isDeepStrictEqual } from "node:util";
import { isAbsolute, relative, resolve } from "node:path";
import { grantScope } from "../../permission/policy/projectGrants.js";
import { approvalScope, type ReviewScope } from "../../permission/review/ApprovalReviewer.js";
import { PermissionRuntime } from "../../permission/index.js";
import type { LifecycleRuntime, PilotDeckHookEffect } from "../../lifecycle/index.js";
import { toolError } from "../protocol/errors.js";
import type { PilotDeckToolErrorCode } from "../protocol/errors.js";
import {
  PLAN_MODE_ALLOWED_TOOLS,
  buildPlanModeBashViolationMessage,
  buildPlanModeViolationMessage,
} from "../planModeConstraints.js";
import { getAskModeViolation } from "../askModeConstraints.js";
import { isReadOnlyShellCommand } from "../builtin/bash/permissions.js";
import { preloadBashParser } from "../builtin/bash/parser.js";
import {
  applyResultSizeLimit,
  type PilotDeckToolErrorResult,
  type PilotDeckToolResult,
  type PilotDeckToolSuccessResult,
} from "../protocol/result.js";
import type { PilotDeckToolCall, PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../protocol/types.js";
import type { ToolRegistry } from "../registry/ToolRegistry.js";
import { validateToolInput } from "./validateToolInput.js";
import { formatValidationError } from "./formatValidationError.js";
import { normalizeToolError } from "../protocol/errors.js";
import type { AgentEventEmitter } from "../../agent/protocol/events.js";
import { requiresPromptCapability } from "../userInteractionConstraints.js";
import { buildToolErrorRecovery } from "./errorRecovery.js";
import { repairToolName } from "./repairToolName.js";

export class ToolRuntime {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly permissionRuntime: PermissionRuntime,
    private readonly lifecycle?: LifecycleRuntime,
    private readonly eventEmitter?: AgentEventEmitter,
  ) {}

  async execute(
    call: PilotDeckToolCall,
    context: PilotDeckToolRuntimeContext,
    options: { requireConcurrencySafe?: boolean } = {},
  ): Promise<PilotDeckToolResult> {
    context = withPlanDirectoryWorkspaceRoot(context);
    const startedAtDate = now(context);
    const runtimeContext: PilotDeckToolRuntimeContext = context.executeTool
      ? context
      : {
          ...context,
          executeTool: (nestedCall, contextPatch) =>
            {
              runtimeContext.readFileState ??= new Map();
              runtimeContext.writeSnapshots ??= new Map();
              return this.execute(nestedCall, {
                ...runtimeContext,
                ...contextPatch,
                readFileState: runtimeContext.readFileState,
                writeSnapshots: runtimeContext.writeSnapshots,
                executeTool: runtimeContext.executeTool,
              });
            },
        };
    context = runtimeContext;
    const startedAt = startedAtDate.toISOString();
    let tool = this.registry.get(call.name);
    let repairedName: string | undefined;
    if (!tool) {
      const repaired = repairToolName(
        call.name,
        this.registry.list(),
        context.toolAliases,
        this.registry.listUnavailableEntries().map(({ diagnostic, aliases }) => ({
          name: diagnostic.toolName,
          aliases,
        })),
      );
      if (repaired) {
        repairedName = repaired.name;
        tool = this.registry.get(repaired.name);
      }
    }
    const toolName = tool?.name ?? call.name;

    if (runtimeContext.abortSignal?.aborted) {
      return this.errorResult(call.id, toolName, "tool_aborted", "Tool execution was aborted.", startedAt, runtimeContext);
    }

    if (!tool) {
      const unavailable = this.registry.getUnavailable(repairedName ?? call.name);
      if (unavailable) {
        const code: PilotDeckToolErrorCode = unavailable.code === "setup_required"
          ? "setup_required"
          : "tool_unavailable";
        return this.errorResult(
          call.id,
          call.name,
          code,
          unavailable.reason,
          startedAt,
          runtimeContext,
          {
            availabilityCode: unavailable.code,
            reason: unavailable.reason,
          },
        );
      }
      return this.errorResult(
        call.id,
        call.name,
        "tool_not_found",
        `Tool ${call.name} does not exist.`,
        startedAt,
        runtimeContext,
      );
    }

    // Shell permission checks below are sync and need the bash grammar loaded.
    await preloadBashParser();
    const inputError = await this.checkInput(tool, call.input, call.id, startedAt, context);
    if (inputError) return inputError;

    let executeInput = call.input;
    const preToolResult = await this.dispatchLifecycle("PreToolUse", tool.name, call.id, executeInput, context);
    this.eventEmitter?.({ type: "pre_tool_execute", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
    const preBlock = findEffect(preToolResult.effects, "block");
    const prePermission = findEffect(preToolResult.effects, "permission_decision");
    const preDeny = prePermission?.behavior === "deny" ? prePermission : undefined;
    if (preBlock || preDeny) {
      return this.errorResult(
        call.id,
        tool.name,
        "permission_denied",
        preBlock?.reason ?? preDeny?.reason ?? `PreToolUse hook denied ${tool.name}.`,
        startedAt,
        context,
      );
    }
    const updatedInput = findEffect(preToolResult.effects, "updated_tool_input");
    if (updatedInput) {
      executeInput = updatedInput.input;
      const updatedError = await this.checkInput(tool, executeInput, call.id, startedAt, context,
        `PreToolUse hook produced invalid input for ${tool.name}.\n\n`);
      if (updatedError) return updatedError;
    }

    const toolValidation = await tool.validateInput?.(executeInput, context);
    if (toolValidation && !toolValidation.ok) {
      return this.errorResult(
        call.id,
        tool.name,
        "invalid_tool_input",
        formatValidationError(tool.name, toolValidation.issues, {
          maxOutputTokens: runtimeContext.maxOutputTokens,
          outputTruncated: runtimeContext.outputTruncated,
        }),
        startedAt,
        context,
        { issues: toolValidation.issues },
      );
    }

    const todoGateMessage = context.planTodo?.blockingMessageFor(
      tool.name,
      tool.isReadOnly(executeInput),
    );
    if (todoGateMessage) {
      return this.errorResult(
        call.id,
        tool.name,
        "tool_execution_failed",
        todoGateMessage,
        startedAt,
        context,
      );
    }

    let decision = await this.permissionRuntime.decide(tool, executeInput, context, call.id);
    let review: ReviewScope | undefined;
    if (decision.type === "ask") {
      const permissionSuggestions = decision.request.options;
      const dispatch = () => this.dispatchLifecycle("PermissionRequest", toolName, call.id, executeInput, context, {
        permissionSuggestions,
      });
      const mode = context.permissionContext.mode;
      const modelReview = decision.reason.type === "rule"
        ? decision.reason.behavior === "review" && (mode === "default" || mode === "autoReview")
        : mode === "autoReview" && (decision.reason.type === "tool" || decision.reason.type === "mode");
      if (modelReview && context.permissionContext.canPrompt && context.approval && (context.runMode ?? "agent") === "agent") {
        review = {
          toolCallId: call.id, signal: context.abortSignal,
          request: {
            ...context.approval, toolName, cwd: context.cwd, input: structuredClone(executeInput),
            permissions: context.permissionContext,
            description: tool.kind === "mcp" ? tool.description : undefined,
            concurrent: options.requireConcurrencySafe && tool.isReadOnly(executeInput)
              && (toolName === "web_search" || toolName === "web_fetch"),
          },
        };
      }
      const grant = context.permissionContext.interactiveAccess ? {
        toolCallId: call.id, tool: toolName, context: context.permissionContext,
        eligible: (context.runMode ?? "agent") === "agent" && !(tool.kind === "mcp" && tool.isDestructive?.(executeInput))
          && (decision.reason.type === "tool" || decision.reason.type === "mode"),
      } : undefined;
      const permissionHookResult = await grantScope.run(grant, () => approvalScope.run(review, dispatch));
      this.eventEmitter?.({ type: "permission_requested", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
      const permissionRequestResult = findEffect(permissionHookResult.effects, "permission_request_result");
      if (permissionRequestResult?.result.behavior === "allow") {
        decision = {
          type: "allow",
          reason: { type: "runtime", message: `PermissionRequest hook allowed ${tool.name}.` },
          updatedInput: permissionRequestResult.result.updatedInput,
        };
      } else if (permissionRequestResult?.result.behavior === "deny") {
        decision = {
          type: "deny",
          reason: { type: "runtime", message: permissionRequestResult.result.message ?? `PermissionRequest hook denied ${tool.name}.` },
          message: permissionRequestResult.result.message ?? `PermissionRequest hook denied ${tool.name}.`,
        };
      }
    }
    if (review?.record?.reason === "denied") {
      const message = "Guardian denied this action. Do not retry or work around it. " +
        (review.record.explanation ?? "Choose an alternative within the user's authorization.");
      decision = { type: "deny", reason: { type: "runtime", message }, message };
    }
    if (review?.record?.reason === "approved" && decision.type === "allow"
      && !isDeepStrictEqual(decision.updatedInput !== undefined ? decision.updatedInput : executeInput, review.request.input)) {
      return this.errorResult(call.id, tool.name, "permission_required", "The reviewed tool input changed. Request approval again.", startedAt, context);
    }
    await context.auditRecorder?.recordPermission({
      type: "permission",
      sessionId: context.sessionId,
      turnId: context.turnId,
      toolCallId: call.id,
      toolName: tool.name,
      mode: context.permissionContext.mode,
      decision: decision.type,
      ...(review?.record ? { review: review.record } : {}),
      reason: decision.reason,
      createdAt: now(context).toISOString(),
    });

    if (decision.type === "deny") {
      await this.dispatchLifecycle("PermissionDenied", tool.name, call.id, executeInput, context, {
        reason: decision.message,
      });
      this.eventEmitter?.({ type: "permission_denied", sessionId: context.sessionId, turnId: context.turnId, toolName: tool.name, reason: decision.message });
      const code: PilotDeckToolErrorCode =
        decision.reason.type === "runtime" && decision.reason.message.includes("prompt") ?
          "permission_required" :
          "permission_denied";
      return this.errorResult(call.id, tool.name, code, decision.message, startedAt, context);
    }

    if (decision.type === "cancel") {
      return this.errorResult(call.id, tool.name, "permission_cancelled", decision.message, startedAt, context);
    }

    if (decision.type === "ask") {
      return this.errorResult(
        call.id,
        tool.name,
        "permission_required",
        `Permission is required to run ${tool.name}.`,
        startedAt,
        context,
        { request: decision.request },
      );
    }

    if (decision.updatedInput !== undefined) {
      executeInput = decision.updatedInput;
    }
    const finalInputError = await this.checkInput(tool, executeInput, call.id, startedAt, context);
    if (finalInputError) return finalInputError;
    if (decision.updatedInput !== undefined) {
      // A permission callback can change paths or commands after validation.
      const finalValidation = await tool.validateInput?.(executeInput, context);
      if (finalValidation && !finalValidation.ok) {
        return this.errorResult(call.id, tool.name, "invalid_tool_input",
          formatValidationError(tool.name, finalValidation.issues, context), startedAt, context,
          { issues: finalValidation.issues });
      }
    }
    const finalTodoGate = context.planTodo?.blockingMessageFor(tool.name, tool.isReadOnly(executeInput));
    if (finalTodoGate) {
      return this.errorResult(call.id, tool.name, "tool_execution_failed", finalTodoGate, startedAt, context);
    }
    if (options.requireConcurrencySafe) {
      try {
        if (!tool.isConcurrencySafe(executeInput)) {
          return this.errorResult(call.id, tool.name, "tool_execution_failed",
            "Tool input changed from concurrency-safe to exclusive during preparation. Retry this tool call alone.", startedAt, context);
        }
      } catch (error) {
        return this.errorResult(call.id, tool.name, "tool_execution_failed",
          `Could not verify tool concurrency safety: ${normalizeToolError(error).message}`, startedAt, context);
      }
    }
    // Validation and permission/audit hooks may yield while the turn is cancelled.
    if (context.abortSignal?.aborted) {
      return this.errorResult(call.id, tool.name, "tool_aborted", "Tool execution was aborted.", startedAt, context);
    }
    const baseContext: PilotDeckToolRuntimeContext = {
      ...context,
      currentToolCallId: call.id,
      currentPermissionDecision: decision,
    };
    const executeContext: PilotDeckToolRuntimeContext = baseContext.progress
      ? {
          ...baseContext,
          progress: (event) =>
            baseContext.progress!({
              ...event,
              toolCallId: event.toolCallId || call.id,
              toolName: event.toolName || tool.name,
            }),
        }
      : baseContext;
    try {
      const output = await tool.execute(executeInput, executeContext);
      const maxResultBytes = tool.maxResultBytes ?? context.maxResultBytes;
      const previewLimit = applyResultSizeLimit(output.content, maxResultBytes);
      const completedAt = now(context).toISOString();
      const postToolLifecycle = await this.dispatchLifecycle(
        "PostToolUse",
        tool.name,
        call.id,
        executeInput,
        context,
        { toolResponse: output.data ?? output.content },
      );
      this.eventEmitter?.({ type: "post_tool_execute", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name, success: true });
      const result: PilotDeckToolSuccessResult = {
        type: "success",
        toolCallId: call.id,
        toolName: tool.name,
        content: output.content,
        supplementalMessages: output.supplementalMessages,
        data: output.data,
        ...(review?.record ? { approvalReview: review.record } : {}),
        metadata: mergeMetadata(
          output.metadata,
          mergeMetadata(
            previewLimit.metadata ? { previewLimit: previewLimit.metadata } : undefined,
            lifecycleMetadata(postToolLifecycle),
          ),
        ),
        startedAt,
        completedAt,
      };
      if (!tool.isReadOnly(executeInput) && tool.name !== "todo_write") {
        context.planTodo?.markToolProgressChanged(tool.name);
      }
      await this.recordToolAudit(result, context, startedAtDate);
      context.reviewHistory?.fact(tool.name, executeInput, result);
      return result;
    } catch (error) {
      const normalized = normalizeToolError(error);
      await this.dispatchLifecycle("PostToolUseFailure", tool.name, call.id, executeInput, context, {
        error: normalized.message,
        isInterrupt: normalized.code === "tool_aborted",
      });
      this.eventEmitter?.({ type: "post_tool_execute", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name, success: false });
      const result = this.createErrorResult(call.id, tool.name, normalized.code, normalized.message, startedAt, context, normalized.details);
      await this.recordToolAudit(result, context, startedAtDate);
      return result;
    }
  }

  private async checkInput(
    tool: PilotDeckToolDefinition,
    input: unknown,
    toolCallId: string,
    startedAt: string,
    context: PilotDeckToolRuntimeContext,
    invalidPrefix = "",
  ): Promise<PilotDeckToolErrorResult | undefined> {
    if (context.abortSignal?.aborted) {
      return this.errorResult(toolCallId, tool.name, "tool_aborted", "Tool execution was aborted.", startedAt, context);
    }
    const planViolation = getPlanModeViolation(tool.name, input, context);
    if (planViolation) {
      return this.errorResult(toolCallId, tool.name, "plan_mode_violation", planViolation, startedAt, context);
    }
    const askViolation = context.runMode === "ask" ? getAskModeViolation(tool, input) : undefined;
    if (askViolation) {
      return this.errorResult(toolCallId, tool.name, "ask_mode_violation", askViolation, startedAt, context);
    }
    const validation = validateToolInput(input, tool.inputSchema);
    if (!validation.ok) {
      return this.errorResult(toolCallId, tool.name, "invalid_tool_input",
        invalidPrefix + formatValidationError(tool.name, validation.issues, context), startedAt, context,
        { issues: validation.issues });
    }
    if (context.permissionContext.canPrompt === false && requiresPromptCapability(tool, input)) {
      return this.errorResult(toolCallId, tool.name, "unsupported_tool",
        `${tool.name} requires user interaction, but this session is running with prompts disabled.`, startedAt, context);
    }
    return undefined;
  }

  private async errorResult(
    toolCallId: string,
    toolName: string,
    code: PilotDeckToolErrorCode,
    message: string,
    startedAt: string,
    context: PilotDeckToolRuntimeContext,
    details?: Record<string, unknown>,
  ): Promise<PilotDeckToolErrorResult> {
    const startedAtDate = new Date(startedAt);
    const result = this.createErrorResult(toolCallId, toolName, code, message, startedAt, context, details);
    await this.recordToolAudit(result, context, startedAtDate);
    return result;
  }

  private createErrorResult(
    toolCallId: string,
    toolName: string,
    code: PilotDeckToolErrorCode,
    message: string,
    startedAt: string,
    context: PilotDeckToolRuntimeContext,
    details?: Record<string, unknown>,
  ): PilotDeckToolErrorResult {
    const completedAt = now(context).toISOString();
    const recovery = buildToolErrorRecovery({
      code,
      toolName,
      message,
      cwd: context.cwd,
      permissionMode: context.permissionMode,
      details,
    });
    return {
      type: "error",
      toolCallId,
      toolName,
      error: toolError(code, message, details),
      content: [{ type: "text", text: formatToolErrorContent(recovery.message, details) }],
      metadata: {
        recovery: recovery.advice,
      },
      startedAt,
      completedAt,
    };
  }

  private async recordToolAudit(
    result: PilotDeckToolResult,
    context: PilotDeckToolRuntimeContext,
    startedAt: Date,
  ): Promise<void> {
    await context.auditRecorder?.recordTool({
      type: "tool",
      sessionId: context.sessionId,
      turnId: context.turnId,
      toolCallId: result.toolCallId,
      toolName: result.toolName,
      status: result.type === "success" ? "success" : "error",
      errorCode: result.type === "error" ? result.error.code : undefined,
      startedAt: result.startedAt,
      completedAt: result.completedAt,
      durationMs: new Date(result.completedAt).getTime() - startedAt.getTime(),
    });
  }

  private async dispatchLifecycle(
    event: "PreToolUse" | "PostToolUse" | "PostToolUseFailure" | "PermissionRequest" | "PermissionDenied",
    toolName: string,
    toolCallId: string,
    toolInput: unknown,
    context: PilotDeckToolRuntimeContext,
    extraPayload: Record<string, unknown> = {},
  ) {
    return this.lifecycle?.dispatch({
      event,
      baseInput: {
        sessionId: context.sessionId,
        transcriptPath: "",
        cwd: context.cwd,
        permissionMode: context.permissionMode,
      },
      matchQuery: toolName,
      payload: {
        toolName,
        toolInput,
        toolUseId: toolCallId,
        ...extraPayload,
      },
      signal: context.abortSignal,
      env: context.env,
      resolveCommandEnv: context.resolveCommandEnv,
    }) ?? {
      effects: [],
      messages: [],
      events: [],
      blockingErrors: [],
      nonBlockingErrors: [],
    };
  }
}

function withPlanDirectoryWorkspaceRoot(context: PilotDeckToolRuntimeContext): PilotDeckToolRuntimeContext {
  const planDirectoryPath = context.permissionContext.planDirectoryPath;
  if (context.permissionContext.mode !== "plan" || !planDirectoryPath) return context;

  const resolvedPlanDirectory = resolve(planDirectoryPath);
  const roots = context.permissionContext.additionalWorkingDirectories;
  if (roots.some((root) => resolve(root) === resolvedPlanDirectory)) return context;

  return {
    ...context,
    permissionContext: {
      ...context.permissionContext,
      additionalWorkingDirectories: [...roots, resolvedPlanDirectory],
    },
  };
}

function formatToolErrorContent(
  recoveryMessage: string,
  details?: Record<string, unknown>,
): string {
  const rawDetails = formatRawToolErrorDetails(details);
  return rawDetails ? `${recoveryMessage}\n\n${rawDetails}` : recoveryMessage;
}

function formatRawToolErrorDetails(details?: Record<string, unknown>): string | undefined {
  if (!details) {
    return undefined;
  }

  const lines: string[] = [];
  const command = readStringDetail(details, "command");
  const exitCode = details.exitCode;
  const timedOut = details.timedOut;
  const durationMs = details.durationMs;

  if (command || exitCode !== undefined || timedOut !== undefined || durationMs !== undefined) {
    lines.push("Raw tool details:");
    if (command) lines.push(`- command: ${command}`);
    if (exitCode !== undefined) lines.push(`- exit_code: ${String(exitCode)}`);
    if (timedOut !== undefined) lines.push(`- timed_out: ${String(timedOut)}`);
    if (durationMs !== undefined) lines.push(`- duration_ms: ${String(durationMs)}`);
  }

  const diagnostic = readStringDetail(details, "diagnostic");
  if (diagnostic) {
    lines.push("", "Diagnostic:", diagnostic.trimEnd());
  }

  appendRawStream(lines, "stdout", readStringDetail(details, "stdout"));
  appendRawStream(lines, "stderr", readStringDetail(details, "stderr"));

  return lines.length > 0 ? lines.join("\n") : undefined;
}

function appendRawStream(lines: string[], label: "stdout" | "stderr", value: string | undefined): void {
  if (!value || value.length === 0) {
    return;
  }
  lines.push("", `${label}:`, value.trimEnd());
}

function readStringDetail(details: Record<string, unknown>, key: string): string | undefined {
  const value = details[key];
  return typeof value === "string" ? value : undefined;
}

function getPlanModeViolation(
  toolName: string,
  input: unknown,
  context: PilotDeckToolRuntimeContext,
): string | undefined {
  if (context.permissionMode !== "plan") {
    return undefined;
  }

  if (!PLAN_MODE_ALLOWED_TOOLS.has(toolName)) {
    return buildPlanModeViolationMessage(toolName);
  }

  if (toolName === "bash") {
    const command = readStringProperty(input, "command");
    if (!command || !isReadOnlyShellCommand(command)) {
      return buildPlanModeBashViolationMessage(command ?? "");
    }
    return undefined;
  }

  if (toolName === "terminal") {
    const record = input as { command?: unknown; terminal_id?: unknown; close?: unknown };
    if (record?.command !== "" || !record?.terminal_id || record?.close) return buildPlanModeViolationMessage(toolName);
    return undefined;
  }

  if (toolName === "write_file" || toolName === "edit_file") {
    const filePath = readStringProperty(input, "file_path") ?? readStringProperty(input, "filePath");
    if (!isPlanMarkdownPath(filePath, context)) {
      return buildPlanModeViolationMessage(toolName, context.planDirectory?.path);
    }
  }

  return undefined;
}

function readStringProperty(input: unknown, key: string): string | undefined {
  if (!isRecord(input)) {
    return undefined;
  }
  const value = input[key];
  return typeof value === "string" ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlanMarkdownPath(filePath: string | undefined, context: PilotDeckToolRuntimeContext): boolean {
  if (!filePath || !context.planDirectory?.path) {
    return false;
  }
  const absolute = resolve(isAbsolute(filePath) ? filePath : resolve(context.cwd, filePath));
  if (!absolute.toLowerCase().endsWith(".md")) {
    return false;
  }
  const relativeToPlanDir = relative(context.planDirectory.path, absolute);
  return (
    relativeToPlanDir !== ""
    && !isAbsolute(relativeToPlanDir)
    && !relativeToPlanDir.startsWith("..")
    && !relativeToPlanDir.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`)
  );
}

function findEffect<Type extends PilotDeckHookEffect["type"]>(
  effects: PilotDeckHookEffect[],
  type: Type,
): Extract<PilotDeckHookEffect, { type: Type }> | undefined {
  return effects.find((effect): effect is Extract<PilotDeckHookEffect, { type: Type }> => effect.type === type);
}

function lifecycleMetadata(result: { effects: PilotDeckHookEffect[] }): Record<string, unknown> | undefined {
  const blocking = result.effects.find((effect) => effect.type === "block");
  const additionalContext = result.effects.filter((effect) => effect.type === "additional_context");
  const updatedMcpOutput = result.effects.find((effect) => effect.type === "updated_mcp_tool_output");
  if (!blocking && additionalContext.length === 0 && !updatedMcpOutput) {
    return undefined;
  }
  return {
    lifecycle: {
      blocked: blocking ? { reason: blocking.reason, stopReason: blocking.stopReason } : undefined,
      additionalContext: additionalContext.map((effect) => effect.content),
      updatedMcpToolOutput: updatedMcpOutput?.output,
    },
  };
}

function now(context: PilotDeckToolRuntimeContext): Date {
  return context.now?.() ?? new Date();
}

function mergeMetadata(
  first: Record<string, unknown> | undefined,
  second: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!first && !second) {
    return undefined;
  }

  return {
    ...(first ?? {}),
    ...(second ?? {}),
  };
}
