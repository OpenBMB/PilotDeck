import { logCaughtError } from "../../../composition/catchLogging.js";
import { parseHookOutput } from "./parseHookOutput.js";
export class AgentHookExecutor {
    runner;
    constructor(runner) {
        this.runner = runner;
    }
    async execute(options) {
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
        }
        catch (error) {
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
