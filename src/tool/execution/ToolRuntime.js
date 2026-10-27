import { logCatch } from "../catchLogging.js";
import { isAbsolute, relative, resolve } from "node:path";
import { toolError } from "../protocol/errors.js";
import { PLAN_MODE_ALLOWED_TOOLS, buildPlanModeBashViolationMessage, buildPlanModeViolationMessage, } from "../planModeConstraints.js";
import { getAskModeViolation } from "../askModeConstraints.js";
import { isReadOnlyShellCommand } from "../builtin/bash/permissions.js";
import { applyResultSizeLimit, } from "../protocol/result.js";
import { validateToolInput } from "./validateToolInput.js";
import { formatValidationError } from "./formatValidationError.js";
import { normalizeToolError } from "../protocol/errors.js";
import { requiresPromptCapability } from "../userInteractionConstraints.js";
import { buildToolErrorRecovery } from "./errorRecovery.js";
import { repairToolName } from "./repairToolName.js";
import { copyHookExecutionIdentity } from "../../extension/hooks/protocol/input.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { randomUUID } from "node:crypto";
export class ToolRuntime {
    registry;
    permissionRuntime;
    lifecycle;
    eventEmitter;
    observation;
    fileChangedNotifiers = new WeakSet();
    constructor(registry, permissionRuntime, lifecycle, eventEmitter, observation) {
        this.registry = registry;
        this.permissionRuntime = permissionRuntime;
        this.lifecycle = lifecycle;
        this.eventEmitter = eventEmitter;
        this.observation = observation;
    }
    async execute(call, context) {
        const execution = copyHookExecutionIdentity(context.execution, context);
        if (execution)
            context = { ...context, execution };
        context = withPlanDirectoryWorkspaceRoot(context);
        const startedAtDate = now(context);
        const runtimeContext = context.executeTool
            ? context
            : {
                ...context,
                executeTool: (nestedCall, contextPatch) => {
                    runtimeContext.readFileState ??= new Map();
                    runtimeContext.writeSnapshots ??= new Map();
                    return this.execute(nestedCall, {
                        ...runtimeContext,
                        ...contextPatch,
                        execution: runtimeContext.execution,
                        readFileState: runtimeContext.readFileState,
                        writeSnapshots: runtimeContext.writeSnapshots,
                        executeTool: runtimeContext.executeTool,
                    });
                },
            };
        context = runtimeContext;
        const startedAt = startedAtDate.toISOString();
        let tool = this.registry.get(call.name);
        let repairedName;
        if (!tool) {
            const repaired = repairToolName(call.name, this.registry.list(), context.toolAliases, this.registry.listUnavailableEntries().map(({ diagnostic, aliases }) => ({
                name: diagnostic.toolName,
                aliases,
            })));
            if (repaired) {
                repairedName = repaired.name;
                tool = this.registry.get(repaired.name);
            }
        }
        const toolName = tool?.name ?? call.name;
        if (runtimeContext.abortSignal?.aborted) {
            return this.errorResult(call.id, toolName, "tool_aborted", "Tool execution was aborted.", startedAt, runtimeContext);
        }
        if (tool && this.registry.isHidden(tool.name)) {
            return this.errorResult(call.id, call.name, "tool_not_found", `Tool ${call.name} is deferred for this session. Use search_tools to load it before calling it.`, startedAt, runtimeContext);
        }
        if (!tool) {
            const unavailable = this.registry.getUnavailable(repairedName ?? call.name);
            if (unavailable) {
                const code = unavailable.code === "setup_required"
                    ? "setup_required"
                    : "tool_unavailable";
                return this.errorResult(call.id, call.name, code, unavailable.reason, startedAt, runtimeContext, {
                    availabilityCode: unavailable.code,
                    reason: unavailable.reason,
                });
            }
            return this.errorResult(call.id, call.name, "tool_not_found", `Tool ${call.name} does not exist.`, startedAt, runtimeContext);
        }
        const planModeViolation = getPlanModeViolation(tool.name, call.input, runtimeContext);
        if (planModeViolation) {
            return this.errorResult(call.id, tool.name, "plan_mode_violation", planModeViolation, startedAt, runtimeContext);
        }
        const askModeViolation = runtimeContext.runMode === "ask"
            ? getAskModeViolation(tool, call.input)
            : undefined;
        if (askModeViolation) {
            return this.errorResult(call.id, tool.name, "ask_mode_violation", askModeViolation, startedAt, runtimeContext);
        }
        const validation = validateToolInput(call.input, tool.inputSchema);
        if (!validation.ok) {
            return this.errorResult(call.id, tool.name, "invalid_tool_input", formatValidationError(tool.name, validation.issues, {
                maxOutputTokens: runtimeContext.maxOutputTokens,
                outputTruncated: runtimeContext.outputTruncated,
            }), startedAt, runtimeContext, { issues: validation.issues });
        }
        const canUseDedicatedElicitation = tool.name === "ask_user_question"
            && runtimeContext.canElicit === true
            && runtimeContext.elicitation !== undefined;
        if (runtimeContext.permissionContext.canPrompt === false
            && requiresPromptCapability(tool, call.input)
            && !canUseDedicatedElicitation) {
            return this.errorResult(call.id, tool.name, "unsupported_tool", `${tool.name} requires user interaction, but this session is running with prompts disabled.`, startedAt, runtimeContext);
        }
        let executeInput = call.input;
        const preToolResult = await this.dispatchLifecycle("PreToolUse", tool.name, call.id, executeInput, context);
        this.eventEmitter?.({ type: "pre_tool_execute", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
        const preBlock = findEffect(preToolResult.effects, "block");
        const prePermission = findEffect(preToolResult.effects, "permission_decision");
        const preDeny = prePermission?.behavior === "deny" ? prePermission : undefined;
        if (preBlock || preDeny) {
            return this.errorResult(call.id, tool.name, "permission_denied", preBlock?.reason ?? preDeny?.reason ?? `PreToolUse hook denied ${tool.name}.`, startedAt, context);
        }
        const updatedInput = findEffect(preToolResult.effects, "updated_tool_input");
        if (updatedInput) {
            executeInput = updatedInput.input;
            const updatedValidation = validateToolInput(executeInput, tool.inputSchema);
            if (!updatedValidation.ok) {
                return this.errorResult(call.id, tool.name, "invalid_tool_input", `PreToolUse hook produced invalid input for ${tool.name}.

${formatValidationError(tool.name, updatedValidation.issues, {
                    maxOutputTokens: runtimeContext.maxOutputTokens,
                    outputTruncated: runtimeContext.outputTruncated,
                })}`, startedAt, context, { issues: updatedValidation.issues });
            }
        }
        let toolValidation;
        try {
            toolValidation = await tool.validateInput?.(executeInput, context);
        }
        catch (error) {
            logCatch("warn", "tool.execution.ToolRuntime.execute.catch228", error, { sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
            // Filesystem validation can reject a path before execution. Settle this
            // call so durable batches retain a result for every recorded tool call.
            const normalized = normalizeToolError(error);
            return this.errorResult(call.id, tool.name, normalized.code, normalized.message, startedAt, context, normalized.details);
        }
        if (toolValidation && !toolValidation.ok) {
            return this.errorResult(call.id, tool.name, "invalid_tool_input", formatValidationError(tool.name, toolValidation.issues, {
                maxOutputTokens: runtimeContext.maxOutputTokens,
                outputTruncated: runtimeContext.outputTruncated,
            }), startedAt, context, { issues: toolValidation.issues });
        }
        const todoGateMessage = context.planTodo?.blockingMessageFor(tool.name, tool.isReadOnly(executeInput));
        if (todoGateMessage) {
            return this.errorResult(call.id, tool.name, "tool_execution_failed", todoGateMessage, startedAt, context);
        }
        const permissionOperationId = call.id;
        await context.auditRecorder?.recordPermissionStarted?.({
            type: "permission_started",
            operationId: permissionOperationId,
            sessionId: context.sessionId,
            turnId: context.turnId,
            toolCallId: call.id,
            toolName: tool.name,
            mode: context.permissionContext.mode,
            createdAt: now(context).toISOString(),
        });
        let decision;
        try {
            decision = await this.permissionRuntime.decide(tool, executeInput, context, call.id);
            if (decision.type === "ask") {
                const permissionHookResult = await this.dispatchLifecycle("PermissionRequest", tool.name, call.id, executeInput, context, {
                    permissionSuggestions: decision.request.options,
                });
                this.eventEmitter?.({ type: "permission_requested", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
                const permissionRequestResult = findEffect(permissionHookResult.effects, "permission_request_result");
                if (permissionRequestResult?.result.behavior === "allow") {
                    decision = {
                        type: "allow",
                        reason: { type: "runtime", message: `PermissionRequest hook allowed ${tool.name}.` },
                        updatedInput: permissionRequestResult.result.updatedInput,
                    };
                }
                else if (permissionRequestResult?.result.behavior === "deny") {
                    decision = {
                        type: "deny",
                        reason: { type: "runtime", message: permissionRequestResult.result.message ?? `PermissionRequest hook denied ${tool.name}.` },
                        message: permissionRequestResult.result.message ?? `PermissionRequest hook denied ${tool.name}.`,
                    };
                }
            }
        }
        catch (error) {
            logCatch("warn", "tool.execution.ToolRuntime.execute.catch299", error, { sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
            try {
                await context.auditRecorder?.recordPermissionFailed?.({
                    type: "permission_failed",
                    operationId: permissionOperationId,
                    sessionId: context.sessionId,
                    turnId: context.turnId,
                    toolCallId: call.id,
                    toolName: tool.name,
                    mode: context.permissionContext.mode,
                    error: error instanceof Error ? error.message : String(error),
                    createdAt: now(context).toISOString(),
                });
            }
            catch (auditError) {
                logCatch("warn", "tool.execution.ToolRuntime.execute.catch312", auditError, { sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
                throw new AggregateError([error, auditError], `Permission decision failed and its audit could not be recorded for ${tool.name}.`);
            }
            throw error;
        }
        await context.auditRecorder?.recordPermission({
            type: "permission",
            operationId: permissionOperationId,
            sessionId: context.sessionId,
            turnId: context.turnId,
            toolCallId: call.id,
            toolName: tool.name,
            mode: context.permissionContext.mode,
            decision: decision.type,
            reason: decision.reason,
            createdAt: now(context).toISOString(),
        });
        if (decision.type === "deny") {
            await this.dispatchLifecycle("PermissionDenied", tool.name, call.id, executeInput, context, {
                reason: decision.message,
            });
            this.eventEmitter?.({ type: "permission_denied", sessionId: context.sessionId, turnId: context.turnId, toolName: tool.name, reason: decision.message });
            const code = decision.reason.type === "runtime" && decision.reason.message.includes("prompt") ?
                "permission_required" :
                "permission_denied";
            return this.errorResult(call.id, tool.name, code, decision.message, startedAt, context);
        }
        if (decision.type === "cancel") {
            return this.errorResult(call.id, tool.name, "permission_cancelled", decision.message, startedAt, context);
        }
        if (decision.type === "ask") {
            return this.errorResult(call.id, tool.name, "permission_required", `Permission is required to run ${tool.name}.`, startedAt, context, { request: decision.request });
        }
        executeInput = decision.updatedInput ?? executeInput;
        const baseContext = {
            ...context,
            currentToolCallId: call.id,
            currentPermissionDecision: decision,
        };
        const executeContext = baseContext.progress
            ? {
                ...baseContext,
                progress: (event) => baseContext.progress({
                    ...event,
                    toolCallId: event.toolCallId || call.id,
                    toolName: event.toolName || tool.name,
                }),
            }
            : baseContext;
        const fileUpdateNotifier = this.createFileUpdateNotifier(executeContext);
        if (fileUpdateNotifier) {
            executeContext.fileUpdateNotifier = fileUpdateNotifier;
        }
        if (context.abortSignal?.aborted) {
            return this.errorResult(call.id, tool.name, "tool_aborted", "Tool execution was aborted.", startedAt, context);
        }
        let executedResult;
        const current = RuntimeObservation.current();
        const captured = this.observation;
        const compatible = !captured || !current || ["projectId", "workspaceId", "actorId"]
            .every(key => captured.correlation[key] === current.correlation[key]);
        const session = captured?.correlation.sessionId;
        const sameSession = session === undefined || session === "$project" || session === current?.correlation.sessionId;
        const root = current && compatible && sameSession ? current : captured;
        const fields = { sessionId: context.sessionId, turnId: context.turnId,
            operationId: randomUUID(), parentOperationId: root?.correlation.operationId, logicalCallId: call.id };
        const observation = root?.child(fields);
        const recordExecution = (phase) => observation?.record("lifecycle", "tool.execution", {
            toolName: tool.name, toolCallId: call.id, entityChange: {
                entity: { type: "tool.execution", id: JSON.stringify([context.sessionId, context.turnId, call.id]), owner: "ToolRuntime", scope: context.sessionId },
                action: "execute", phase,
            },
        });
        recordExecution("started");
        try {
            const output = await (observation ? observation.run(() => tool.execute(executeInput, executeContext))
                : tool.execute(executeInput, executeContext));
            recordExecution("confirmed");
            executedResult = {
                type: "success", toolCallId: call.id, toolName: tool.name,
                content: output.content, supplementalMessages: output.supplementalMessages,
                data: output.data, metadata: output.metadata, startedAt, completedAt: now(context).toISOString(),
            };
            const maxResultBytes = tool.maxResultBytes ?? context.maxResultBytes;
            const previewLimit = applyResultSizeLimit(output.content, maxResultBytes);
            const completedAt = now(context).toISOString();
            const postToolLifecycle = await this.dispatchLifecycle("PostToolUse", tool.name, call.id, executeInput, context, { toolResponse: output.data ?? output.content });
            this.eventEmitter?.({ type: "post_tool_execute", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name, success: true });
            const result = {
                type: "success",
                toolCallId: call.id,
                toolName: tool.name,
                content: output.content,
                supplementalMessages: output.supplementalMessages,
                data: output.data,
                metadata: mergeMetadata(output.metadata, mergeMetadata(previewLimit.metadata ? { previewLimit: previewLimit.metadata } : undefined, lifecycleMetadata(postToolLifecycle))),
                startedAt,
                completedAt,
            };
            if (!tool.isReadOnly(executeInput) && tool.name !== "todo_write") {
                await context.planTodo?.markToolProgressChanged(tool.name, { turnId: context.turnId });
            }
            await this.recordToolAudit(result, context, startedAtDate);
            return result;
        }
        catch (error) {
            logCatch("warn", "tool.execution.ToolRuntime.execute.catch427", error, { sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name });
            if (executedResult) {
                this.recordResultDiagnostic(executedResult, "post_execution_failed", error);
                await this.recordToolAudit(executedResult, context, startedAtDate);
                return executedResult;
            }
            const normalized = normalizeToolError(error);
            recordExecution(normalized.code === "result_unknown" ? "result_unknown" : "failed");
            await this.dispatchLifecycle("PostToolUseFailure", tool.name, call.id, executeInput, context, {
                error: normalized.message,
                isInterrupt: normalized.code === "tool_aborted",
            });
            this.eventEmitter?.({ type: "post_tool_execute", sessionId: context.sessionId, turnId: context.turnId, toolCallId: call.id, toolName: tool.name, success: false });
            const details = normalized.code === "result_unknown"
                ? { ...normalized.details, toolCallId: call.id, sessionId: context.sessionId, turnId: context.turnId }
                : normalized.details;
            const result = this.createErrorResult(call.id, tool.name, normalized.code, normalized.message, startedAt, context, details);
            await this.recordToolAudit(result, context, startedAtDate);
            return result;
        }
    }
    async errorResult(toolCallId, toolName, code, message, startedAt, context, details) {
        const startedAtDate = new Date(startedAt);
        const result = this.createErrorResult(toolCallId, toolName, code, message, startedAt, context, details);
        await this.recordToolAudit(result, context, startedAtDate);
        return result;
    }
    createErrorResult(toolCallId, toolName, code, message, startedAt, context, details) {
        return createToolErrorResult({ toolCallId, toolName, code, message, startedAt, context, details });
    }
    async recordToolAudit(result, context, startedAt) {
        try {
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
        catch (error) {
            logCatch("warn", "tool.execution.ToolRuntime.recordToolAudit.catch488", error, { sessionId: context.sessionId, turnId: context.turnId });
            this.recordResultDiagnostic(result, "tool_audit_failed", error);
        }
    }
    recordResultDiagnostic(result, code, error) {
        const diagnostics = Array.isArray(result.metadata?.runtimeDiagnostics) ? result.metadata.runtimeDiagnostics : [];
        result.metadata = { ...result.metadata, runtimeDiagnostics: [...diagnostics,
                { code, error: error instanceof Error ? error.message : String(error) }] };
    }
    async dispatchLifecycle(event, toolName, toolCallId, toolInput, context, extraPayload = {}) {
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
            execution: context.execution,
        }) ?? {
            effects: [],
            messages: [],
            events: [],
            blockingErrors: [],
            nonBlockingErrors: [],
        };
    }
    /**
     * File updates are post-commit observations. They reuse the existing
     * integration notifier rather than inferring a path from a tool name or
     * input, and cannot change an already-committed tool result.
     */
    createFileUpdateNotifier(context) {
        if (!this.lifecycle && !context.fileUpdateNotifier)
            return undefined;
        if (context.fileUpdateNotifier && this.fileChangedNotifiers.has(context.fileUpdateNotifier)) {
            return context.fileUpdateNotifier;
        }
        const upstream = context.fileUpdateNotifier;
        const observe = async (phase, update) => {
            try {
                await upstream?.[phase]?.(update);
            }
            catch (error) {
                logCatch("warn", "tool.file_update_notifier.failed", error, { sessionId: context.sessionId, turnId: context.turnId, phase });
                try {
                    this.reportFileChangedObservation(context, "file_update_notifier_failed", error instanceof Error ? error.message : String(error), update, update.previousContent === null ? "create" : "update");
                }
                catch (diagnosticError) {
                    logCatch("warn", "tool.file_update_notifier.diagnostic_failed", diagnosticError);
                }
            }
        };
        const notifier = {
            didChange: async (update) => {
                await observe("didChange", update);
            },
            didSave: async (update) => {
                await observe("didSave", update);
                await this.dispatchFileChanged(update, context);
            },
        };
        this.fileChangedNotifiers.add(notifier);
        return notifier;
    }
    async dispatchFileChanged(update, context) {
        if (!this.lifecycle)
            return;
        const changeKind = update.previousContent === null ? "create" : "update";
        try {
            const result = await this.lifecycle.dispatch({
                event: "FileChanged",
                baseInput: {
                    sessionId: context.sessionId,
                    transcriptPath: "",
                    cwd: context.cwd,
                    permissionMode: context.permissionMode,
                },
                matchQuery: update.absolutePath,
                payload: {
                    absolutePath: update.absolutePath,
                    relativePath: update.relativePath,
                    changeKind,
                },
                signal: context.abortSignal,
                env: context.env,
            });
            const block = findEffect(result.effects, "block");
            if (block) {
                this.reportFileChangedObservation(context, "file_changed_hook_blocked", block.reason, update, changeKind);
            }
            for (const error of [...result.blockingErrors, ...result.nonBlockingErrors]) {
                this.reportFileChangedObservation(context, "file_changed_hook_error", error.message, update, changeKind, error.hookName);
            }
        }
        catch (error) {
            logCatch("warn", "tool.execution.ToolRuntime.dispatchFileChanged.catch594", error, { sessionId: context.sessionId, turnId: context.turnId });
            this.reportFileChangedObservation(context, "file_changed_hook_error", error instanceof Error ? error.message : String(error), update, changeKind);
        }
    }
    reportFileChangedObservation(context, code, message, update, changeKind, hookName) {
        this.eventEmitter?.({
            type: "warning",
            sessionId: context.sessionId,
            turnId: context.turnId,
            code,
            message,
            metadata: {
                absolutePath: update.absolutePath,
                relativePath: update.relativePath,
                changeKind,
                ...(hookName ? { hookName } : {}),
            },
        });
    }
}
/** Build the canonical model-visible error projection for every tool port. */
export function createToolErrorResult(input) {
    const recovery = buildToolErrorRecovery({
        code: input.code,
        toolName: input.toolName,
        message: input.message,
        cwd: input.context.cwd,
        permissionMode: input.context.permissionMode,
        details: input.details,
    });
    return {
        type: "error",
        toolCallId: input.toolCallId,
        toolName: input.toolName,
        error: toolError(input.code, input.message, input.details),
        content: [{ type: "text", text: formatToolErrorContent(recovery.message, input.details) }],
        metadata: {
            recovery: recovery.advice,
        },
        startedAt: input.startedAt,
        completedAt: now(input.context).toISOString(),
    };
}
function withPlanDirectoryWorkspaceRoot(context) {
    const planDirectoryPath = context.permissionContext.planDirectoryPath;
    if (context.permissionContext.mode !== "plan" || !planDirectoryPath)
        return context;
    const resolvedPlanDirectory = resolve(planDirectoryPath);
    const roots = context.permissionContext.additionalWorkingDirectories;
    if (roots.some((root) => resolve(root) === resolvedPlanDirectory))
        return context;
    return {
        ...context,
        permissionContext: {
            ...context.permissionContext,
            additionalWorkingDirectories: [...roots, resolvedPlanDirectory],
        },
    };
}
function formatToolErrorContent(recoveryMessage, details) {
    const rawDetails = formatRawToolErrorDetails(details);
    return rawDetails ? `${recoveryMessage}\n\n${rawDetails}` : recoveryMessage;
}
function formatRawToolErrorDetails(details) {
    if (!details) {
        return undefined;
    }
    const lines = [];
    const command = readStringDetail(details, "command");
    const exitCode = details.exitCode;
    const timedOut = details.timedOut;
    const durationMs = details.durationMs;
    if (command || exitCode !== undefined || timedOut !== undefined || durationMs !== undefined) {
        lines.push("Raw tool details:");
        if (command)
            lines.push(`- command: ${command}`);
        if (exitCode !== undefined)
            lines.push(`- exit_code: ${String(exitCode)}`);
        if (timedOut !== undefined)
            lines.push(`- timed_out: ${String(timedOut)}`);
        if (durationMs !== undefined)
            lines.push(`- duration_ms: ${String(durationMs)}`);
    }
    const diagnostic = readStringDetail(details, "diagnostic");
    if (diagnostic) {
        lines.push("", "Diagnostic:", diagnostic.trimEnd());
    }
    appendRawStream(lines, "stdout", readStringDetail(details, "stdout"));
    appendRawStream(lines, "stderr", readStringDetail(details, "stderr"));
    return lines.length > 0 ? lines.join("\n") : undefined;
}
function appendRawStream(lines, label, value) {
    if (!value || value.length === 0) {
        return;
    }
    lines.push("", `${label}:`, value.trimEnd());
}
function readStringDetail(details, key) {
    const value = details[key];
    return typeof value === "string" ? value : undefined;
}
function getPlanModeViolation(toolName, input, context) {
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
    if (toolName === "write_file" || toolName === "edit_file") {
        const filePath = readStringProperty(input, "file_path") ?? readStringProperty(input, "filePath");
        if (!isPlanMarkdownPath(filePath, context)) {
            return buildPlanModeViolationMessage(toolName);
        }
    }
    return undefined;
}
function readStringProperty(input, key) {
    if (!isRecord(input)) {
        return undefined;
    }
    const value = input[key];
    return typeof value === "string" ? value : undefined;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isPlanMarkdownPath(filePath, context) {
    if (!filePath || !context.planDirectory?.path) {
        return false;
    }
    const absolute = resolve(isAbsolute(filePath) ? filePath : resolve(context.cwd, filePath));
    if (!absolute.toLowerCase().endsWith(".md")) {
        return false;
    }
    const relativeToPlanDir = relative(context.planDirectory.path, absolute);
    return (relativeToPlanDir !== ""
        && !isAbsolute(relativeToPlanDir)
        && !relativeToPlanDir.startsWith("..")
        && !relativeToPlanDir.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`));
}
function findEffect(effects, type) {
    return effects.find((effect) => effect.type === type);
}
function lifecycleMetadata(result) {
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
function now(context) {
    return context.now?.() ?? new Date();
}
function mergeMetadata(first, second) {
    if (!first && !second) {
        return undefined;
    }
    return {
        ...(first ?? {}),
        ...(second ?? {}),
    };
}
