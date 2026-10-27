import { randomUUID } from 'node:crypto';
import { validateModuleAssembly, type ModuleAssemblyRecord } from '../../composition/moduleAssembly.js';
import { combineDomainModuleAssemblySnapshots, type DomainDependency, type DomainModuleAssemblySnapshot } from '../../agent/runtime/DomainModuleAssembly.js';

/** Opaque ports stay partial; advertised metadata must identify the selected object. */
export function readNativeAutomationDependencyAssembly(dependency: DomainDependency): DomainModuleAssemblySnapshot[] {
  const read = Reflect.get(dependency.value, 'getModuleAssemblySnapshot');
  if (read === undefined) return [];
  if (typeof read !== 'function') throw new TypeError('Selected automation producer snapshot must be a function.');
  const snapshot = combineDomainModuleAssemblySnapshots([Reflect.apply(read, dependency.value, [])]);
  const candidates = snapshot.bindings.filter(binding => binding.value === dependency.value
    && !binding.record.owner.startsWith('borrowed;') && binding.record.provides.some(port => port.port === dependency.port
      && dependency.methods.every(method => port.methods.includes(method))));
  if (candidates.length !== 1) throw new TypeError(`Exact selected ${dependency.port} producer binding is required.`);
  return [snapshot];
}

export function nativeAutomationStorageAssembly(input: {
  moduleId: string; value: object; methods: readonly string[]; projectKey?: string;
  state: ModuleAssemblyRecord['state']; lifecycle: ModuleAssemblyRecord['lifecycle'];
  capabilities?: readonly string[]; dependencies?: DomainModuleAssemblySnapshot;
}): DomainModuleAssemblySnapshot {
  const id = randomUUID();
  const record: ModuleAssemblyRecord = {
    moduleId: input.moduleId, instanceId: `${input.moduleId}:${id}`, implementationId: input.value.constructor.name || input.moduleId,
    contract: input.moduleId, contractVersion: 'host-structural-1',
    scope: input.projectKey ? { kind: 'project', id: input.projectKey } : { kind: 'operation', id },
    instancePolicy: 'parallel', owner: input.moduleId,
    provides: [{ port: input.moduleId, version: 'host-structural-1', methods: input.methods, capabilities: input.capabilities ?? [] }],
    requires: (input.dependencies?.records ?? []).flatMap(provider => provider.provides.map(port => ({
      providerId: provider.instanceId, port: port.port, version: port.version, methods: port.methods,
    }))), requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: input.state, lifecycle: input.lifecycle,
    observation: { tracking: 'incomplete', producer: input.moduleId, entities: [], queryScope: 'Native selected storage scope',
      gaps: 'Original local storage/resource declaration only; no historical lifecycle or external durability certification.' },
  };
  validateModuleAssembly([...(input.dependencies?.records ?? []), record]);
  return combineDomainModuleAssemblySnapshots([...(input.dependencies ? [input.dependencies] : []),
    { records: [record], bindings: [{ value: input.value, record }] }]);
}

/** Bind native producer declarations only when they identify the exact consumed object. */
export function bindNativeAutomationStorageAssembly(consumer: DomainModuleAssemblySnapshot,
  producers: readonly DomainModuleAssemblySnapshot[]): DomainModuleAssemblySnapshot {
  const supplied = combineDomainModuleAssemblySnapshots(producers);
  const replacements = new Map<string, { record: ModuleAssemblyRecord; version: string }>();
  for (const binding of consumer.bindings) {
    if (!binding.record.owner.startsWith('borrowed;')) continue;
    const selected = supplied.bindings.filter(producer => producer.value === binding.value
      && !producer.record.owner.startsWith('borrowed;'));
    const candidates = selected.filter(producer => producer.record.provides.some(port => port.port === binding.record.contract
        && binding.record.provides.every(consumed => consumed.methods.every(method => port.methods.includes(method)))));
    if (selected.length && !candidates.length) throw new Error(`Exact ${binding.record.contract} producer binding is required.`);
    if (candidates.length > 1) throw new Error(`Conflicting native ${binding.record.contract} producer binding.`);
    if (candidates.length === 1) {
      const record = candidates[0]!.record;
      replacements.set(binding.record.instanceId, { record, version: record.provides.find(port => port.port === binding.record.contract)!.version });
    }
  }
  const records = new Map<ModuleAssemblyRecord, ModuleAssemblyRecord>();
  for (const record of consumer.records) {
    if (replacements.has(record.instanceId)) continue;
    const references = [...record.requires, ...record.requiredCapabilities, ...record.optionalCapabilities, ...record.safetyCapabilities];
    const replaceCapability = <T extends { providerId: string }>(capability: T): T => {
      const replacement = replacements.get(capability.providerId);
      return replacement ? { ...capability, providerId: replacement.record.instanceId } : capability;
    };
    records.set(record, references.some(dependency => replacements.has(dependency.providerId)) ? {
      ...record, requires: record.requires.map(dependency => {
        const replacement = replacements.get(dependency.providerId);
        return replacement ? { ...dependency, providerId: replacement.record.instanceId, version: replacement.version } : dependency;
      }),
      requiredCapabilities: record.requiredCapabilities.map(replaceCapability),
      optionalCapabilities: record.optionalCapabilities.map(replaceCapability),
      safetyCapabilities: record.safetyCapabilities.map(replaceCapability),
    } : record);
  }
  return combineDomainModuleAssemblySnapshots([supplied, { records: [...records.values()], bindings: consumer.bindings
    .filter(binding => records.has(binding.record)).map(binding => ({ value: binding.value, record: records.get(binding.record)! })) }]);
}
