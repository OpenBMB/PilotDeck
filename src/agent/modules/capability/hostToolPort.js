import { assertPilotDeckToolContextOptions, assertPilotDeckToolResult, assertPilotDeckToolResults, createToolErrorResult, isPilotDeckToolErrorCode, } from "../../../tool/index.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
/**
 * Compose permission authorization separately from capability execution.
 * The wrapped ToolPort remains responsible only for executing authorized
 * calls. Authorization never re-groups calls: this preserves an advertised
 * execute_batch boundary and leaves scheduling to the execution provider.
 */
export function createPermissionAwareToolPort(port, options = {}) {
    if (!options.permission && !options.authorization)
        return port;
    const toolByName = (name) => port.list.call(port).find((tool) => tool.name === name);
    return {
        list: () => port.list.call(port),
        ...(port.refresh ? { refresh: () => port.refresh.call(port) } : {}),
        async executeAll(calls, context, execution) {
            assertPilotDeckToolContextOptions(context);
            const authorize = async (call) => {
                if (options.authorization) {
                    const outcome = await options.authorization.authorize(call, context);
                    return "call" in outcome ? outcome.call : outcome.result;
                }
                const tool = toolByName(call.name);
                if (!tool)
                    return call;
                const decision = await options.permission.decide(tool, call.input, context, call.id);
                if (decision.type !== "allow")
                    return permissionDecisionResult(call, decision, context);
                return { ...call, input: decision.updatedInput ?? call.input };
            };
            const slots = new Array(calls.length);
            const executeGroup = async (group, parallelize) => {
                const authorizeEntry = async ({ index, call }) => ({ index, outcome: await authorize(call) });
                const authorized = parallelize
                    ? await Promise.all(group.map(authorizeEntry))
                    : await group.reduce(async (previous, entry) => [...await previous, await authorizeEntry(entry)], Promise.resolve([]));
                const executable = authorized.flatMap(({ index, outcome }) => "type" in outcome ? [] : [{ index, call: outcome }]);
                for (const { index, outcome } of authorized) {
                    if ("type" in outcome) {
                        assertPilotDeckToolResult(outcome, calls[index]);
                        slots[index] = outcome;
                    }
                }
                if (executable.length === 0)
                    return;
                const results = await port.executeAll.call(port, executable.map(({ call }) => call), context, execution);
                assertPilotDeckToolResults(results, executable.map(({ call }) => call));
                for (const [resultIndex, { index }] of executable.entries())
                    slots[index] = results[resultIndex];
            };
            if (options.preserveBatch) {
                await executeGroup(calls.map((call, index) => ({ index, call })), false);
            }
            else {
                const parallel = [];
                const sequential = [];
                calls.forEach((call, index) => {
                    const tool = toolByName(call.name);
                    (tool?.isConcurrencySafe(call.input) ? parallel : sequential).push({ index, call });
                });
                await executeGroup(parallel, true);
                await executeGroup(sequential, false);
            }
            return slots;
        },
    };
}
/** Build a permission policy port without coupling it to tool execution. */
export function createPermissionToolAuthorizationPort(options) {
    const toolsByName = new Map((options.tools ?? []).map((tool) => [tool.name, tool]));
    return {
        async authorize(call, context) {
            const tool = options.findTool?.(call.name) ?? toolsByName.get(call.name);
            if (!tool)
                return { call };
            const decision = await options.permission.decide(tool, call.input, context, call.id);
            return decision.type === "allow"
                ? { call: { ...call, input: decision.updatedInput ?? call.input } }
                : { result: permissionDecisionResult(call, decision, context) };
        },
    };
}
/** ToolPort consumer backed by a host-owned capability module. */
export function createHostCapabilityToolPort(callModule, options = {}) {
    // Native callers may still supply a combined options bag. Keep that
    // compatibility path at the outer adapter; the raw host capability port
    // below has no permission dependency.
    if (options.permission) {
        const { permission, ...executionOptions } = options;
        return createPermissionAwareToolPort(createHostCapabilityToolPort(callModule, executionOptions), { tools: options.tools, authorization: createPermissionToolAuthorizationPort({ tools: options.tools, permission }) });
    }
    const uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
    let tools = [...(options.tools ?? [])];
    return {
        list: () => tools,
        ...(options.methods?.includes("list_tools")
            ? {
                async refresh() {
                    if (!options.deserializeTools) {
                        throw new Error("Host advertised list_tools without a sidecar tool descriptor decoder.");
                    }
                    const response = await callModule({
                        runId: options.binding?.runId ?? "sidecar-tool-catalog",
                        operationId: options.binding?.operationId ?? "sidecar-tool-catalog",
                        idempotencyKey: options.binding?.idempotencyKey,
                        requestId: `tool-catalog-${uuid()}`,
                        module: "capability",
                        payload: { operation: "list_tools" },
                    });
                    if (!response.ok) {
                        throw new Error(String(response.error?.message ?? response.code ?? "Host tool catalog refresh failed."));
                    }
                    tools = options.deserializeTools(response.payload?.tools);
                    return tools;
                },
            }
            : {}),
        async executeAll(calls, context, execution) {
            assertPilotDeckToolContextOptions(context);
            const toolsByName = new Map(tools.map((tool) => [tool.name, tool]));
            if (options.methods?.includes("execute_batch") && calls.length > 0) {
                const resultSlots = new Array(calls.length);
                let response;
                try {
                    response = await callModule({
                        runId: execution.runId,
                        operationId: execution.operationId ?? options.binding?.operationId ?? execution.turnId,
                        idempotencyKey: execution.idempotencyKey ?? options.binding?.idempotencyKey,
                        requestId: `tool-batch-${uuid()}`,
                        module: "capability",
                        abortSignal: execution.abortSignal,
                        payload: {
                            operation: "execute_batch",
                            calls: calls.map((call) => ({ name: call.name, arguments: call.input, toolCallId: call.id })),
                            context: serializeToolContext(context),
                            execution: serializeExecutionContext(execution),
                        },
                    });
                }
                catch (error) {
                    logLoopCatch("host-tool:batch-transport", error, transportCatchLogLevel(error, execution.abortSignal), execution);
                    if (isUnknownCapabilityError(error))
                        throw unknownCapabilityError(error);
                    if (moduleCallWasAborted(error) || execution.abortSignal?.aborted) {
                        options.onAbort?.("tool_cancelled");
                        throw new Error("Tool execution cancelled.");
                    }
                    return calls.map((call) => transportFailureResult(call, error));
                }
                const results = response.payload?.results;
                if (isResultUnknownCapabilityResponse(response)) {
                    throw resultUnknownCapabilityError(response);
                }
                if (!response.ok) {
                    for (const [index, call] of calls.entries())
                        resultSlots[index] = moduleFailureResult(call, response);
                    return resultSlots;
                }
                assertPilotDeckToolResults(results, calls);
                return results;
            }
            const resultSlots = new Array(calls.length);
            const concurrent = [];
            const sequential = [];
            for (let index = 0; index < calls.length; index++) {
                const call = calls[index];
                const tool = toolsByName.get(call.name);
                if (tool?.isConcurrencySafe(call.input))
                    concurrent.push({ index, call });
                else
                    sequential.push({ index, call });
            }
            const execute = async (call) => {
                if (execution.abortSignal?.aborted)
                    throw new Error("Tool execution cancelled.");
                let response;
                try {
                    response = await callModule({
                        runId: execution.runId,
                        operationId: execution.operationId ?? options.binding?.operationId ?? execution.turnId,
                        idempotencyKey: execution.idempotencyKey ?? options.binding?.idempotencyKey,
                        requestId: `tool-${uuid()}`,
                        module: "capability",
                        abortSignal: execution.abortSignal,
                        payload: {
                            operation: "execute",
                            name: call.name,
                            arguments: call.input,
                            toolCallId: call.id,
                            context: serializeToolContext(context),
                            execution: serializeExecutionContext(execution),
                        },
                    });
                }
                catch (error) {
                    logLoopCatch("host-tool:transport", error, transportCatchLogLevel(error, execution.abortSignal), execution);
                    if (isUnknownCapabilityError(error))
                        throw unknownCapabilityError(error);
                    if (moduleCallWasAborted(error) || execution.abortSignal?.aborted) {
                        options.onAbort?.("tool_cancelled");
                        throw new Error("Tool execution cancelled.");
                    }
                    return transportFailureResult(call, error);
                }
                if (execution.abortSignal?.aborted)
                    throw new Error("Tool execution cancelled.");
                const payload = response.payload;
                if (response.ok)
                    assertPilotDeckToolResult(payload, call);
                const responseError = response.error;
                const responseErrorCode = String(response.code ?? responseError?.code ?? "").toUpperCase();
                const responseErrorMessage = String(responseError?.message ?? "");
                if (!response.ok
                    && (["CANCELLED", "ABORTED", "TOOL_ABORTED"].includes(responseErrorCode)
                        || /\bcancel(?:led|lation)?\b/i.test(`${responseErrorCode} ${responseErrorMessage}`))) {
                    options.onAbort?.("tool_cancelled");
                    throw new Error("Tool execution cancelled.");
                }
                if (response.ok
                    && payload
                    && typeof payload === "object"
                    && payload.type === "error"
                    && payload.error
                    && typeof payload.error === "object"
                    && (["CANCELLED", "ABORTED", "TOOL_ABORTED"].includes(String(payload.error.code ?? "").toUpperCase())
                        || /\bcancel(?:led|lation)?\b/i.test(String(payload.error.message ?? "")))) {
                    options.onAbort?.("tool_cancelled");
                    throw new Error("Tool execution cancelled.");
                }
                if (isResultUnknownCapabilityResponse(response)) {
                    throw resultUnknownCapabilityError(response);
                }
                if (response.ok) {
                    return payload;
                }
                return moduleFailureResult(call, response);
            };
            const started = concurrent.map(async ({ index, call }) => {
                resultSlots[index] = await execute(call);
            });
            try {
                await Promise.all(started);
            }
            finally {
                await Promise.allSettled(started);
            }
            for (const { index, call } of sequential)
                resultSlots[index] = await execute(call);
            return resultSlots;
        },
    };
}
function isResultUnknownCapabilityResponse(response) {
    return response.ok === false && response.outcome === "result_unknown";
}
function isUnknownCapabilityError(error) {
    if (!error || typeof error !== "object")
        return false;
    const value = error;
    return value.outcome === "result_unknown" || value.code === "RESULT_UNKNOWN" || value.code === "AGENT_LOOP_RESULT_UNKNOWN";
}
function unknownCapabilityError(error) {
    return Object.assign(new Error(error instanceof Error ? error.message : "Host capability execution outcome is unknown.", { cause: error }), { code: "RESULT_UNKNOWN" });
}
function resultUnknownCapabilityError(response) {
    return Object.assign(new Error(String(response.error?.message ?? "Host capability execution outcome is unknown.")), { code: "RESULT_UNKNOWN" });
}
function permissionDecisionResult(call, decision, context) {
    const code = decision.type === "deny"
        ? decision.reason.type === "runtime" && decision.reason.message.includes("prompt")
            ? "permission_required"
            : "permission_denied"
        : decision.type === "cancel"
            ? "permission_cancelled"
            : "permission_required";
    const message = decision.type === "ask"
        ? `Permission is required to run ${call.name}.`
        : decision.message;
    return createToolErrorResult({
        toolCallId: call.id,
        toolName: call.name,
        code,
        message,
        ...(decision.type === "ask" ? { details: { request: decision.request } } : {}),
        startedAt: (context.now?.() ?? new Date()).toISOString(),
        context,
    });
}
function moduleFailureResult(call, response) {
    return {
        type: "error",
        toolCallId: call.id,
        toolName: call.name,
        error: {
            code: isPilotDeckToolErrorCode(response.code) ? response.code : "tool_execution_failed",
            message: String(response.error?.message ?? "Capability module failed."),
            ...(response.code || response.error ? {
                details: {
                    ...(response.code ? { moduleCode: response.code } : {}),
                    ...(response.error ? { moduleError: response.error } : {}),
                },
            } : {}),
        },
        content: [{ type: "text", text: String(response.error?.message ?? "Capability module failed.") }],
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
    };
}
function transportFailureResult(call, error) {
    const code = typeof error?.code === "string"
        ? error.code
        : "MODULE_TRANSPORT_UNAVAILABLE";
    const timeout = code === "MODULE_TIMEOUT";
    const message = error instanceof Error ? error.message : "Capability module transport failed.";
    return {
        type: "error",
        toolCallId: call.id,
        toolName: call.name,
        error: {
            code: timeout ? "tool_timeout" : "tool_execution_failed",
            message,
            details: {
                moduleCode: code,
                outcome: "result_unknown",
                retryability: "unsafe",
            },
        },
        content: [{ type: "text", text: message }],
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
    };
}
function transportCatchLogLevel(error, signal) {
    try {
        return signal?.aborted || moduleCallWasAborted(error) ? "debug" : "warn";
    }
    catch {
        // Diagnostic classification must not interrupt the original error handling.
        return "warn";
    }
}
function moduleCallWasAborted(error) {
    return error?.code === "MODULE_ABORTED";
}
function serializeToolContext(context) {
    return {
        sessionId: context.sessionId,
        turnId: context.turnId,
        cwd: context.cwd,
        permissionMode: context.permissionMode,
        permissionContext: context.permissionContext,
        runMode: context.runMode,
        currentToolCallId: context.currentToolCallId,
        maxResultBytes: context.maxResultBytes,
        ...(context.outputTruncated !== undefined ? { outputTruncated: context.outputTruncated } : {}),
    };
}
function serializeExecutionContext(execution) {
    return {
        runId: execution.runId,
        turnId: execution.turnId,
        operationId: execution.operationId,
        idempotencyKey: execution.idempotencyKey,
        operationDeadline: execution.operationDeadline,
    };
}
