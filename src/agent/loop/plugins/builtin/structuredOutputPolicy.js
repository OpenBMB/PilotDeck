import { createStructuredOutputCompletedStatus } from "../../../status/agentLoopStatus.js";
/** 业务调用方显式选择的完成策略；Loop 不认识具体结构化输出工具。 */
export function createStructuredOutputPolicy(env) {
    return { hooks: {
            async *afterToolCommit(frame) {
                if (!env.config.stopOnStructuredOutput || frame.structuredOutput === undefined)
                    return {};
                const termination = { type: "success", stopReason: "completed", includeStructuredOutput: true, completedAt: env.now().toISOString() };
                yield { type: "status", status: createStructuredOutputCompletedStatus() };
                return { decision: { type: "stop", reason: "Structured output completed", error: false, termination } };
            },
        } };
}
