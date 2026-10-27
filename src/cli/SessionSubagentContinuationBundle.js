import { logCaughtError } from "../composition/catchLogging.js";
import { bindSubagentContinuationPort } from "../agent/index.js";
import { createSendMessageTool, createSubagentContinuationTool, } from "../tool/index.js";
/**
 * Attaches the continuable-subagent tool consumer to one exact AgentHandle.
 *
 * The manager owns child activation and teardown; the session host owns child
 * session construction. This bundle owns only parent binding and the two
 * session-local tool registrations, releasing them in reverse order.
 */
export class SessionSubagentContinuationBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    attach(input) {
        const unbindParent = this.options.runtime.host.bindParent({
            parent: input.handle,
            config: input.config,
            dependencies: input.dependencies,
            projectStorage: input.projectStorage,
            agentLoopFactory: input.agentLoopFactory,
            testAgentLoopFactory: input.testAgentLoopFactory,
            collectFileArtifacts: input.collectFileArtifacts,
        });
        const removeDescendantDrain = input.handle.addDisposeStartListener((reason) => this.options.runtime.manager.drainDescendants(input.handle, `parent_${reason}`));
        const registrations = [];
        try {
            const port = bindSubagentContinuationPort({
                manager: this.options.runtime.manager,
                parent: input.handle,
                parentConfig: input.config,
                parentDependencies: input.dependencies,
                provider: this.options.runtime.provider,
            });
            registrations.push(input.dependencies.tools.registry.register(createSubagentContinuationTool(port)));
            registrations.push(input.dependencies.tools.registry.register(createSendMessageTool(port)));
            return () => {
                for (const registration of registrations.reverse())
                    registration.dispose();
                removeDescendantDrain();
                unbindParent();
            };
        }
        catch (error) {
            for (const registration of registrations.reverse())
                registration.dispose();
            logCaughtError("cli/SessionSubagentContinuationBundle.SessionSubagentContinuationBundle.attach:77", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            removeDescendantDrain();
            unbindParent();
            throw error;
        }
    }
}
