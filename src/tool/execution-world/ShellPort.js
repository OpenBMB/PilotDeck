import { createNodeSubprocessPort, } from "./SubprocessPort.js";
/**
 * Native composition adapter. The existing subprocess provider remains the
 * compatibility substrate while shell-specific consumers depend on the
 * narrower ShellPort definition.
 */
export function createNodeShellPort(subprocess = createNodeSubprocessPort()) {
    return {
        execute: (request) => subprocess.execute(request),
    };
}
