/** Existing one-shot descriptor version retained for log compatibility. */
export const SUBAGENT_DESCRIPTOR_VERSION = 1;
export const SUBAGENT_CONTINUABLE_DESCRIPTOR_VERSION = 2;
export function snapshotSubagentDescriptor(input) {
    const provider = requireNonEmpty(input.provider, "provider");
    const definitionId = requireNonEmpty(input.definitionId, "definitionId");
    const descriptor = input.mode === "one-shot"
        ? {
            version: SUBAGENT_DESCRIPTOR_VERSION,
            mode: input.mode,
            provider,
            definitionId,
        }
        : {
            version: SUBAGENT_CONTINUABLE_DESCRIPTOR_VERSION,
            mode: input.mode,
            provider,
            definitionId,
            parentSessionId: requireNonEmpty(input.parentSessionId, "parentSessionId"),
            label: requireNonEmpty(input.label, "label"),
            agentProvider: requireNonEmpty(input.agentProvider, "agentProvider"),
            agentModel: requireNonEmpty(input.agentModel, "agentModel"),
            ...(input.definitionMaxTurns === undefined ? {} : { definitionMaxTurns: requireTurnLimit(input.definitionMaxTurns) }),
            ...(input.operationDeadline === undefined ? {} : { operationDeadline: requireOperationDeadline(input.operationDeadline) }),
        };
    return JSON.parse(JSON.stringify(descriptor));
}
/** The first descriptor in a child log is authoritative and cannot be rewritten. */
export function foldSubagentDescriptor(entries) {
    const entry = entries.find((candidate) => candidate.type === "subagent_descriptor");
    if (!entry || entry.type !== "subagent_descriptor")
        return undefined;
    return parseSubagentDescriptor(entry.descriptor);
}
export function parseSubagentDescriptor(value) {
    if (!isRecord(value))
        throw new Error("Persisted subagent descriptor must be an object.");
    if (typeof value.version !== "number") {
        throw new Error("Persisted subagent descriptor version must be a number.");
    }
    if (value.version !== SUBAGENT_DESCRIPTOR_VERSION
        && value.version !== SUBAGENT_CONTINUABLE_DESCRIPTOR_VERSION)
        return undefined;
    const expectedMode = value.version === SUBAGENT_DESCRIPTOR_VERSION ? "one-shot" : "continuable";
    const keys = new Set(value.version === SUBAGENT_DESCRIPTOR_VERSION
        ? ["version", "mode", "provider", "definitionId"]
        : [
            "version",
            "mode",
            "provider",
            "definitionId",
            "parentSessionId",
            "label",
            "agentProvider",
            "agentModel",
            "definitionMaxTurns",
            "operationDeadline",
        ]);
    const unknownKey = Object.keys(value).find((key) => !keys.has(key));
    if (unknownKey) {
        throw new Error(`Persisted subagent descriptor has unknown field "${unknownKey}".`);
    }
    if (value.mode !== expectedMode) {
        throw new Error(`Persisted subagent descriptor mode must be "${expectedMode}".`);
    }
    const provider = requireNonEmpty(value.provider, "provider");
    const definitionId = requireNonEmpty(value.definitionId, "definitionId");
    if (value.version === SUBAGENT_DESCRIPTOR_VERSION) {
        return {
            version: SUBAGENT_DESCRIPTOR_VERSION,
            mode: "one-shot",
            provider,
            definitionId,
        };
    }
    return {
        version: SUBAGENT_CONTINUABLE_DESCRIPTOR_VERSION,
        mode: "continuable",
        provider,
        definitionId,
        parentSessionId: requireNonEmpty(value.parentSessionId, "parentSessionId"),
        label: requireNonEmpty(value.label, "label"),
        agentProvider: requireNonEmpty(value.agentProvider, "agentProvider"),
        agentModel: requireNonEmpty(value.agentModel, "agentModel"),
        ...(value.definitionMaxTurns === undefined ? {} : { definitionMaxTurns: requireTurnLimit(value.definitionMaxTurns) }),
        ...(value.operationDeadline === undefined ? {} : { operationDeadline: requireOperationDeadline(value.operationDeadline) }),
    };
}
function requireOperationDeadline(value) {
    if (typeof value !== "string"
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
        || !Number.isFinite(Date.parse(value))) {
        throw new Error("Subagent descriptor operationDeadline must be a valid absolute ISO date with timezone.");
    }
    return value;
}
function requireTurnLimit(value) {
    if (value === null)
        return null;
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
        throw new Error("Subagent descriptor definitionMaxTurns must be a positive safe integer or null.");
    }
    return value;
}
function requireNonEmpty(value, field) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error(`Subagent descriptor ${field} must be a non-empty string.`);
    }
    return value;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
