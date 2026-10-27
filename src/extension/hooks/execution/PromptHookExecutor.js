import { logCaughtError } from "../../../composition/catchLogging.js";
import { parseHookOutput } from "./parseHookOutput.js";
export class PromptHookExecutor {
    evaluator;
    constructor(evaluator) {
        this.evaluator = evaluator;
    }
    async execute(options) {
        if (!this.evaluator) {
            return {
                stdout: "",
                stderr: "Prompt hook evaluator is not configured.",
                outcome: "non_blocking_error",
                output: { type: "sync" },
            };
        }
        try {
            const stdout = await this.evaluator({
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
            logCaughtError("hook.prompt.execute", error, () => options.signal?.aborted ? "debug" : "warn", { sessionId: options.hookInput.sessionId });
            return {
                stdout: "",
                stderr: error instanceof Error ? error.message : String(error),
                outcome: "non_blocking_error",
                output: { type: "sync" },
            };
        }
    }
}
