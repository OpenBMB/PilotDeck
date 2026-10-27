import { randomUUID } from "node:crypto";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";

export type DomainDependency = {
  port: string;
  value: object;
  methods: readonly string[];
};

export type DomainModuleAssemblySnapshot = Readonly<{
  records: readonly ModuleAssemblyRecord[];
  bindings: readonly Readonly<{ value: object; record: ModuleAssemblyRecord }>[];
}>;

/** Keep the producer objects after pure validation, which returns defensive copies. */
export function combineDomainModuleAssemblySnapshots(inputs: readonly DomainModuleAssemblySnapshot[]): DomainModuleAssemblySnapshot {
  const records = new Map<string, ModuleAssemblyRecord>();
  const bindings: DomainModuleAssemblySnapshot["bindings"][number][] = [];
  for (const input of inputs) {
    for (const record of input.records) {
      const previous = records.get(record.instanceId);
      if (previous && previous !== record) throw new Error(`Conflicting retained domain record: ${record.instanceId}.`);
      records.set(record.instanceId, record);
    }
    for (const binding of input.bindings) {
      if (!input.records.includes(binding.record)) throw new TypeError("Domain binding must retain its original record.");
      if (bindings.some(previous => previous.record === binding.record && previous.value !== binding.value)) {
        throw new TypeError(`Conflicting domain implementation: ${binding.record.instanceId}.`);
      }
      for (const provided of binding.record.provides) for (const method of provided.methods) {
        if (typeof Reflect.get(binding.value, method) !== "function") throw new TypeError(`${binding.record.instanceId} requires ${method}.`);
      }
      if (!bindings.some(previous => previous.record === binding.record && previous.value === binding.value)) bindings.push(binding);
    }
  }
  const ordered = validateModuleAssembly([...records.values()]);
  return Object.freeze({ records: Object.freeze(ordered.map(record => records.get(record.instanceId)!)),
    bindings: Object.freeze(bindings.map(binding => Object.freeze({ ...binding }))) });
}

export function domainModuleAssemblySnapshot(records: readonly ModuleAssemblyRecord[], implementation: object,
  dependencies: readonly DomainDependency[]): DomainModuleAssemblySnapshot {
  return combineDomainModuleAssemblySnapshots([{ records, bindings: records.map(record => {
    const dependency = dependencies.find(item => record.owner.startsWith("borrowed;") && item.port === record.contract);
    if (record.owner.startsWith("borrowed;") && !dependency) throw new TypeError(`Missing original ${record.contract} binding.`);
    return { value: dependency?.value ?? implementation, record };
  }) }]);
}

/** Replace only the local facade placeholder when its original producer is supplied. */
export function bindDomainGatewayAssembly(records: readonly ModuleAssemblyRecord[], implementation: object,
  gateway: DomainDependency, association?: DomainModuleAssemblySnapshot): DomainModuleAssemblySnapshot {
  if (!association) return domainModuleAssemblySnapshot(records, implementation, [gateway]);
  const candidates = association.bindings.filter(binding => binding.value === gateway.value
    && binding.record.provides.some(port => port.port === gateway.port && gateway.methods.every(method => port.methods.includes(method))));
  if (candidates.length !== 1) throw new Error(`Exact ${gateway.port} producer binding is required.`);
  const producer = candidates[0]!.record;
  const provided = producer.provides.find(port => port.port === gateway.port)!;
  const borrowed = records.find(record => record.owner.startsWith("borrowed;") && record.contract === gateway.port)!;
  const selected = validateModuleAssembly([...association.records, ...records.filter(record => record !== borrowed).map(record => ({
    ...record, requires: record.requires.map(dependency => dependency.providerId === borrowed.instanceId
      ? { ...dependency, providerId: producer.instanceId, version: provided.version } : dependency),
  }))]);
  const originalIds = new Set(records.filter(record => record !== borrowed).map(record => record.instanceId));
  const retained = selected.filter(record => originalIds.has(record.instanceId));
  return combineDomainModuleAssemblySnapshots([association, { records: retained, bindings: retained.map(record => ({ value: implementation, record })) }]);
}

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
