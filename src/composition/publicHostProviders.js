import { createPublicModelInvokerClient } from "./publicHostPorts.js";
function requireBinding(name, value) {
    if (value === undefined || value === null) {
        throw new Error(`PUBLIC_HOST_PROVIDER_UNAVAILABLE: ${name} binding is not configured.`);
    }
    return value;
}
function preserveDescriptors(port) {
    return {
        ...port,
        list: async (options) => {
            const descriptors = await port.list(options);
            return descriptors.map((descriptor) => ({
                ...descriptor,
                inputSchema: descriptor.inputSchema,
                outputSchema: descriptor.outputSchema,
                capabilities: descriptor.capabilities ? [...descriptor.capabilities] : undefined,
            }));
        },
    };
}
/**
 * Build the host capability bundle selected by the active configuration.
 * Native and external bindings use the same contract; the mode is metadata
 * for audit/diagnostics and does not select a fallback implementation.
 */
export function createPublicHostProvider(kind, bindings) {
    const modelBinding = requireBinding("modelInvoker", bindings.modelInvoker);
    const task = requireBinding("task", bindings.task);
    const fileParsing = requireBinding("fileParsing", bindings.fileParsing);
    const tools = requireBinding("tools", bindings.tools);
    const skills = requireBinding("skills", bindings.skills);
    return Object.freeze({
        kind,
        modelInvoker: createPublicModelInvokerClient(modelBinding),
        task,
        fileParsing,
        tools: preserveDescriptors(tools),
        skills: preserveDescriptors(skills),
    });
}
export const createNativePublicHostProvider = (bindings) => createPublicHostProvider("native", bindings);
export const createExternalPublicHostProvider = (bindings) => createPublicHostProvider("external", bindings);
