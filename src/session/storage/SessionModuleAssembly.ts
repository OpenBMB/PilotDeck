import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";

export type SessionModuleAssemblySnapshot = Readonly<{
  records: readonly ModuleAssemblyRecord[];
  bindings: readonly Readonly<{ value: object; record: ModuleAssemblyRecord }>[];
}>;

/** Retain the producer records and the exact live objects they describe. */
export function sessionModuleAssemblySnapshot(
  records: readonly ModuleAssemblyRecord[],
  bindings: readonly Readonly<{ value: object; record: ModuleAssemblyRecord }>[],
): SessionModuleAssemblySnapshot {
  const ordered = validateModuleAssembly(records);
  const retained = new Map(records.map(record => [record.instanceId, record]));
  const values = new Map<ModuleAssemblyRecord, object>();
  for (const binding of bindings) {
    if (!records.includes(binding.record)) throw new TypeError("Session module binding must retain its original record.");
    if (!binding.value || typeof binding.value !== "object") throw new TypeError("Session module binding requires an object value.");
    if (values.has(binding.record) && values.get(binding.record) !== binding.value) throw new TypeError("Conflicting session producer implementation.");
    values.set(binding.record, binding.value);
    for (const port of binding.record.provides) for (const method of port.methods) {
      if (typeof Reflect.get(binding.value, method) !== "function") throw new TypeError(`${binding.record.instanceId} requires ${method}.`);
    }
  }
  return Object.freeze({ records: Object.freeze(ordered.map(record => retained.get(record.instanceId)!)),
    bindings: Object.freeze(bindings.map(binding => Object.freeze({ ...binding }))) });
}

export function combineSessionModuleAssemblySnapshots(inputs: readonly SessionModuleAssemblySnapshot[]): SessionModuleAssemblySnapshot {
  const records = new Map<string, ModuleAssemblyRecord>();
  const bindings: SessionModuleAssemblySnapshot["bindings"][number][] = [];
  for (const input of inputs) {
    for (const record of input.records) {
      if (records.has(record.instanceId) && records.get(record.instanceId) !== record) throw new TypeError(`Conflicting retained session record: ${record.instanceId}.`);
      records.set(record.instanceId, record);
    }
    for (const binding of input.bindings) {
      if (!input.records.includes(binding.record)) throw new TypeError("Session module binding must retain its original record.");
      if (!bindings.some(previous => previous.value === binding.value && previous.record === binding.record)) bindings.push(binding);
    }
  }
  return sessionModuleAssemblySnapshot([...records.values()], bindings);
}

export function readSessionModuleAssemblySnapshot(value: object): SessionModuleAssemblySnapshot | undefined {
  const read = Reflect.get(value, "getModuleAssemblySnapshot");
  if (read === undefined) return undefined;
  if (typeof read !== "function") throw new TypeError("Session producer snapshot must be a function.");
  const snapshot: SessionModuleAssemblySnapshot = Reflect.apply(read, value, []);
  return sessionModuleAssemblySnapshot(snapshot.records, snapshot.bindings);
}

/** Host structural contracts; version 1 describes these local port signatures. */
export function sessionModuleAssembly(input: {
  moduleId: string; scope: ModuleAssemblyRecord["scope"]; implementationId: string; owner: string;
  port: object; requiredMethods: readonly string[]; optionalMethods?: readonly string[];
  providedPort?: string;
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
    provides: [input.moduleId, ...(input.providedPort && input.providedPort !== input.moduleId ? [input.providedPort] : [])].map(port => ({
      port, version: "1", methods, capabilities: (input.optionalMethods ?? []).filter(hasMethod) })),
    requires: input.requires ?? [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: input.state, lifecycle: input.lifecycle,
    observation: { tracking: input.entities.length ? "runtime-record" : "incomplete", producer: input.owner, entities: input.entities,
      queryScope: "authorized project/session; live lifecycle is process_local",
      gaps: "Old history and unavailable sinks cannot establish lifecycle completeness or external effects." },
  };
  return validateModuleAssembly([...(input.dependencies ?? []), record]).find(item => item.instanceId === record.instanceId)!;
}
