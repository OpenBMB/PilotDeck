import { logCaughtError } from "../../../composition/catchLogging.js";
import type { AgentLoopRuntimeInput } from "../../loop/AgentLoopInput.js";
import type { SidecarModuleComposition, SidecarTransportTurn } from "./sidecarHostModulePorts.js";

export type AgentLoopExtensionContext = Readonly<{
  turn: SidecarTransportTurn;
  abortSignal?: AbortSignal;
  modules: SidecarModuleComposition;
}>;

export type AgentLoopExtensionBinding = Readonly<{
  modules: SidecarModuleComposition;
  dispose?(): void | Promise<void>;
}>;

/** Methods preserve each extension's parsed input type at registration. */
export interface AgentLoopExtension<K extends string = string, T = unknown> {
  readonly key: K;
  parseInput(raw: unknown): T;
  bindTurn(input: T, context: AgentLoopExtensionContext): AgentLoopExtensionBinding | Promise<AgentLoopExtensionBinding>;
}

export type AgentLoopExtensionInputs<P extends readonly AgentLoopExtension[]> = {
  [D in P[number] as D["key"]]: D extends AgentLoopExtension<string, infer T> ? T : never;
};

export function defineAgentLoopExtension<const K extends string, T>(extension: AgentLoopExtension<K, T>): AgentLoopExtension<K, T> {
  return Object.freeze({
    key: extension.key,
    parseInput: extension.parseInput.bind(extension),
    bindTurn: extension.bindTurn.bind(extension),
  });
}

/** Installed once per runner; bindings and their state are created per execution. */
export class AgentLoopExtensionRegistry {
  private readonly definitions: readonly AgentLoopExtension[];
  private readonly keys: ReadonlySet<string>;

  constructor(definitions: readonly AgentLoopExtension[] = []) {
    const keys = new Set<string>();
    for (const definition of definitions) {
      if (!definition.key.trim()) throw new Error("AgentLoop extension key must not be empty.");
      if (keys.has(definition.key)) throw new Error(`Duplicate AgentLoop extension: ${definition.key}`);
      keys.add(definition.key);
    }
    this.definitions = definitions.map(definition => Object.freeze({
      key: definition.key,
      parseInput: definition.parseInput.bind(definition),
      bindTurn: definition.bindTurn.bind(definition),
    }));
    this.keys = keys;
  }

  async bindTurn(input: AgentLoopRuntimeInput, context: AgentLoopExtensionContext): Promise<AgentLoopExtensionBinding> {
    const raw = input.extensions ?? {};
    for (const key of Object.keys(raw)) {
      if (!this.keys.has(key)) throw new Error(`Unknown AgentLoop extension: ${key}`);
    }
    // Parse every supplied input before binding any module or opening a connection.
    const parsed = this.definitions.filter(d => Object.hasOwn(raw, d.key)).map(definition => {
      try {
        return { definition, value: definition.parseInput(raw[definition.key]) };
      } catch (cause) {
        logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn.parsed:63", cause, () => cause instanceof Error && (cause.name === "AbortError" || cause.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
        throw new Error(`Invalid AgentLoop extension input (${definition.key}): ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
      }
    });
    const disposers: Array<() => void | Promise<void>> = [];
    let disposal: Promise<void> | undefined;
    const dispose = (): Promise<void> => disposal ??= Promise.resolve().then(async () => {
      const failures: unknown[] = [];
      for (const cleanup of disposers.reverse()) {
        try { await cleanup(); } catch (error) { logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn.dispose:74", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId })); failures.push(error); }
      }
      if (failures.length) throw new AggregateError(failures, "AgentLoop extension cleanup failed.");
    });
    let modules = Object.freeze({ ...context.modules });
    try {
      for (const { definition, value } of parsed) {
        if (context.abortSignal?.aborted) break;
        const binding = await definition.bindTurn(value, Object.freeze({ ...context, modules }));
        if (binding.dispose) disposers.push(binding.dispose.bind(binding));
        modules = Object.freeze({ ...binding.modules });
      }
      return { modules, dispose };
    } catch (error) {
      logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn:87", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
      try { await dispose(); } catch (cleanupError) {
        logCaughtError("agent/modules/transport/agentLoopExtensions.AgentLoopExtensionRegistry.bindTurn:88", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.turn?.sessionId, turnId: input?.turn?.turnId, runId: input?.execution?.identity?.runId, operationId: input?.execution?.identity?.operationId }));
        throw new AggregateError([error, cleanupError], "AgentLoop extension binding and cleanup failed.");
      }
      throw error;
    }
  }
}
