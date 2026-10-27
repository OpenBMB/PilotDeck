import { ASK_MODE_DESCRIPTION_SUFFIX, isAskModeAllowedTool } from "../../tool/askModeConstraints.js";
import { buildAskModeAgentToolSchema } from "../../tool/builtin/agent.js";
import { requiresPromptCapability } from "../../tool/userInteractionConstraints.js";
import { finalizePlanRequestContext, planRequestAddendum } from "../../plan-todo/runtime/planRequestPolicy.js";
export function createDefaultRequestPolicy(config, services) {
    return {
        async prepare(input, policy) {
            // 每次请求边界刷新，单个工具批次继续使用同一目录。
            await services.tools.refresh?.();
            const canPrompt = policy?.canPrompt ?? config.permissionContext.canPrompt;
            const canElicit = policy?.canElicit === true && services.interaction.elicitationAvailable === true;
            let definitions = services.tools.list().filter(tool => canPrompt
                || !requiresPromptCapability(tool, {})
                || (canElicit && tool.name === "ask_user_question"));
            if (policy?.allowPlanModeTools !== true) {
                definitions = definitions.filter(tool => tool.name !== "enter_plan_mode" && tool.name !== "exit_plan_mode");
            }
            return {
                ...input,
                tools: config.runMode === "ask" ? filterAskModeTools(definitions) : definitions.map(toolToCanonicalSchema),
                appendSystemPrompt: joinSystemPromptAddenda(input.appendSystemPrompt, ...planRequestAddendum(input, config.planModeInstructions, services.planMode.planTodoManager)),
            };
        },
        finalize: finalizeDefaultRequestContext,
    };
}
/** ask 模式只展示允许的工具，并替换子代理 schema、补充各工具的模式约束说明。 */
function filterAskModeTools(tools) {
    const agentOverride = buildAskModeAgentToolSchema();
    return tools
        .filter(isAskModeAllowedTool)
        .map((tool) => {
        if (tool.name === "agent") {
            return { ...toolToCanonicalSchema(tool), description: agentOverride.description, inputSchema: agentOverride.inputSchema };
        }
        const suffix = ASK_MODE_DESCRIPTION_SUFFIX[tool.name];
        const schema = toolToCanonicalSchema(tool);
        return suffix ? { ...schema, description: schema.description + suffix } : schema;
    });
}
function toolToCanonicalSchema(tool) {
    return {
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
    };
}
/** Combine the SDK session addendum with the existing turn-local addendum. */
function joinSystemPromptAddenda(...values) {
    const parts = values.filter((value) => typeof value === "string" && value.trim().length > 0);
    return parts.length > 0 ? parts.join("\n\n") : undefined;
}
/** 宿主预算重放消费已准备的工具/提示词快照，只补同一套请求尾部策略。 */
export const finalizeDefaultRequestContext = finalizePlanRequestContext;
