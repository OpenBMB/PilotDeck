/** 请求产品策略：组合工具视图与计划提示；状态仍由注入的宿主模块持有。 */
import type { CanonicalToolSchema } from "../../model/index.js";
import { ASK_MODE_DESCRIPTION_SUFFIX, isAskModeAllowedTool } from "../../tool/askModeConstraints.js";
import { buildAskModeAgentToolSchema } from "../../tool/builtin/agent.js";
import type { PilotDeckToolDefinition } from "../../tool/index.js";
import { requiresPromptCapability } from "../../tool/userInteractionConstraints.js";
import type { ToolPort } from "../modules/protocol.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import type { InteractionPort, PlanModePort } from "../loop/AgentTurnCapabilities.js";
import type { RequestPolicyPort } from "../loop/RequestPolicyPort.js";
import { finalizePlanRequestContext, planRequestAddendum } from "../../plan-todo/runtime/planRequestPolicy.js";

export function createDefaultRequestPolicy(
  config: AgentRuntimeConfig,
  services: {
    tools: Pick<ToolPort, "list" | "refresh">;
    interaction: Pick<InteractionPort, "elicitationAvailable">;
    planMode: Pick<PlanModePort, "planTodoManager">;
  },
): RequestPolicyPort {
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
        appendSystemPrompt: joinSystemPromptAddenda(
          input.appendSystemPrompt,
          ...planRequestAddendum(input, config.planModeInstructions, services.planMode.planTodoManager),
        ),
      };
    },
    finalize: finalizeDefaultRequestContext,
  };
}

/** ask 模式只展示允许的工具，并替换子代理 schema、补充各工具的模式约束说明。 */
function filterAskModeTools(tools: PilotDeckToolDefinition[]): CanonicalToolSchema[] {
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

function toolToCanonicalSchema(tool: PilotDeckToolDefinition): CanonicalToolSchema {
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  };
}

/** Combine the SDK session addendum with the existing turn-local addendum. */
function joinSystemPromptAddenda(...values: Array<string | undefined>): string | undefined {
  const parts = values.filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  return parts.length > 0 ? parts.join("\n\n") : undefined;
}

/** 宿主预算重放消费已准备的工具/提示词快照，只补同一套请求尾部策略。 */
export const finalizeDefaultRequestContext: RequestPolicyPort["finalize"] = finalizePlanRequestContext;
