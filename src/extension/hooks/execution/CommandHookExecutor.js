import { logCaughtError } from "../../../composition/catchLogging.js";
import { parseHookOutput } from "./parseHookOutput.js";
import { createNodeShellPort } from "../../../tool/execution-world/ShellPort.js";
export const PILOTDECK_HOOK_TIMEOUT_MS = 10 * 60 * 1000;
export const PILOTDECK_SESSION_END_HOOK_TIMEOUT_MS = 1500;
export class CommandHookExecutor {
    shell;
    sessionCwd;
    constructor(shell = createNodeShellPort(), sessionCwd) {
        this.shell = shell;
        this.sessionCwd = sessionCwd;
    }
    async execute(options) {
        const timeoutMs = options.timeoutMs ?? PILOTDECK_HOOK_TIMEOUT_MS;
        try {
            const result = await this.shell.execute({
                command: options.hook.command,
                cwd: this.sessionCwd ?? options.cwd,
                env: options.env,
                signal: options.signal,
                timeoutMs,
                stdin: JSON.stringify(options.hookInput),
            });
            const exitCode = result.exitCode ?? undefined;
            const cancelled = options.signal?.aborted === true;
            const outcome = cancelled
                ? "cancelled"
                : result.timedOut
                    ? "timeout"
                    : exitCode === 0
                        ? "success"
                        : exitCode === 2
                            ? "blocking"
                            : "non_blocking_error";
            return {
                stdout: result.stdout,
                stderr: result.stderr,
                ...(exitCode !== undefined ? { exitCode } : {}),
                outcome,
                output: parseHookOutput(result.stdout),
            };
        }
        catch (error) {
            logCaughtError("hook.command.execute", error, () => options.signal?.aborted ? "debug" : "warn", { sessionId: options.hookInput.sessionId });
            return {
                stdout: "",
                stderr: error instanceof Error ? error.message : String(error),
                outcome: options.signal?.aborted ? "cancelled" : "non_blocking_error",
                output: parseHookOutput(""),
            };
        }
    }
}
