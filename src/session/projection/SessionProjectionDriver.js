import { logCaughtError } from "../diagnostics/catchLog.js";
export class SessionProjectionDriver {
    entries;
    asOfSequence;
    cells = new Map();
    listeners = new Map();
    registry;
    onError;
    runtimeSubscription;
    registrySubscription;
    disposed = false;
    constructor(options) {
        this.registry = options.registry;
        this.onError = options.onError;
        this.entries = freezeEntries(options.entries ?? []);
        this.asOfSequence = lastSequence(this.entries);
        for (const definition of this.registry.definitionsSnapshot()) {
            this.cells.set(definition.name, this.buildCell(definition, options.checkpoint?.[definition.name]));
        }
        this.registrySubscription = this.registry.subscribe((change) => {
            if (change.type === "registered") {
                try {
                    this.cells.set(change.definition.name, this.buildCell(change.definition));
                }
                catch (error) {
                    logCaughtError("src/session/projection/SessionProjectionDriver.ts:57 SessionProjectionDriver", error, {});
                    this.cells.delete(change.definition.name);
                    this.reportError(error, change.definition.name);
                }
            }
            else {
                this.cells.delete(change.name);
            }
        });
        this.runtimeSubscription = options.runtime?.subscribe((entry) => {
            this.drive(entry);
        });
    }
    hydrate(entries, checkpoint = {}) {
        this.assertActive();
        const nextEntries = freezeEntries(entries);
        const nextCells = new Map();
        for (const definition of this.registry.definitionsSnapshot()) {
            nextCells.set(definition.name, this.buildCell(definition, checkpoint[definition.name], nextEntries));
        }
        this.entries = nextEntries;
        this.asOfSequence = lastSequence(nextEntries);
        this.cells.clear();
        for (const [name, cell] of nextCells)
            this.cells.set(name, cell);
    }
    stateOf(name) {
        this.assertActive();
        const cell = this.cells.get(name);
        return cell ? cloneValue(cell.state) : undefined;
    }
    snapshot(names) {
        this.assertActive();
        const selected = names ? new Set(names) : undefined;
        const values = {};
        for (const [name, cell] of this.cells) {
            if ((selected && !selected.has(name)) || cell.asOfSequence !== this.asOfSequence)
                continue;
            try {
                values[name] = this.viewCell(cell);
            }
            catch (error) {
                logCaughtError("src/session/projection/SessionProjectionDriver.ts:100 SessionProjectionDriver.snapshot", error, {});
                this.cells.delete(name);
                this.reportError(error, name);
            }
        }
        return { asOfSequence: this.asOfSequence, values };
    }
    checkpoint() {
        this.assertActive();
        const checkpoint = {};
        for (const [name, cell] of this.cells) {
            const codec = cell.definition.checkpoint;
            if (!codec)
                continue;
            try {
                checkpoint[name] = {
                    version: cell.definition.version,
                    asOfSequence: cell.asOfSequence,
                    state: cloneValue(codec.encode(cell.state)),
                };
            }
            catch (error) {
                logCaughtError("src/session/projection/SessionProjectionDriver.ts:120 SessionProjectionDriver.checkpoint", error, {});
                this.reportError(error, name);
            }
        }
        return checkpoint;
    }
    subscribe(listener) {
        this.assertActive();
        const token = Symbol("session-projection-change-listener");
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
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.runtimeSubscription?.dispose();
        this.registrySubscription.dispose();
        this.listeners.clear();
        this.cells.clear();
    }
    drive(entry) {
        if (this.disposed)
            return;
        this.entries = freezeEntries([...this.entries, entry]);
        this.asOfSequence = entry.sequence;
        const changes = [];
        for (const [name, cell] of this.cells) {
            try {
                const nextState = cell.definition.reduce(cell.state, entry, {
                    entries: this.entries,
                    index: this.entries.length - 1,
                });
                const changed = nextState !== undefined && !Object.is(nextState, cell.state);
                if (nextState !== undefined)
                    cell.state = nextState;
                cell.asOfSequence = entry.sequence;
                if (changed) {
                    changes.push({
                        name,
                        version: cell.definition.version,
                        asOfSequence: entry.sequence,
                        value: this.viewCell(cell),
                    });
                }
            }
            catch (error) {
                logCaughtError("src/session/projection/SessionProjectionDriver.ts:176 SessionProjectionDriver.drive", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
                this.reportError(error, name, entry);
                try {
                    this.cells.set(name, this.buildCell(cell.definition));
                }
                catch (rebuildError) {
                    logCaughtError("src/session/projection/SessionProjectionDriver.ts:180 SessionProjectionDriver.drive", rebuildError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
                    this.cells.delete(name);
                    this.reportError(rebuildError, name, entry);
                }
            }
        }
        for (const change of changes) {
            for (const listener of this.listeners.values()) {
                try {
                    listener(change);
                }
                catch (error) {
                    logCaughtError("src/session/projection/SessionProjectionDriver.ts:191 SessionProjectionDriver.drive", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
                    this.reportError(error, change.name, entry);
                }
            }
        }
    }
    buildCell(definition, checkpoint, entries = this.entries) {
        let state;
        let startIndex = 0;
        let asOfSequence = -1;
        if (checkpoint &&
            definition.checkpoint &&
            checkpoint.version === definition.version &&
            Number.isSafeInteger(checkpoint.asOfSequence) &&
            (checkpoint.asOfSequence === -1 || entries.some(entry => entry.sequence === checkpoint.asOfSequence))) {
            try {
                state = definition.checkpoint.decode(cloneValue(checkpoint.state));
                startIndex = entries.findIndex((entry) => entry.sequence > checkpoint.asOfSequence);
                if (startIndex === -1)
                    startIndex = entries.length;
                asOfSequence = checkpoint.asOfSequence;
            }
            catch (error) {
                logCaughtError("src/session/projection/SessionProjectionDriver.ts:218 SessionProjectionDriver.buildCell", error, {});
                this.reportError(error, definition.name);
                state = definition.create({ entries });
            }
        }
        else {
            state = definition.create({ entries });
        }
        for (let index = startIndex; index < entries.length; index += 1) {
            const nextState = definition.reduce(state, entries[index], { entries, index });
            if (nextState !== undefined)
                state = nextState;
            asOfSequence = entries[index].sequence;
        }
        return { definition, state, asOfSequence };
    }
    viewCell(cell) {
        const context = { entries: this.entries };
        return cloneValue(cell.definition.finalize?.(cell.state, context) ?? cell.state);
    }
    reportError(error, name, entry) {
        try {
            this.onError?.(error, name, entry);
        }
        catch (caughtError) {
            logCaughtError("src/session/projection/SessionProjectionDriver.ts:241 SessionProjectionDriver.reportError", caughtError, { sessionId: entry?.sessionId, turnId: entry?.turnId, entryId: entry?.entryId, sequence: entry?.sequence }); /* Diagnostic observers must not stop projection progress. */
        }
    }
    assertActive() {
        if (this.disposed) {
            throw new Error("Session projection driver is disposed.");
        }
    }
}
function lastSequence(entries) {
    return entries.reduce((maximum, entry) => Math.max(maximum, entry.sequence), -1);
}
function freezeEntries(entries) {
    return Object.freeze(entries.map((entry) => cloneValue(entry)));
}
function cloneValue(value) {
    return structuredClone(value);
}
