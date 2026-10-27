import { logCaughtError } from "../../../composition/catchLogging.js";
import { parseHookOutput } from "./parseHookOutput.js";
export class HttpHookExecutor {
    fetchImpl;
    constructor(fetchImpl = fetch) {
        this.fetchImpl = fetchImpl;
    }
    async execute(options) {
        try {
            const response = await this.fetchImpl(options.hook.url, {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    ...resolveHeaders(options.hook.headers, options.hook.allowedEnvVars, options.env),
                },
                body: JSON.stringify(options.hookInput),
                signal: options.signal,
            });
            const stdout = await response.text();
            return {
                stdout,
                stderr: response.ok ? "" : `HTTP hook returned ${response.status}.`,
                exitCode: response.ok ? 0 : 1,
                outcome: response.ok ? "success" : "non_blocking_error",
                output: parseHookOutput(stdout),
            };
        }
        catch (error) {
            logCaughtError("hook.http.execute", error, () => options.signal?.aborted ? "debug" : "warn", { sessionId: options.hookInput.sessionId });
            return {
                stdout: "",
                stderr: error instanceof Error ? error.message : String(error),
                outcome: "non_blocking_error",
                output: { type: "sync" },
            };
        }
    }
}
function resolveHeaders(headers, allowedEnvVars, env = process.env) {
    const allowed = new Set(allowedEnvVars ?? []);
    const output = {};
    for (const [key, value] of Object.entries(headers ?? {})) {
        output[key] = value.replace(/\$(\w+)|\$\{(\w+)\}/gu, (_match, bare, braced) => {
            const name = bare ?? braced ?? "";
            return allowed.has(name) ? env[name] ?? "" : "";
        });
    }
    return output;
}
