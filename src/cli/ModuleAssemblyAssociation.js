import { validateModuleAssembly } from "../composition/moduleAssembly.js";
/** Read only producer-supplied metadata; an opaque port remains explicitly unknown. */
export function readModuleAssemblyAssociation(value) {
    const read = Reflect.get(value, "getModuleAssemblySnapshot");
    if (read === undefined)
        return undefined;
    if (typeof read !== "function")
        throw new TypeError("Producer module assembly snapshot must be a function.");
    return validateModuleAssemblyAssociation(Reflect.apply(read, value, []));
}
export function collectModuleAssemblyAssociations(values) {
    const seen = new Set();
    const snapshots = [];
    for (const value of values) {
        if (seen.has(value))
            continue;
        seen.add(value);
        const snapshot = readModuleAssemblyAssociation(value);
        if (snapshot)
            snapshots.push(snapshot);
    }
    return combineModuleAssemblyAssociations(snapshots);
}
/** Validate metadata without replacing the producer's retained record identities. */
export function validateModuleAssemblyAssociation(input) {
    const ordered = validateModuleAssembly(input.records);
    const records = new Map(input.records.map(record => [record.instanceId, record]));
    const implementations = new Map();
    const ownership = input.ownership ?? [];
    const owners = new Map();
    for (const relation of ownership) {
        if (records.get(relation.owner.instanceId) !== relation.owner
            || records.get(relation.member.instanceId) !== relation.member) {
            throw new TypeError("Module ownership must retain its exact selected producer records.");
        }
        const previous = owners.get(relation.member);
        if (previous && previous !== relation.owner)
            throw new TypeError("Module member has conflicting selected owners.");
        owners.set(relation.member, relation.owner);
    }
    const visiting = new Set(), visited = new Set();
    const visit = (record) => {
        if (visiting.has(record))
            throw new TypeError("Cyclic module ownership.");
        if (visited.has(record))
            return;
        visiting.add(record);
        for (const dependency of record.requires)
            visit(records.get(dependency.providerId));
        for (const relation of ownership)
            if (relation.owner === record)
                visit(relation.member);
        visiting.delete(record);
        visited.add(record);
    };
    for (const record of input.records)
        visit(record);
    for (const binding of input.bindings) {
        if (!binding.value || typeof binding.value !== "object" || records.get(binding.record.instanceId) !== binding.record) {
            throw new TypeError("Module assembly binding must retain its exact producer record and implementation.");
        }
        const previous = implementations.get(binding.record);
        if (previous && previous !== binding.value) {
            throw new TypeError(`Conflicting module implementation: ${binding.record.instanceId}.`);
        }
        implementations.set(binding.record, binding.value);
        for (const provided of binding.record.provides)
            for (const method of provided.methods) {
                if (typeof Reflect.get(binding.value, method) !== "function") {
                    throw new TypeError(`${binding.record.instanceId}/${provided.port} requires ${method}.`);
                }
            }
    }
    return Object.freeze({
        records: Object.freeze(ordered.map(record => records.get(record.instanceId))),
        bindings: Object.freeze(input.bindings.map(binding => Object.freeze({ ...binding }))),
        ownership: Object.freeze(ownership.map(relation => Object.isFrozen(relation) ? relation : Object.freeze({ ...relation }))),
    });
}
export function combineModuleAssemblyAssociations(inputs) {
    const records = new Map();
    const bindings = [];
    const ownership = [];
    for (const input of inputs) {
        for (const record of input.records) {
            const previous = records.get(record.instanceId);
            if (previous && previous !== record)
                throw new Error(`Conflicting retained module record: ${record.instanceId}.`);
            records.set(record.instanceId, record);
        }
        for (const binding of input.bindings) {
            if (!bindings.some(previous => previous.value === binding.value && previous.record === binding.record))
                bindings.push(binding);
        }
        for (const relation of input.ownership ?? []) {
            if (!ownership.some(previous => previous.owner === relation.owner && previous.member === relation.member))
                ownership.push(relation);
        }
    }
    return validateModuleAssemblyAssociation({ records: [...records.values()], bindings, ownership });
}
