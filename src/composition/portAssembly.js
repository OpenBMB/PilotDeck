import { randomUUID } from "node:crypto";
import { validateModuleAssembly } from "./moduleAssembly.js";
const selectedAssembly = Symbol("pilotdeck.selected-port-assembly");
/** Exact local object only: cloning/spreading a Port does not transfer its selection. */
export function readSelectedPortAssembly(port) {
    return Object.getOwnPropertyDescriptor(port, selectedAssembly)?.value;
}
/** Retain metadata on the original Port before its existing freeze/publication. */
export function retainSelectedPortAssembly(port, input) {
    if (Object.hasOwn(port, selectedAssembly))
        throw new Error("Port selection is already retained.");
    if (!input.adapterId.trim())
        throw new Error("Selected adapter identity must not be empty.");
    const [record] = validatePortAssembly({ ...input, port, instanceId: `${input.moduleId}:${randomUUID()}` });
    Object.defineProperty(port, selectedAssembly, { value: Object.freeze({ adapterId: input.adapterId, record: record }),
        enumerable: false, configurable: false, writable: false });
    return port;
}
/** Validate an actual host-local structural port before its consumer starts. */
export function validatePortAssembly(input) {
    const target = input.port;
    for (const method of input.methods)
        if (typeof target[method] !== "function")
            throw new TypeError(`${input.contract} requires ${method}.`);
    const methods = [...input.methods, ...(input.optionalMethods ?? []).filter(method => typeof target[method] === "function")];
    return validateModuleAssembly([{
            moduleId: input.moduleId ?? input.contract, instanceId: input.instanceId ?? `${input.contract}:${randomUUID()}`, contract: input.contract, contractVersion: input.version,
            implementationId: input.implementationId, owner: input.owner, scope: input.scope, instancePolicy: input.instancePolicy ?? "parallel",
            provides: [{ port: input.contract, version: input.version, methods, capabilities: [] }], requires: [], requiredCapabilities: [],
            optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
            state: [{ entity: input.contract, field: "binding", kind: "ephemeral", source: "Original caller-selected structural port",
                    revision: "Exact selected instance", persistenceOwner: "Original port owner; composition adds no history" }],
            lifecycle: input.lifecycle,
            observation: { tracking: "incomplete", producer: input.owner, entities: input.entities ?? [], queryScope: "Selected host scope only.", gaps: input.gaps },
        }]);
}
