/**
 * DSH-style shell provider that confines the exact command-shell invocation.
 *
 * The `bash` tool remains the consumer and owns input validation, permission,
 * timeout presentation and output formatting. This provider owns only policy
 * resolution, argv construction and dispatch to the direct subprocess seam.
 */
export function createNodeSandboxedShellPort(options) {
    const platform = options.platform ?? process.platform;
    const executable = platform === "win32" ? process.env.ComSpec ?? "cmd.exe" : "/bin/sh";
    const buildArgs = platform === "win32"
        ? (command) => ["/d", "/s", "/c", command]
        : (command) => ["-c", command];
    return {
        async execute(request) {
            const executeFile = options.subprocess.executeFile;
            if (!executeFile) {
                throw new Error("Sandboxed shell requires a direct-executable subprocess provider.");
            }
            const policy = options.resolvePolicy({ workspaceRoot: request.cwd });
            const prepared = await options.sandbox.prepare({
                executable,
                args: buildArgs(request.command),
                cwd: request.cwd,
                env: request.env ?? process.env,
                policy,
                signal: request.signal,
            });
            return executeFile({
                ...prepared,
                timeoutMs: request.timeoutMs,
                signal: request.signal,
                stdin: request.stdin,
                onStdout: request.onStdout,
                onStderr: request.onStderr,
            });
        },
    };
}
