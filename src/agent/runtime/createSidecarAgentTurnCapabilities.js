/** 默认 sidecar 能力装配：组合模型、工具、上下文与产品策略，不拥有循环状态。 */
import { withInvocationAccounting } from "../modules/llm/accountingModelInvokerPort.js";
import { createDefaultRequestPolicy } from "../request/DefaultRequestPolicy.js";
import { ToolContextBuilder } from "../tools/ToolContextBuilder.js";
import { NullContextRuntime } from "../../context/NullContextRuntime.js";
import { AGENT_TURN_CAPABILITIES, NOOP_CONTEXT, } from "../loop/AgentTurnCapabilities.js";
/** Build the sidecar consumer view without constructing or accepting a Router. */
export function createSidecarAgentTurnCapabilities(config, dependencies) {
    const context = dependencies.context ?? createNoopAgentTurnContextPort();
    const contextPreparation = Object.freeze({
        prepareForModel: (input) => context.prepareForModel(input),
    });
    const contextRecovery = context.recoverFromModelError
        ? Object.freeze({ recoverFromModelError: (input) => context.recoverFromModelError(input) })
        : undefined;
    const contextToolResults = context.applyToolResults
        ? Object.freeze({ applyToolResults: (input) => context.applyToolResults(input) })
        : undefined;
    const contextCapture = context.captureTurn
        ? Object.freeze({ captureTurn: (input) => context.captureTurn(input) })
        : undefined;
    const contextCompaction = context.tryAutoCompact
        ? Object.freeze({ tryAutoCompact: (input) => context.tryAutoCompact(input) })
        : undefined;
    const toolExecution = createToolExecutionPort(dependencies.ports.toolExecution, {
        auditRecorder: dependencies.auditRecorder,
        fileHistory: dependencies.fileHistory,
        fileUpdateNotifier: dependencies.fileUpdateNotifier,
    });
    const metadata = dependencies.ports.metadata ?? Object.freeze({});
    const interaction = Object.freeze({
        elicitation: dependencies.elicitation,
        elicitationAvailable: dependencies.elicitationAvailable ?? dependencies.elicitation !== undefined,
        userDialog: dependencies.userDialog,
    });
    const planMode = Object.freeze({
        planFileManager: dependencies.planFileManager,
        planTodoManager: dependencies.planTodoManager,
    });
    const subagent = Object.freeze({ oneShot: dependencies.oneShotSubagentPort });
    const legacyTools = Object.freeze({
        port: toolExecution,
        auditRecorder: dependencies.auditRecorder,
        elicitation: dependencies.elicitation,
        userDialog: dependencies.userDialog,
        fileHistory: dependencies.fileHistory,
        fileUpdateNotifier: dependencies.fileUpdateNotifier,
        planFileManager: dependencies.planFileManager,
        planTodoManager: dependencies.planTodoManager,
        goalManager: dependencies.goalManager,
        permission: dependencies.permission,
        oneShotSubagentPort: dependencies.oneShotSubagentPort,
    });
    const execution = withInvocationAccounting(dependencies.ports.model, dependencies.ports.budget?.estimateUsageCost?.bind(dependencies.ports.budget));
    return Object.freeze({
        [AGENT_TURN_CAPABILITIES]: true,
        model: Object.freeze({
            execution,
            materializePreparedRequest: dependencies.ports.materializePreparedRequest,
            metadata,
            budget: dependencies.ports.budget,
            auxiliary: dependencies.ports.auxiliary,
            invoker: execution,
            tokenAccounting: dependencies.ports.budget,
            getModelMaxContextTokens: metadata.getModelMaxContextTokens,
            getModelMaxOutputTokens: metadata.getModelMaxOutputTokens,
            getModelTokenLimits: metadata.getModelTokenLimits,
            getModelProtocol: metadata.getModelProtocol,
            getModelSupportsPromptCache: metadata.getModelSupportsPromptCache,
        }),
        toolExecution,
        requestPolicy: dependencies.requestPolicy ?? createDefaultRequestPolicy(config, { tools: toolExecution, interaction, planMode }),
        toolContext: dependencies.toolContext ?? new ToolContextBuilder(config, {
            planMode, interaction, subagent,
            auxiliary: dependencies.ports.auxiliary,
            goal: dependencies.goalManager,
            events: { emit: dependencies.eventEmitter },
            auditRecorder: dependencies.auditRecorder,
            fileHistory: dependencies.fileHistory,
            fileUpdateNotifier: dependencies.fileUpdateNotifier,
        }, () => dependencies.now?.() ?? new Date()),
        toolResultObserver: dependencies.toolResultObserver,
        toolAuthorization: dependencies.ports.toolAuthorization,
        permission: dependencies.permission,
        interaction,
        planMode,
        subagent,
        goal: dependencies.goalManager,
        contextPreparation,
        contextRecovery,
        contextToolResults,
        contextCapture,
        contextCompaction,
        context,
        tools: legacyTools,
        hooks: Object.freeze({ lifecycle: dependencies.lifecycle }),
        events: Object.freeze({ emit: dependencies.eventEmitter, drain: dependencies.drainEvents }),
        clock: Object.freeze({ now: dependencies.now, uuid: dependencies.uuid }),
    });
}
function createToolExecutionPort(port, extensions) {
    // Do not spread the injected port: implementations can keep methods on a
    // prototype or rely on `this`. The narrow frozen view preserves both cases.
    return Object.freeze({
        list: () => port.list.call(port),
        ...(port.refresh ? { refresh: () => port.refresh.call(port) } : {}),
        executeAll: (calls, context, execution) => port.executeAll.call(port, calls, context, execution),
        ...extensions,
    });
}
export function createAgentTurnContextPort(runtime) {
    return Object.freeze({
        prepareForModel: (input) => runtime.prepareForModel.call(runtime, input),
        ...(runtime.recoverFromModelError
            ? { recoverFromModelError: (input) => runtime.recoverFromModelError.call(runtime, input) }
            : {}),
        ...(runtime.applyToolResults
            ? { applyToolResults: (input) => runtime.applyToolResults.call(runtime, input) }
            : {}),
        ...(runtime.captureTurn
            ? { captureTurn: (input) => runtime.captureTurn.call(runtime, input) }
            : {}),
        ...(runtime.tryAutoCompact
            ? { tryAutoCompact: (input) => runtime.tryAutoCompact.call(runtime, input) }
            : {}),
    });
}
function createNoopAgentTurnContextPort() {
    // Keep the established fallback semantics in composition. AgentLoop sees
    // only the narrow port, while isolated kernels without a session context
    // still receive NullContextRuntime's tool-pair-safe max-message handling.
    const runtime = new NullContextRuntime();
    const port = {
        [NOOP_CONTEXT]: true,
        prepareForModel: (input) => runtime.prepareForModel(input),
    };
    return Object.freeze(port);
}
export function createLifecycleDispatchPort(runtime) {
    return Object.freeze({
        dispatch: (input) => runtime.dispatch.call(runtime, input),
    });
}
