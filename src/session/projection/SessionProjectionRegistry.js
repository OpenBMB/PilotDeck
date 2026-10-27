import { logCaughtError } from "../diagnostics/catchLog.js";
export class SessionProjectionRegistry {
    definitions = new Map();
    listeners = new Map();
    register(definition) {
        validateDefinition(definition);
        if (this.definitions.has(definition.name)) {
            throw new Error(`Session projection already registered: ${definition.name}`);
        }
        this.definitions.set(definition.name, definition);
        this.emit({ type: "registered", definition: definition });
        let active = true;
        return {
            name: definition.name,
            version: definition.version,
            get active() {
                return active;
            },
            dispose: () => {
                if (!active)
                    return;
                active = false;
                if (this.definitions.get(definition.name) === definition) {
                    this.definitions.delete(definition.name);
                    this.emit({ type: "removed", name: definition.name, version: definition.version });
                }
            },
        };
    }
    list() {
        return [...this.definitions.values()].map(({ name, version }) => ({ name, version }));
    }
    definitionsSnapshot() {
        return [...this.definitions.values()];
    }
    resolve(name) {
        return this.definitions.get(name);
    }
    subscribe(listener) {
        const token = Symbol("session-projection-registry-listener");
        this.listeners.set(token, listener);
        let active = true;
        return {
            get active() {
                return active;
            },
            dispose: () => {
                if (!active)
                    return;
                active = false;
                this.listeners.delete(token);
            },
        };
    }
    project(name, entries) {
        const definition = this.definitions.get(name);
        if (!definition) {
            throw new Error(`Session projection is not registered: ${name}`);
        }
        const replayContext = { entries };
        let state = definition.create(replayContext);
        for (let index = 0; index < entries.length; index += 1) {
            const nextState = definition.reduce(state, entries[index], { entries, index });
            if (nextState !== undefined)
                state = nextState;
        }
        return (definition.finalize?.(state, replayContext) ?? state);
    }
    emit(change) {
        for (const [token, listener] of [...this.listeners]) {
            if (this.listeners.get(token) !== listener)
                continue;
            try {
                listener(change);
            }
            catch (caughtError) {
                logCaughtError("src/session/projection/SessionProjectionRegistry.ts:97 SessionProjectionRegistry.emit", caughtError, {});
                // A failed observer cannot turn an installed definition into a failed
                // registration with no disposal handle, or block the other observers.
                this.listeners.delete(token);
            }
        }
    }
}
function validateDefinition(definition) {
    if (definition.name.trim().length === 0) {
        throw new Error("Session projection name must not be empty.");
    }
    if (!Number.isInteger(definition.version) || definition.version < 1) {
        throw new Error(`Session projection version must be a positive integer: ${definition.name}`);
    }
}
