import { agentError } from "../../protocol/errors.js";
import { createToolErrorLoopStatus } from "../../status/agentLoopStatus.js";
import { ModelRecoveryState } from "./ModelRecoveryState.js";
import { stripTrailingErrorPair, TransientRecoveryPrompts } from "./modelRecoveryMessages.js";
import { logLoopCatch } from "../catchLogging.js";
export class ModelRecoveryContext {
    dependencies;
    state = new ModelRecoveryState();
    prompts;
    constructor(dependencies) {
        this.dependencies = dependencies;
        this.prompts = new TransientRecoveryPrompts(dependencies.uuid);
    }
    get config() { return this.dependencies.config; }
    get modelState() { return this.dependencies.modelState; }
    get requests() { return this.dependencies.requests; }
    get contextCompaction() { return this.dependencies.contextCompaction; }
    get lifecycle() { return this.dependencies.lifecycle; }
    get eventPump() { return this.dependencies.eventPump; }
    get now() { return this.dependencies.now; }
    get emitStatus() { return this.dependencies.emitStatus; }
    appendPrompt(messages, prompt, purpose) {
        messages.push(this.prompts.create(prompt, purpose));
        return messages;
    }
    consumePrompts(messages) { return this.prompts.consume(messages); }
    termination(options) {
        return { ...options, completedAt: this.now().toISOString() };
    }
    missingToolResultRecoveryContext() {
        return { cwd: this.config.cwd, permissionMode: this.config.permissionMode };
    }
    async tryReactiveRecover(input, error, messages, hasAttemptedCompact) {
        try {
            return await this.dependencies.contextRecovery?.recoverFromModelError({
                sessionId: input.turn.sessionId, turnId: input.turn.turnId, error, messages, hasAttemptedCompact,
            });
        }
        catch (error) {
            logLoopCatch("agent-loop:context-recovery-probe", error, "info", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
            // 恢复探测失败沿用不可恢复分支；压缩持久化失败不在这里处理。
            return undefined;
        }
    }
    /** 应用外部大文件策略的决策；策略自身仍拥有其修复次数和工具知识。 */
    async *applyRepairDecision(input, messages, finalMessage, decision, recommendedMaxOutputTokens, options = {}) {
        if (decision.type === "stop") {
            const error = agentError("agent_tool_error_loop", decision.reason);
            const termination = this.termination({ type: "error", stopReason: "tool_error", finalMessage, includeStructuredOutput: true, errors: [error] });
            yield await this.emitStatus(createToolErrorLoopStatus({ error }));
            return { type: "stop", messages, finalMessage, termination, captureErrored: true, failure: error };
        }
        if (options.stripCurrentAssistant !== false) {
            if (decision.strip === "error_pair")
                messages = stripTrailingErrorPair(messages);
            else if (decision.strip === "assistant" && messages.at(-1)?.role === "assistant")
                messages = messages.slice(0, -1);
        }
        this.appendPrompt(messages, decision.prompt, decision.purpose);
        if (this.modelState.currentMaxOutputTokens(this.config.provider, this.config.model) === undefined
            || this.modelState.currentMaxOutputTokens(this.config.provider, this.config.model) < recommendedMaxOutputTokens) {
            this.modelState.updateTokenCaps(this.config.provider, this.config.model, { sessionMaxOutputTokens: recommendedMaxOutputTokens });
        }
        yield { type: "turn_continued", sessionId: input.turn.sessionId, turnId: input.turn.turnId, reason: "model_error" };
        return { type: "retry", messages, finalMessage };
    }
}
