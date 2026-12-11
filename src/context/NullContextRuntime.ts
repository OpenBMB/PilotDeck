import type { AgentContextRuntime, AgentContextPrepareInput, AgentPreparedContext } from "./ContextRuntime.js";

export class NullContextRuntime implements AgentContextRuntime {
  constructor(_options: { maxMessages?: number } = {}) {}

  async prepareForModel(input: AgentContextPrepareInput): Promise<AgentPreparedContext> {
    return {
      messages: input.messages,
      systemPromptParts: [],
      tools: input.tools,
      boundaries: [],
      diagnostics: [
        {
          code: "context_budget_not_enforced",
          severity: "info",
          message: "Token-level context budget is not enforced in the null context runtime.",
        },
      ],
    };
  }
}
