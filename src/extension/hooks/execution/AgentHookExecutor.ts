import type { PilotDeckHookInput } from "../protocol/input.js";
import { logCaughtError } from "../../../composition/catchLogging.js";
import type { PilotDeckHookCommand } from "../protocol/settings.js";
import { parseHookOutput } from "./parseHookOutput.js";
import type { CommandHookExecutionResult } from "./CommandHookExecutor.js";

export type AgentHookRunner = (input: {
  prompt: string;
  model?: string;
  hookInput: PilotDeckHookInput;
  signal?: AbortSignal;
}) => Promise<string>;

export class AgentHookExecutor {
  constructor(private readonly runner?: AgentHookRunner) {}

  async execute(options: {
    hook: Extract<PilotDeckHookCommand, { type: "agent" }>;
    hookInput: PilotDeckHookInput;
    signal?: AbortSignal;
  }): Promise<CommandHookExecutionResult> {
    if (!this.runner) {
      return {
        stdout: "",
        stderr: "Agent hook runner is not configured.",
        outcome: "non_blocking_error",
        output: { type: "sync" },
      };
    }

    try {
      const stdout = await this.runner({
        prompt: options.hook.prompt.replace("$ARGUMENTS", JSON.stringify(options.hookInput)),
        model: options.hook.model,
        hookInput: options.hookInput,
        signal: options.signal,
      });
      return {
        stdout,
        stderr: "",
        exitCode: 0,
        outcome: "success",
        output: parseHookOutput(stdout),
      };
    } catch (error) {
      logCaughtError("hook.agent.execute", error, () => options.signal?.aborted ? "debug" : "warn", { sessionId: options.hookInput.sessionId });
      return {
        stdout: "",
        stderr: error instanceof Error ? error.message : String(error),
        outcome: "non_blocking_error",
        output: { type: "sync" },
      };
    }
  }
}
