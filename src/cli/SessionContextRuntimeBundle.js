import { logCaughtError } from "../composition/catchLogging.js";
import { AutoCompactionPolicy, CompactionEngine, ContextOverflowRecovery, DEFAULT_PROTECTED_TOOL_RESULT_NAMES, DefaultContextRuntime, InstructionDiscovery, MicroCompactionEngine, PromptCacheCoordinator, PromptContributionRegistry, SnipEngine, TokenBudgetManager, ToolResultBudget, createNativeCompactionPort, registerExtensionPromptContributions, } from "../context/index.js";
import { createCompactionModelInvokerAdapter } from "../agent/modules/llm/compactionModelInvokerAdapter.js";
import { createSessionCompactionModelBinding } from "../agent/session/SessionCompactionModelBinding.js";
import { createSessionMemoryModelCall } from "../agent/session/SessionMemoryModelBinding.js";
/**
 * Native session-context composition.
 *
 * The project owns model routing, memory, instruction storage and spill I/O.
 * The Agent scope owns only the prompt-contribution registrations created from
 * the frozen extension generation returned here.
 */
export class SessionContextRuntimeBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    compose() {
        let automaticTrigger;
        const toolResultBudget = new ToolResultBudget({
            toolResultsDir: this.options.toolResultsDir,
            artifactStorage: this.options.toolResultArtifactStorage,
            spillPort: this.options.toolResultSpill,
        });
        const tokenBudget = new TokenBudgetManager();
        const binding = this.options.compactionModelBinding ?? createSessionCompactionModelBinding();
        const compactionEngine = new CompactionEngine({
            model: createCompactionModelInvokerAdapter(binding.resolveModelPort, binding.consumeAccounting),
            tokenBudget,
            tokenAccounting: this.options.tokenAccounting,
            lifecycle: {
                dispatch: async (input) => {
                    await this.options.lifecycle.dispatch({
                        event: input.event,
                        baseInput: {
                            sessionId: this.options.sessionKey,
                            transcriptPath: "",
                            cwd: this.options.projectRoot,
                            permissionMode: "default",
                        },
                        payload: input.payload,
                        matchQuery: input.event,
                    });
                },
            },
            provider: this.options.modelProvider,
            model_: this.options.modelName,
            protectedToolNames: DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
            now: this.options.now,
            eventEmitter: this.options.eventEmitter,
            ...(this.options.testOnAutomaticCompactionTrigger
                ? {
                    onPreCompact: ({ trigger, messages, preTokens }) => {
                        if (trigger !== "auto" || !automaticTrigger?.fullSummaryStarted)
                            return;
                        automaticTrigger.summaryMessages = messages;
                        automaticTrigger.summaryPreTokens = preTokens;
                        automaticTrigger.summaryLocalEstimateTokens = tokenBudget.estimateMessagesTokens(messages);
                        automaticTrigger.summaryAccountingEstimateTokens = this.options.tokenAccounting.estimateMessages(messages);
                    },
                }
                : {}),
        });
        const autoCompactionPolicy = new AutoCompactionPolicy({ tokenBudget });
        const microCompaction = new MicroCompactionEngine({
            protectedToolNames: DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
        });
        const snipEngine = new SnipEngine({
            protectedToolNames: DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
        });
        const overflowRecovery = new ContextOverflowRecovery();
        const selectedCompaction = this.options.compaction;
        const compaction = selectedCompaction ? {
            ...selectedCompaction,
            ...(selectedCompaction.summary ? { summary: compactionEngine } : {}),
            // A project-owned closure cannot be rebound to this session's selected model.
            autoCompact: selectedCompaction.autoCompact && !(selectedCompaction.budget && selectedCompaction.policy) ? async () => {
                throw Object.assign(new Error("Project compaction autoCompact requires a session-bound provider"), {
                    code: "COMPACTION_SESSION_BINDING_UNAVAILABLE",
                });
            } : undefined,
        } : createNativeCompactionPort({
            tokenBudget,
            autoCompactionPolicy,
            compactionEngine,
            microCompaction,
            snipEngine,
            overflowRecovery,
            onAutomaticTrigger: (observation) => {
                automaticTrigger = observation;
                this.options.testOnAutomaticCompactionTrigger?.(observation);
            },
        });
        const instructionDiscovery = new InstructionDiscovery(this.options.projectRoot, this.options.projectRoot, this.options.pilotHome, this.options.instructionStorage);
        const promptContributions = new PromptContributionRegistry({
            name: `agent:${this.options.sessionKey}`,
        });
        const promptCacheCoordinator = this.options.promptCacheCoordinator ?? new PromptCacheCoordinator();
        try {
            registerExtensionPromptContributions(promptContributions, this.options.extension);
            return {
                context: new DefaultContextRuntime({
                    extension: this.options.extension,
                    includeExtensionsWithCustomSystemPrompt: this.options.includeExtensionsWithCustomSystemPrompt,
                    promptContributions,
                    promptCacheCoordinator,
                    runtimeContextSurface: this.options.runtimeContextSurface,
                    projectRoot: this.options.projectRoot,
                    memoryResolver: this.options.memoryResolver,
                    ...(this.options.memoryResolver && this.options.memoryModelBinding
                        ? { memoryModelCall: createSessionMemoryModelCall(this.options.memoryModelBinding) }
                        : {}),
                    memoryRetrievalTimeoutMs: this.options.memoryRetrievalTimeoutMs,
                    instructionDiscovery,
                    toolResultBudget,
                    compaction,
                    tokenBudget,
                    compactionEngine,
                    autoCompactionPolicy,
                    microCompaction,
                    snipEngine,
                    overflowRecovery,
                    maxContextTokens: this.options.maxContextTokens,
                    now: this.options.now,
                }),
                hydrateToolResultReferences: (messages) => toolResultBudget.hydrateReferences(messages),
                promptContributions: { registry: promptContributions, owned: true },
            };
        }
        catch (error) {
            logCaughtError("cli/SessionContextRuntimeBundle.SessionContextRuntimeBundle.compose:193", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
            promptContributions.dispose();
            throw error;
        }
    }
}
