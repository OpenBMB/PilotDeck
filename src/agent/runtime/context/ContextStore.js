import { randomUUID } from "node:crypto";
import { logLoopCatch } from "../../loop/catchLogging.js";
import { isDeepStrictEqual } from "node:util";
import { RuntimeObservation } from "../observation/RuntimeObservation.js";
export function freezeDeep(value) {
    if (value && typeof value === "object") {
        for (const child of Object.values(value))
            freezeDeep(child);
        Object.freeze(value);
    }
    return value;
}
/** The only owner of a run's Context. Candidate builders never receive its mutable state. */
export class ContextStore {
    observation;
    state;
    appliedOperations = new Set();
    facts = [];
    reservation;
    constructor(messages, observation = RuntimeObservation.current(), options = {}) {
        this.observation = observation;
        const contextId = options.contextId ?? randomUUID();
        const values = structuredClone(messages);
        validateToolProjection(values);
        if (options.entries && options.entries.length !== values.length)
            throw new Error("Initial entry mapping length mismatch");
        const entryIdentities = new Set();
        for (const entry of options.entries ?? []) {
            if (entry === null)
                continue;
            if (!entry || typeof entry.entryId !== "string" || !entry.entryId
                || !Number.isSafeInteger(entry.position) || entry.position < 0)
                throw new Error("Invalid initial entry mapping");
            const identity = `${entry.entryId}:${entry.position}`;
            if (entryIdentities.has(identity))
                throw new Error("Duplicate initial entry mapping");
            entryIdentities.add(identity);
        }
        this.state = freezeDeep({ contextId, revision: 0, messages: values.map((value, index) => ({
                messageId: options.entries?.[index] ? `${contextId}:entry:${options.entries[index].entryId}:${options.entries[index].position}` : `${contextId}:initial:${index}`,
                version: 1, value,
            })) });
        this.observation?.record("mutation", "context.initialized", { snapshot: this.state,
            entityChange: { entity: { type: "context", id: contextId, owner: "context-store", scope: "turn" }, action: "initialized", phase: "confirmed", afterRevision: 0 },
            historyMapping: options.entries?.every(Boolean) ? "entries" : "incomplete", entries: options.entries });
        for (const message of this.state.messages)
            this.observeMessage(message, "initialized");
    }
    snapshot() { return this.state; }
    messages() { return structuredClone(this.state.messages.map(message => message.value)); }
    receipts() { return freezeDeep(structuredClone(this.facts)); }
    /** Reserve the revision across a host save; no other operation may pass it. */
    reserve(operationId, expectedRevision) {
        if (this.reservation || this.state.revision !== expectedRevision)
            throw new Error("Context revision is reserved or stale");
        const reservation = { operationId };
        this.reservation = reservation;
        return () => { if (this.reservation === reservation)
            this.reservation = undefined; };
    }
    validate(operation, expectedRevision) {
        if (this.state.revision !== expectedRevision)
            throw new Error("Context revision conflict");
        const candidate = operation.type === "append" ? [...this.messages(), ...operation.messages] : operation.messages;
        validateToolProjection(candidate);
        if (operation.type !== "append")
            this.validateSources(operation.sources, operation.messages.length);
    }
    apply(operation, attribution, expectedRevision) {
        try {
            if (!attribution.operationId || !attribution.actor || !attribution.reason)
                throw new Error("Mutation attribution is required");
            if (this.appliedOperations.has(attribution.operationId))
                throw new Error("Context operation already applied");
            if (this.reservation && this.reservation.operationId !== attribution.operationId)
                throw new Error("Context revision is reserved");
            const isolated = structuredClone(operation);
            this.validate(isolated, expectedRevision);
            const before = this.state;
            const updated = [];
            const added = [];
            const retained = new Set();
            const mappings = isolated.type === "append" ? [] : isolated.sources;
            const useCounts = new Map();
            for (const mapping of mappings)
                for (const source of mapping.sources)
                    useCounts.set(source.messageId, (useCounts.get(source.messageId) ?? 0) + 1);
            const output = isolated.messages.map((value, index) => {
                const sources = mappings.find(mapping => mapping.outputIndex === index)?.sources ?? [];
                const source = isolated.type !== "compact" && sources.length === 1 && useCounts.get(sources[0].messageId) === 1
                    ? before.messages.find(message => sameRef(message, sources[0])) : undefined;
                if (source) {
                    retained.add(source.messageId);
                    const version = source.version + (isDeepStrictEqual(source.value, value) ? 0 : 1);
                    const result = { messageId: source.messageId, version, value };
                    if (version !== source.version)
                        updated.push({ before: ref(source), after: ref(result) });
                    return result;
                }
                const result = { messageId: randomUUID(), version: 1, value };
                added.push(ref(result));
                return result;
            });
            const next = isolated.type === "append" ? [...before.messages, ...output] : output;
            const receipt = freezeDeep({ mutationId: randomUUID(), contextId: before.contextId,
                operationId: attribution.operationId, beforeRevision: before.revision, afterRevision: before.revision + 1,
                added, removed: isolated.type === "append" ? [] : before.messages.filter(message => !retained.has(message.messageId)).map(ref),
                updated, sources: mappings, ...("commitReceiptId" in isolated ? { commitReceiptId: isolated.commitReceiptId } : {}) });
            // All potentially throwing validation/cloning happens before publishing state and its fact together.
            const state = freezeDeep({ contextId: before.contextId, revision: receipt.afterRevision, messages: next });
            this.facts.push(receipt);
            this.appliedOperations.add(attribution.operationId);
            this.state = state;
            this.observation?.child({ operationId: attribution.operationId, contextId: before.contextId, contextRevision: receipt.afterRevision }).record("mutation", "operation.applied", { receipt, attribution, operation: isolated, snapshot: state,
                entityChange: { entity: { type: "context", id: before.contextId, owner: "context-store", scope: "turn" },
                    action: isolated.type, phase: "confirmed", beforeRevision: receipt.beforeRevision, afterRevision: receipt.afterRevision, receiptId: receipt.mutationId },
            });
            for (const message of added)
                this.observeMessage(message, "added", attribution.operationId);
            for (const message of updated)
                this.observeMessage(message.after, "updated", attribution.operationId);
            for (const message of receipt.removed)
                this.observeMessage(message, "removed", attribution.operationId);
            return receipt;
        }
        catch (error) {
            logLoopCatch("context-store:apply", error, "warn", { operationId: attribution.operationId });
            this.observation?.record("diagnostic", "operation.rejected", { attribution, expectedRevision,
                error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }
    observeMessage(message, action, operationId) {
        this.observation?.child({ ...(operationId ? { operationId } : {}), contextId: this.state.contextId, contextRevision: this.state.revision }).record("mutation", "context.message.changed", { entityChange: {
                entity: { type: "context.message", id: message.messageId, owner: "context-store", scope: "turn" },
                action, phase: "confirmed", afterRevision: message.version,
                related: [{ type: "context", id: this.state.contextId, owner: "context-store", scope: "turn" }],
            } });
    }
    validateSources(mappings, length) {
        const indices = new Set();
        for (const mapping of mappings) {
            if (!Number.isSafeInteger(mapping.outputIndex) || mapping.outputIndex < 0 || mapping.outputIndex >= length || indices.has(mapping.outputIndex))
                throw new Error("Invalid source output index");
            indices.add(mapping.outputIndex);
            const unique = new Set();
            for (const source of mapping.sources) {
                if (!this.state.messages.some(message => sameRef(message, source)) || unique.has(source.messageId))
                    throw new Error("Invalid source message reference");
                unique.add(source.messageId);
            }
        }
    }
}
function ref(message) { return { messageId: message.messageId, version: message.version }; }
function sameRef(a, b) { return a.messageId === b.messageId && a.version === b.version; }
/** Pending calls are legal; orphan and duplicate results are not. */
export function validateToolProjection(messages) {
    const calls = new Set();
    const results = new Set();
    for (const message of messages)
        for (const block of message.content) {
            if (block.type === "tool_call") {
                if (calls.has(block.id) && !results.has(block.id))
                    throw new Error(`Duplicate tool call: ${block.id}`);
                calls.add(block.id);
                results.delete(block.id);
            }
            else if (block.type === "tool_result" || block.type === "tool_result_reference") {
                if (!calls.has(block.toolCallId) || results.has(block.toolCallId))
                    throw new Error(`Unpaired tool result: ${block.toolCallId}`);
                results.add(block.toolCallId);
            }
        }
}
export function validateCompletedToolProjection(messages) {
    validateToolProjection(messages);
    const pending = new Set();
    for (const message of messages)
        for (const block of message.content) {
            if (block.type === "tool_call")
                pending.add(block.id);
            else if (block.type === "tool_result" || block.type === "tool_result_reference")
                pending.delete(block.toolCallId);
        }
    if (pending.size)
        throw new Error("Context contains unpaired tool calls");
}
