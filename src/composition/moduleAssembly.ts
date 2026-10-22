import { logCaughtError } from "./catchLogging.js";

export type ModuleAssemblyScope = Readonly<{
  kind: "process" | "project" | "session" | "turn" | "operation";
  id: string;
}>;

export type ModuleAssemblyPort = Readonly<{
  port: string;
  version: string;
  methods: readonly string[];
  capabilities: readonly string[];
}>;

export type ModuleAssemblyDependency = Readonly<{
  providerId: string;
  port: string;
  version: string;
  methods: readonly string[];
}>;

export type ModuleAssemblyCapability = Readonly<{
  providerId: string;
  port: string;
  capability: string;
}>;

/** Trusted host selection for one instance, independent of wire/config versions. */
export type ModuleAssemblyRecord = Readonly<{
  moduleId: string;
  instanceId: string;
  contract: string;
  contractVersion: string;
  implementationId: string;
  scope: ModuleAssemblyScope;
  instancePolicy: "single" | "parallel";
  provides: readonly ModuleAssemblyPort[];
  requires: readonly ModuleAssemblyDependency[];
  requiredCapabilities: readonly ModuleAssemblyCapability[];
  optionalCapabilities: readonly (ModuleAssemblyCapability & { defaultBehavior: string })[];
  safetyCapabilities: readonly ModuleAssemblyCapability[];
  /** Explicit candidates for a future selection; never automatic fallbacks. */
  alternatives: readonly string[];
  owner: string;
  state: readonly Readonly<{
    entity: string;
    field: string;
    kind: "authority" | "projection" | "cache" | "ephemeral";
    source: string;
    revision: string;
    persistenceOwner: string;
  }>[];
  lifecycle: Readonly<{
    activate: string;
    ready: string;
    stopAccepting: string;
    drain: string;
    dispose: string;
    rollback: string;
  }>;
  observation: Readonly<{
    tracking: "runtime-record" | "incomplete";
    producer: string;
    entities: readonly string[];
    queryScope: string;
    gaps: string;
  }>;
}>;

export type ModuleAssemblyInstance<T> = Readonly<{
  value: T;
  activate(): void | Promise<void>;
  ready(): void | Promise<void>;
  stopAccepting(): void | Promise<void>;
  drain(): void | Promise<void>;
  dispose(): void | Promise<void>;
}>;

export type ModuleAssemblyDefinition<T> = Readonly<{
  record: ModuleAssemblyRecord;
  /** A factory owns partial acquisition until it returns an instance. */
  create(dependencies: ReadonlyMap<string, T>): ModuleAssemblyInstance<T> | Promise<ModuleAssemblyInstance<T>>;
}>;

function nonempty(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Invalid module assembly ${label}.`);
}

function strings(values: readonly string[], label: string): void {
  if (!Array.isArray(values)) throw new Error(`Missing module assembly ${label}.`);
  const seen = new Set<string>();
  for (const value of values) {
    nonempty(value, label);
    if (seen.has(value)) throw new Error(`Duplicate module assembly ${label}: ${value}.`);
    seen.add(value);
  }
}

/** Pure validation and dependency ordering. No instance factory runs here. */
export function validateModuleAssembly(records: readonly ModuleAssemblyRecord[]): readonly ModuleAssemblyRecord[] {
  records = records.map((record) => freezeRecord(structuredClone(record)));
  const selected = new Map<string, ModuleAssemblyRecord>();
  const scopes = new Map<string, ModuleAssemblyRecord[]>();
  const authorities = new Set<string>();
  for (const record of records) {
    for (const key of ["moduleId", "instanceId", "contract", "contractVersion", "implementationId", "owner"] as const) {
      nonempty(record[key], key);
    }
    if (selected.has(record.instanceId)) throw new Error(`Duplicate module instance: ${record.instanceId}.`);
    selected.set(record.instanceId, record);
    if (!["process", "project", "session", "turn", "operation"].includes(record.scope?.kind)) throw new Error("Invalid module scope.");
    nonempty(record.scope.id, "scope.id");
    if (record.instancePolicy !== "single" && record.instancePolicy !== "parallel") throw new Error("Invalid module instance policy.");
    const scopeKey = JSON.stringify([record.moduleId, record.scope.kind, record.scope.id]);
    const peers = scopes.get(scopeKey) ?? [];
    if (peers.length && (record.instancePolicy === "single" || peers.some((peer) => peer.instancePolicy === "single"))) {
      throw new Error(`Conflicting single module instance: ${record.moduleId}.`);
    }
    peers.push(record);
    scopes.set(scopeKey, peers);
    for (const key of ["provides", "requires", "requiredCapabilities", "optionalCapabilities", "safetyCapabilities", "state"] as const) {
      if (!Array.isArray(record[key])) throw new Error(`Missing module assembly ${key}.`);
    }
    strings(record.alternatives, "alternatives");
    const ports = new Set<string>();
    for (const provided of record.provides) {
      nonempty(provided.port, "provided port");
      nonempty(provided.version, "provided version");
      if (ports.has(provided.port)) throw new Error(`Duplicate provided port: ${provided.port}.`);
      ports.add(provided.port);
      strings(provided.methods, "methods");
      strings(provided.capabilities, "capabilities");
    }
    for (const state of record.state) {
      for (const key of ["entity", "field", "source", "revision", "persistenceOwner"] as const) nonempty(state[key], `state.${key}`);
      if (!["authority", "projection", "cache", "ephemeral"].includes(state.kind)) throw new Error("Invalid module state kind.");
      if (state.kind === "authority") {
        const key = JSON.stringify([record.scope.kind, record.scope.id, state.entity, state.field]);
        if (authorities.has(key)) throw new Error(`Duplicate state owner: ${state.entity}.${state.field}.`);
        authorities.add(key);
      }
    }
    if (!record.lifecycle) throw new Error("Missing module lifecycle.");
    for (const key of ["activate", "ready", "stopAccepting", "drain", "dispose", "rollback"] as const) nonempty(record.lifecycle[key], `lifecycle.${key}`);
    const observation = record.observation;
    if (!observation || !["runtime-record", "incomplete"].includes(observation.tracking)) throw new Error("Missing module observation coverage.");
    for (const key of ["producer", "queryScope", "gaps"] as const) nonempty(observation[key], `observation.${key}`);
    strings(observation.entities, "observation.entities");
  }
  const dependencies = new Map<string, Set<string>>();
  for (const record of records) {
    const edges = new Set<string>();
    const resolvePort = (providerId: string, port: string) => {
      nonempty(providerId, "dependency providerId");
      nonempty(port, "dependency port");
      return selected.get(providerId)?.provides.find((provided) => provided.port === port);
    };
    for (const dependency of record.requires) {
      nonempty(dependency.version, "dependency version");
      strings(dependency.methods, "required methods");
      const provided = resolvePort(dependency.providerId, dependency.port);
      if (!provided || provided.version !== dependency.version || dependency.methods.some((method) => !provided.methods.includes(method))) {
        throw new Error(`Unsatisfied module dependency: ${record.instanceId} -> ${dependency.providerId}/${dependency.port}@${dependency.version}.`);
      }
      edges.add(dependency.providerId);
    }
    for (const capability of [...record.requiredCapabilities, ...record.safetyCapabilities]) {
      nonempty(capability.capability, "required capability");
      const provided = resolvePort(capability.providerId, capability.port);
      if (!provided?.capabilities.includes(capability.capability)) throw new Error(`Missing required or safety capability: ${capability.capability}.`);
      if (capability.providerId !== record.instanceId) edges.add(capability.providerId);
    }
    for (const capability of record.optionalCapabilities) {
      nonempty(capability.capability, "optional capability");
      nonempty(capability.defaultBehavior, "optional defaultBehavior");
      const provided = resolvePort(capability.providerId, capability.port);
      if (provided?.capabilities.includes(capability.capability) && capability.providerId !== record.instanceId) edges.add(capability.providerId);
    }
    dependencies.set(record.instanceId, edges);
  }
  const ordered: ModuleAssemblyRecord[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (record: ModuleAssemblyRecord): void => {
    if (visited.has(record.instanceId)) return;
    if (visiting.has(record.instanceId)) throw new Error(`Cyclic module dependency: ${record.instanceId}.`);
    visiting.add(record.instanceId);
    for (const dependency of dependencies.get(record.instanceId)!) visit(selected.get(dependency)!);
    visiting.delete(record.instanceId);
    visited.add(record.instanceId);
    ordered.push(record);
  };
  for (const record of records) visit(record);
  return Object.freeze(ordered);
}

function freezeRecord<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeRecord(child);
    Object.freeze(value);
  }
  return value;
}

/** One composition scope owns this snapshot; it is not a runtime registry. */
export async function assembleModules<T>(definitions: readonly ModuleAssemblyDefinition<T>[]): Promise<Readonly<{
  records: readonly ModuleAssemblyRecord[];
  instances: ReadonlyMap<string, T>;
  dispose(): Promise<void>;
}>> {
  const records = validateModuleAssembly(definitions.map((definition) => definition.record));
  const factories = new Map(definitions.map((definition) => [definition.record.instanceId, definition.create]));
  const instances = new Map<string, T>();
  const acquired: { id: string; dependencies: ReadonlySet<string>; instance: ModuleAssemblyInstance<T> }[] = [];
  let disposal: Promise<void> | undefined;
  const dispose = (): Promise<void> => {
    if (disposal) return disposal;
    disposal = Promise.resolve().then(async () => {
      const failures: unknown[] = [];
      const reversed = [...acquired].reverse();
      const retained = new Set<string>();
      const retain = (id: string): void => {
        if (retained.has(id)) return;
        retained.add(id);
        for (const dependency of acquired.find(entry => entry.id === id)?.dependencies ?? []) retain(dependency);
      };
      const stopped = await Promise.allSettled(reversed.map(async entry => entry.instance.stopAccepting()));
      for (const [index, result] of stopped.entries()) if (result.status === "rejected") {
        logCaughtError("module.assembly.stopAccepting", result.reason);
        failures.push(result.reason);
        retain(reversed[index]!.id);
      }
      for (const entry of reversed) {
        if (retained.has(entry.id)) continue;
        try {
          await entry.instance.drain();
          await entry.instance.dispose();
          instances.delete(entry.id);
        } catch (error) {
          logCaughtError("module.assembly.release", error);
          failures.push(error);
          retain(entry.id);
        }
      }
      if (failures.length) throw new AggregateError(failures, "Failed to dispose module assembly.");
    });
    return disposal;
  };
  try {
    for (const record of records) {
      const dependencyIds = new Set([
        ...record.requires.map((dependency) => dependency.providerId),
        ...record.requiredCapabilities.map((capability) => capability.providerId),
        ...record.safetyCapabilities.map((capability) => capability.providerId),
        ...record.optionalCapabilities.filter((capability) => records.some((provider) =>
          provider.instanceId === capability.providerId && provider.provides.some((port) =>
            port.port === capability.port && port.capabilities.includes(capability.capability))))
          .map((capability) => capability.providerId),
      ]);
      const dependencies = new Map([...instances].filter(([id]) => dependencyIds.has(id)));
      const instance = await factories.get(record.instanceId)!(dependencies);
      acquired.push({ id: record.instanceId, dependencies: dependencyIds, instance });
      await instance.activate();
      await instance.ready();
      instances.set(record.instanceId, instance.value);
    }
  } catch (error) {
    logCaughtError("module.assembly.create", error);
    try { await dispose(); } catch (cleanupError) {
      logCaughtError("module.assembly.rollback", cleanupError);
      throw new AggregateError([error, cleanupError], "Failed to assemble and roll back modules.", { cause: error });
    }
    throw error;
  }
  return Object.freeze({ records, instances, dispose });
}
