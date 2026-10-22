import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";

/** Host structural contracts; version 1 describes these local port signatures. */
export function sessionModuleAssembly(input: {
  moduleId: string; scope: ModuleAssemblyRecord["scope"]; implementationId: string; owner: string;
  port: object; requiredMethods: readonly string[]; optionalMethods?: readonly string[];
  state: ModuleAssemblyRecord["state"]; entities: readonly string[];
  lifecycle: ModuleAssemblyRecord["lifecycle"];
  dependencies?: readonly ModuleAssemblyRecord[];
  requires?: ModuleAssemblyRecord["requires"];
}): ModuleAssemblyRecord {
  const hasMethod = (method: string) => typeof Reflect.get(input.port, method) === "function";
  for (const method of input.requiredMethods) {
    if (!hasMethod(method)) throw new TypeError(`${input.moduleId} requires method ${method}.`);
  }
  const methods = [...input.requiredMethods, ...(input.optionalMethods ?? []).filter(hasMethod)];
  const record: ModuleAssemblyRecord = {
    moduleId: input.moduleId, instanceId: `${input.moduleId}:${input.scope.id}`,
    contract: input.moduleId, contractVersion: "1", implementationId: input.implementationId,
    scope: input.scope, owner: input.owner, instancePolicy: "single",
    provides: [{ port: input.moduleId, version: "1", methods,
      capabilities: (input.optionalMethods ?? []).filter(hasMethod) }],
    requires: input.requires ?? [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: input.state, lifecycle: input.lifecycle,
    observation: { tracking: input.entities.length ? "runtime-record" : "incomplete", producer: input.owner, entities: input.entities,
      queryScope: "authorized project/session; live lifecycle is process_local",
      gaps: "Old history and unavailable sinks cannot establish lifecycle completeness or external effects." },
  };
  return validateModuleAssembly([...(input.dependencies ?? []), record]).find(item => item.instanceId === record.instanceId)!;
}
