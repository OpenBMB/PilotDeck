import { randomUUID } from "node:crypto";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "./moduleAssembly.js";

/** Validate an actual host-local structural port before its consumer starts. */
export function validatePortAssembly(input: {
  contract: string; version: string; implementationId: string; owner: string;
  scope: ModuleAssemblyRecord["scope"]; port: object; methods: readonly string[];
  optionalMethods?: readonly string[]; entities?: readonly string[];
  lifecycle: ModuleAssemblyRecord["lifecycle"]; gaps: string;
}): readonly ModuleAssemblyRecord[] {
  const target = input.port as Record<string, unknown>;
  for (const method of input.methods) if (typeof target[method] !== "function") throw new TypeError(`${input.contract} requires ${method}.`);
  const methods = [...input.methods, ...(input.optionalMethods ?? []).filter(method => typeof target[method] === "function")];
  return validateModuleAssembly([{
    moduleId: input.contract, instanceId: `${input.contract}:${randomUUID()}`, contract: input.contract, contractVersion: input.version,
    implementationId: input.implementationId, owner: input.owner, scope: input.scope, instancePolicy: "parallel",
    provides: [{ port: input.contract, version: input.version, methods, capabilities: [] }], requires: [], requiredCapabilities: [],
    optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: [{ entity: input.contract, field: "binding", kind: "ephemeral", source: "Original caller-selected structural port",
      revision: "Exact selected instance", persistenceOwner: "Original port owner; composition adds no history" }],
    lifecycle: input.lifecycle,
    observation: { tracking: "incomplete", producer: input.owner, entities: input.entities ?? [], queryScope: "Selected host scope only.", gaps: input.gaps },
  }]);
}
