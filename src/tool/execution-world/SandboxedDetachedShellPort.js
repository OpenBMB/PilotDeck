import { createNodeDetachedExecutableStarter, } from "./DetachedShellPort.js";
/**
 * DSH-style detached-shell provider that confines the exact command-shell
 * invocation. Task identity, output retention, stop/drain and completion
 * classification remain the responsibility of `BackgroundTaskRuntime`.
 */
export function createNodeSandboxedDetachedShellPort(options) {
    const platform = options.platform ?? process.platform;
    const executable = platform === "win32" ? process.env.ComSpec ?? "cmd.exe" : "/bin/sh";
    const buildArgs = platform === "win32"
        ? (command) => ["/d", "/s", "/c", command]
        : (command) => ["-c", command];
    const startExecutable = options.startExecutable ?? createNodeDetachedExecutableStarter();
    return {
        async start(request) {
            const policy = options.resolvePolicy({ workspaceRoot: request.cwd });
            const prepared = await options.sandbox.prepare({
                executable,
                args: buildArgs(request.command),
                cwd: request.cwd,
                env: request.env ?? process.env,
                policy,
            });
            return startExecutable({
                ...prepared,
                onStdout: request.onStdout,
                onStderr: request.onStderr,
                onError: request.onError,
            });
        },
    };
}
