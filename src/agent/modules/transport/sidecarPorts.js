import { createHostCapabilityToolPort, createPermissionAwareToolPort, createPermissionToolAuthorizationPort, } from "../capability/hostToolPort.js";
import { createHostModelInvokerPort } from "../llm/hostModelInvokerPort.js";
/** Compose AgentLoop ports backed by host-owned modules. */
export function createSidecarPorts(callModule, options = {}) {
    const uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
    const capability = createHostCapabilityToolPort(callModule, {
        tools: options.tools,
        binding: options.binding,
        uuid,
        methods: options.capabilityMethods,
        deserializeTools: options.deserializeTools,
        onAbort: options.onAbort,
    });
    const authorization = options.authorization
        ?? (options.permission
            ? createPermissionToolAuthorizationPort({
                permission: options.permission,
                findTool: (name) => capability.list().find((tool) => tool.name === name),
            })
            : undefined);
    const model = createHostModelInvokerPort(callModule, {
        uuid,
        methods: options.modelMethods,
        usageMode: options.usageMode,
        onPreparedMetadata: options.onPreparedMetadata,
    });
    return {
        model,
        toolExecution: createPermissionAwareToolPort(capability, {
            tools: options.tools,
            authorization,
            preserveBatch: options.capabilityMethods?.includes("execute_batch") ?? false,
        }),
        ...(authorization ? { toolAuthorization: authorization } : {}),
        ...(model.materializePreparedRequest
            ? { materializePreparedRequest: model.materializePreparedRequest }
            : {}),
    };
}
