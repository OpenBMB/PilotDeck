import { randomUUID } from "node:crypto";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";

export type DomainDependency = {
  port: string;
  value: object;
  methods: readonly string[];
};

/** Revision 1 is the host's structural in-process contract, not a wire version. */
export function domainModuleAssembly(input: {
  moduleId: string;
  implementation: object;
  scope: ModuleAssemblyRecord["scope"];
  methods: readonly string[];
  dependencies: readonly DomainDependency[];
  state: ModuleAssemblyRecord["state"];
  lifecycle: ModuleAssemblyRecord["lifecycle"];
  entities: readonly string[];
}): readonly ModuleAssemblyRecord[] {
  const instanceId = `${input.moduleId}:${input.scope.id}`;
  const requireMethods = (value: object, methods: readonly string[], label: string) => {
    for (const method of methods) if (typeof Reflect.get(value, method) !== "function") {
      throw new TypeError(`${label} requires method ${method}.`);
    }
  };
  requireMethods(input.implementation, input.methods, input.moduleId);
  const borrowed = input.dependencies.map((dependency, index): ModuleAssemblyRecord => {
    requireMethods(dependency.value, dependency.methods, dependency.port);
    return {
      moduleId: dependency.port, instanceId: `${instanceId}:borrowed:${index}`,
      contract: dependency.port, contractVersion: "host-structural-1",
      implementationId: dependency.value.constructor?.name || "host-injected-object",
      scope: input.scope, instancePolicy: "parallel", owner: "borrowed; original injecting owner retains disposal",
      provides: [{ port: dependency.port, version: "host-structural-1", methods: dependency.methods, capabilities: [] }],
      requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], state: [],
      lifecycle: { activate: "already borrowed", ready: "required methods validated before acquisition", stopAccepting: "original owner",
        drain: "original owner", dispose: "never disposed by this consumer", rollback: "no acquisition by consumer" },
      observation: { tracking: "incomplete", producer: "original borrowed owner", entities: [], queryScope: "original owner scope",
        gaps: "This binding validates the consumed structural surface; it does not establish provider history or external effects." },
    };
  });
  const record: ModuleAssemblyRecord = {
    moduleId: input.moduleId, instanceId, contract: input.moduleId, contractVersion: "host-structural-1",
    implementationId: input.implementation.constructor.name, scope: input.scope, instancePolicy: "single", owner: input.moduleId,
    provides: [{ port: input.moduleId, version: "host-structural-1", methods: input.methods, capabilities: [] }],
    requires: borrowed.map((provider, index) => ({ providerId: provider.instanceId, port: input.dependencies[index]!.port,
      version: "host-structural-1", methods: input.dependencies[index]!.methods })),
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: input.state, lifecycle: input.lifecycle,
    observation: { tracking: input.entities.length ? "runtime-record" : "incomplete", producer: input.moduleId, entities: input.entities,
      queryScope: "authorized project/session of original observation; live records are process_local",
      gaps: "No retroactive history; absent sink and borrowed provider history remain unavailable." },
  };
  return validateModuleAssembly([...borrowed, record]);
}

/** For unbound policy objects, scope is the particular construction operation. */
export function constructionScope(): ModuleAssemblyRecord["scope"] { return { kind: "operation", id: randomUUID() }; }
