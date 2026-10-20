import { logCaughtError } from "../diagnostics/catchLog.js";
import type {
  SessionCommittedEventSubscription,
  SessionEventStore,
} from "../events/SessionEventStore.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type {
  SessionProjectionChange,
  SessionProjectionChangeSubscription,
  SessionProjectionCheckpoint,
  SessionProjectionDefinition,
  SessionProjectionRegistrySubscription,
  SessionProjectionSnapshot,
} from "./SessionProjection.js";
import {
  SessionProjectionRegistry,
  type AnySessionProjectionDefinition,
} from "./SessionProjectionRegistry.js";

type ProjectionCell = {
  definition: AnySessionProjectionDefinition;
  state: unknown;
  asOfSequence: number;
};

export type SessionProjectionDriverOptions = {
  runtime?: SessionEventStore;
  registry: SessionProjectionRegistry;
  entries?: readonly AgentTranscriptEntry[];
  checkpoint?: SessionProjectionCheckpoint;
  onError?: (error: unknown, projectionName: string, entry?: AgentTranscriptEntry) => void;
};

export class SessionProjectionDriver {
  private entries: readonly AgentTranscriptEntry[];
  private asOfSequence: number;
  private readonly cells = new Map<string, ProjectionCell>();
  private readonly listeners = new Map<symbol, (change: SessionProjectionChange) => void>();
  private readonly registry: SessionProjectionRegistry;
  private readonly onError?: SessionProjectionDriverOptions["onError"];
  private readonly runtimeSubscription?: SessionCommittedEventSubscription;
  private readonly registrySubscription: SessionProjectionRegistrySubscription;
  private disposed = false;

  constructor(options: SessionProjectionDriverOptions) {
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
        } catch (error) {
          logCaughtError("src/session/projection/SessionProjectionDriver.ts:57 SessionProjectionDriver", error, {  });
          this.cells.delete(change.definition.name);
          this.reportError(error, change.definition.name);
        }
      } else {
        this.cells.delete(change.name);
      }
    });
    this.runtimeSubscription = options.runtime?.subscribe((entry) => {
      this.drive(entry);
    });
  }

  hydrate(
    entries: readonly AgentTranscriptEntry[],
    checkpoint: SessionProjectionCheckpoint = {},
  ): void {
    this.assertActive();
    const nextEntries = freezeEntries(entries);
    const nextCells = new Map<string, ProjectionCell>();
    for (const definition of this.registry.definitionsSnapshot()) {
      nextCells.set(definition.name, this.buildCell(definition, checkpoint[definition.name], nextEntries));
    }
    this.entries = nextEntries;
    this.asOfSequence = lastSequence(nextEntries);
    this.cells.clear();
    for (const [name, cell] of nextCells) this.cells.set(name, cell);
  }

  stateOf<State>(name: string): State | undefined {
    this.assertActive();
    const cell = this.cells.get(name);
    return cell ? cloneValue(cell.state as State) : undefined;
  }

  snapshot(names?: readonly string[]): SessionProjectionSnapshot {
    this.assertActive();
    const selected = names ? new Set(names) : undefined;
    const values: Record<string, unknown> = {};
    for (const [name, cell] of this.cells) {
      if ((selected && !selected.has(name)) || cell.asOfSequence !== this.asOfSequence) continue;
      try {
        values[name] = this.viewCell(cell);
      } catch (error) {
        logCaughtError("src/session/projection/SessionProjectionDriver.ts:100 SessionProjectionDriver.snapshot", error, {  });
        this.cells.delete(name);
        this.reportError(error, name);
      }
    }
    return { asOfSequence: this.asOfSequence, values };
  }

  checkpoint(): SessionProjectionCheckpoint {
    this.assertActive();
    const checkpoint: SessionProjectionCheckpoint = {};
    for (const [name, cell] of this.cells) {
      const codec = cell.definition.checkpoint;
      if (!codec) continue;
      try {
        checkpoint[name] = {
          version: cell.definition.version,
          asOfSequence: cell.asOfSequence,
          state: cloneValue(codec.encode(cell.state)),
        };
      } catch (error) {
        logCaughtError("src/session/projection/SessionProjectionDriver.ts:120 SessionProjectionDriver.checkpoint", error, {  });
        this.reportError(error, name);
      }
    }
    return checkpoint;
  }

  subscribe(listener: (change: SessionProjectionChange) => void): SessionProjectionChangeSubscription {
    this.assertActive();
    const token = Symbol("session-projection-change-listener");
    this.listeners.set(token, listener);
    let active = true;
    return {
      get active() {
        return active;
      },
      dispose: () => {
        if (!active) return;
        active = false;
        this.listeners.delete(token);
      },
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.runtimeSubscription?.dispose();
    this.registrySubscription.dispose();
    this.listeners.clear();
    this.cells.clear();
  }

  private drive(entry: AgentTranscriptEntry): void {
    if (this.disposed) return;
    this.entries = freezeEntries([...this.entries, entry]);
    this.asOfSequence = entry.sequence;
    const changes: SessionProjectionChange[] = [];

    for (const [name, cell] of this.cells) {
      try {
        const nextState = cell.definition.reduce(cell.state, entry, {
          entries: this.entries,
          index: this.entries.length - 1,
        });
        const changed = nextState !== undefined && !Object.is(nextState, cell.state);
        if (nextState !== undefined) cell.state = nextState;
        cell.asOfSequence = entry.sequence;
        if (changed) {
          changes.push({
            name,
            version: cell.definition.version,
            asOfSequence: entry.sequence,
            value: this.viewCell(cell),
          });
        }
      } catch (error) {
        logCaughtError("src/session/projection/SessionProjectionDriver.ts:176 SessionProjectionDriver.drive", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
        this.reportError(error, name, entry);
        try {
          this.cells.set(name, this.buildCell(cell.definition));
        } catch (rebuildError) {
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
        } catch (error) {
          logCaughtError("src/session/projection/SessionProjectionDriver.ts:191 SessionProjectionDriver.drive", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
          this.reportError(error, change.name, entry);
        }
      }
    }
  }

  private buildCell(
    definition: AnySessionProjectionDefinition,
    checkpoint?: SessionProjectionCheckpoint[string],
    entries: readonly AgentTranscriptEntry[] = this.entries,
  ): ProjectionCell {
    let state: unknown;
    let startIndex = 0;
    let asOfSequence = -1;
    if (
      checkpoint &&
      definition.checkpoint &&
      checkpoint.version === definition.version &&
      Number.isSafeInteger(checkpoint.asOfSequence) &&
      (checkpoint.asOfSequence === -1 || entries.some(entry => entry.sequence === checkpoint.asOfSequence))
    ) {
      try {
        state = definition.checkpoint.decode(cloneValue(checkpoint.state));
        startIndex = entries.findIndex((entry) => entry.sequence > checkpoint.asOfSequence);
        if (startIndex === -1) startIndex = entries.length;
        asOfSequence = checkpoint.asOfSequence;
      } catch (error) {
        logCaughtError("src/session/projection/SessionProjectionDriver.ts:218 SessionProjectionDriver.buildCell", error, {  });
        this.reportError(error, definition.name);
        state = definition.create({ entries });
      }
    } else {
      state = definition.create({ entries });
    }

    for (let index = startIndex; index < entries.length; index += 1) {
      const nextState = definition.reduce(state, entries[index], { entries, index });
      if (nextState !== undefined) state = nextState;
      asOfSequence = entries[index].sequence;
    }
    return { definition, state, asOfSequence };
  }

  private viewCell(cell: ProjectionCell): unknown {
    const context = { entries: this.entries };
    return cloneValue(cell.definition.finalize?.(cell.state, context) ?? cell.state);
  }

  private reportError(error: unknown, name: string, entry?: AgentTranscriptEntry): void {
    try { this.onError?.(error, name, entry); }
    catch (caughtError) {
      logCaughtError("src/session/projection/SessionProjectionDriver.ts:241 SessionProjectionDriver.reportError", caughtError, { sessionId: entry?.sessionId, turnId: entry?.turnId, entryId: entry?.entryId, sequence: entry?.sequence }); /* Diagnostic observers must not stop projection progress. */ }
  }

  private assertActive(): void {
    if (this.disposed) {
      throw new Error("Session projection driver is disposed.");
    }
  }
}

function lastSequence(entries: readonly AgentTranscriptEntry[]): number {
  return entries.reduce((maximum, entry) => Math.max(maximum, entry.sequence), -1);
}

function freezeEntries(entries: readonly AgentTranscriptEntry[]): readonly AgentTranscriptEntry[] {
  return Object.freeze(entries.map((entry) => cloneValue(entry)));
}

function cloneValue<Value>(value: Value): Value {
  return structuredClone(value);
}
