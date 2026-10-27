import { logCaughtError } from "../../../composition/catchLogging.js";
export function defineAgentLoopExtension(extension) {
    return Object.freeze({
        key: extension.key,
        parseInput: extension.parseInput.bind(extension),
        bindTurn: extension.bindTurn.bind(extension),
    });
}
/** Installed once per runner; bindings and their state are created per execution. */
export class AgentLoopExtensionRegistry {
    definitions;
    keys;
    constructor(definitions = []) {
        const keys = new Set();
        for (const definition of definitions) {
            if (!definition.key.trim())
                throw new Error("AgentLoop extension key must not be empty.");
            if (keys.has(definition.key))
                throw new Error(`Duplicate AgentLoop extension: ${definition.key}`);
            keys.add(definition.key);
        }
        this.definitions = definitions.map(definition => Object.freeze({
            key: definition.key,
            parseInput: definition.parseInput.bind(definition),
            bindTurn: definition.bindTurn.bind(definition),
        }));
        this.keys = keys;
    }
    async bindTurn(input, context) {
        const raw = input.extensions ?? {};
        for (const key of Object.keys(raw)) {
            if (!this.keys.has(key))
                throw new Error(`Unknown AgentLoop extension: ${key}`);
        }
        // Parse every supplied input before binding any module or opening a connection.
        const parsed = this.definitions.filter(d => Object.hasOwn(raw, d.key)).map(definition => {
            try {
                return { definition, value: definition.parseInput(raw[definition.key]) };
            }
            catch (cause) {
                logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn.parsed:63", cause, () => cause instanceof Error && (cause.name === "AbortError" || cause.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
                throw new Error(`Invalid AgentLoop extension input (${definition.key}): ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
            }
        });
        const disposers = [];
        let disposal;
        const dispose = () => disposal ??= Promise.resolve().then(async () => {
            const failures = [];
            for (const cleanup of disposers.reverse()) {
                try {
                    await cleanup();
                }
                catch (error) {
                    logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn.dispose:74", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
                    failures.push(error);
                }
            }
            if (failures.length)
                throw new AggregateError(failures, "AgentLoop extension cleanup failed.");
        });
        let modules = Object.freeze({ ...context.modules });
        try {
            for (const { definition, value } of parsed) {
                if (context.abortSignal?.aborted)
                    break;
                const binding = await definition.bindTurn(value, Object.freeze({ ...context, modules }));
                if (binding.dispose)
                    disposers.push(binding.dispose.bind(binding));
                modules = Object.freeze({ ...binding.modules });
            }
            return { modules, dispose };
        }
        catch (error) {
            logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn:87", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
            try {
                await dispose();
            }
            catch (cleanupError) {
                logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn:88", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
                throw new AggregateError([error, cleanupError], "AgentLoop extension binding and cleanup failed.");
            }
            throw error;
        }
    }
}
