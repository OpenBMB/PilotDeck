import { createNodeSessionCatalog } from "../catalog/NodeSessionCatalog.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import type { ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";
import { sessionModuleAssembly, sessionModuleAssemblySnapshot, readSessionModuleAssemblySnapshot, combineSessionModuleAssemblySnapshots, type SessionModuleAssemblySnapshot } from "./SessionModuleAssembly.js";
import type { SessionCatalogPort } from "../catalog/SessionCatalogPort.js";
import { nodeProjectSessionForkPort } from "../fork/NodeProjectSessionForkPort.js";
import type { ProjectSessionForkPort } from "../fork/ProjectSessionForkPort.js";
import { nodeProjectSessionReplacementPort } from "../replacement/NodeProjectSessionReplacementPort.js";
import type {
  ProjectSessionReplacementPort,
  ProjectSessionReplacementRecoveryResult,
} from "../replacement/ProjectSessionReplacementPort.js";
import { createNodeSessionSearchPort } from "../search/NodeSessionSearchPort.js";
import type { SessionSearchPort } from "../search/SessionSearchPort.js";
import {
  nodeProjectSessionStorageProvider,
  type ProjectSessionPersistenceProvider,
  type ProjectSessionStorageProvider,
} from "./ProjectSessionStorageProvider.js";

export type ProjectSessionDataPlane = Readonly<{
  moduleAssemblyRecords?: readonly ModuleAssemblyRecord[];
  getModuleAssemblySnapshot?: () => SessionModuleAssemblySnapshot;
  persistence: ProjectSessionPersistenceProvider;
  catalog: SessionCatalogPort;
  fork: ProjectSessionForkPort;
  replacement: ProjectSessionReplacementPort;
  search: SessionSearchPort;
}>;

export type CreateProjectSessionDataPlaneOptions = {
  observation?: RuntimeObservation;
  projectId?: string;
  persistenceProvider?: ProjectSessionPersistenceProvider;
  /** @deprecated Compatibility aggregate for pre-data-plane integrations. */
  storageProvider?: ProjectSessionStorageProvider;
  catalog?: SessionCatalogPort;
  fork?: ProjectSessionForkPort;
  replacement?: ProjectSessionReplacementPort;
  search?: SessionSearchPort;
};

export class ProjectSessionCatalogUnavailableError extends Error {
  constructor() {
    super("The selected project session storage provider does not support session catalog reads.");
    this.name = "ProjectSessionCatalogUnavailableError";
  }
}

export class ProjectSessionForkUnavailableError extends Error {
  constructor() {
    super("The selected project session storage provider does not support session fork writes.");
    this.name = "ProjectSessionForkUnavailableError";
  }
}

export class ProjectSessionReplacementUnavailableError extends Error {
  constructor() {
    super("The selected project session storage provider does not support replacement transactions.");
    this.name = "ProjectSessionReplacementUnavailableError";
  }
}

export class ProjectSessionSearchUnavailableError extends Error {
  constructor() {
    super("The selected project session storage provider does not support session search.");
    this.name = "ProjectSessionSearchUnavailableError";
  }
}

/** Resolve the complete application data plane once at composition startup. */
export function createProjectSessionDataPlane(
  options: CreateProjectSessionDataPlaneOptions = {},
): ProjectSessionDataPlane {
  const persistence = options.persistenceProvider
    ?? options.storageProvider
    ?? nodeProjectSessionStorageProvider;
  const legacy = options.storageProvider
    && (!options.persistenceProvider || options.persistenceProvider === options.storageProvider)
    ? options.storageProvider
    : undefined;
  const native = persistence === nodeProjectSessionStorageProvider;

  const selected = {
    persistence,
    catalog: options.catalog ?? legacy?.catalog ?? (native
      ? createNodeSessionCatalog()
      : unavailableProjectSessionCatalog),
    fork: options.fork ?? legacy?.fork ?? (native
      ? nodeProjectSessionForkPort
      : unavailableProjectSessionFork),
    replacement: options.replacement ?? legacy?.replacement ?? (native
      ? nodeProjectSessionReplacementPort
      : unavailableProjectSessionReplacement),
    search: options.search ?? legacy?.search ?? (native
      ? createNodeSessionSearchPort()
      : unavailableProjectSessionSearch),
  };
  const supplied = [...new Set(Object.values(selected))].flatMap(value => {
    const snapshot = readSessionModuleAssemblySnapshot(value);
    if (snapshot && !snapshot.bindings.some(binding => binding.value === value)) throw new TypeError("Exact selected session producer binding is required.");
    return snapshot ? [snapshot] : [];
  });
  const required = { persistence: ["create"], catalog: ["list"], fork: ["fork"], replacement: ["prepare", "finalize", "recover"], search: ["search"] } as const;
  const optional = { persistence: [], catalog: [], fork: ["prepareOperation", "completeOperation", "queryOperation"], replacement: [], search: [] } as const;
  const moduleAssemblyRecords = Object.freeze((Object.keys(required) as (keyof typeof selected)[]).map(name =>
    sessionModuleAssembly({ moduleId: `session.data-plane.${name}`, scope: { kind: "project", id: options.projectId ?? "selected-project-data-plane" },
      implementationId: name === "persistence" ? native ? "nodeProjectSessionStorageProvider" : "injected-persistence-port"
        : selected[name] === unavailableProjectSessionCatalog || selected[name] === unavailableProjectSessionFork
          || selected[name] === unavailableProjectSessionReplacement || selected[name] === unavailableProjectSessionSearch
          ? "unavailable-capability" : "selected-structural-port",
      owner: "ProjectSessionDataPlane", port: selected[name], requiredMethods: required[name], optionalMethods: optional[name],
      entities: name === "replacement" ? ["session.replacement"] : name === "fork" ? ["session.fork.operation"] : [],
      state: [{ entity: `session.data-plane.${name}`, field: "selection", kind: "ephemeral", source: "explicit options then legacy then native or unavailable",
        revision: "composition selection", persistenceOwner: "selected backend" }], lifecycle: {
        activate: "Resolve selected ports once; validate actual structural methods before publication.", ready: "Provider owns readiness for its backend.",
        stopAccepting: "Host session/project lifecycle owns command cutoff.", drain: "Await original port operation; no detached replay.",
        dispose: "Original provider owns resource release; this selection has no duplicate store.", rollback: "Propagate original error; never fall back to native persistence." },
    })));
  const observation = options.observation;
  const publish = (ports: typeof selected): ProjectSessionDataPlane => {
    const names = Object.keys(required) as (keyof typeof selected)[];
    const snapshot = combineSessionModuleAssemblySnapshots([
      ...supplied, sessionModuleAssemblySnapshot(moduleAssemblyRecords, names.map((name, index) => ({ value: ports[name], record: moduleAssemblyRecords[index]! }))),
    ]);
    return Object.freeze({ ...ports, moduleAssemblyRecords: snapshot.records, getModuleAssemblySnapshot: () => snapshot });
  };
  if (!observation) return publish(selected);
  const observe = (type: string, input: { sessionId?: string; sourceSessionId?: string; targetSessionId?: string; operationId?: string; transactionId?: string },
    action: string, phase: "started" | "confirmed" | "result_unknown") => {
    const sessionId = input.sessionId ?? input.sourceSessionId;
    if (!sessionId) return;
    const current = RuntimeObservation.current();
    const sink = current ? observation.remote(current.correlation) : observation;
    sink.child({ sessionId, operationId: input.operationId ?? input.transactionId ?? current?.correlation.operationId }).record("mutation", `${type}.${action}`, {
      entityChange: { entity: { type, id: input.operationId ?? input.transactionId ?? input.targetSessionId ?? sessionId, owner: "ProjectSessionDataPlane", scope: "session" }, action, phase },
    });
  };
  const originalReplacement = selected.replacement;
  const originalFork = selected.fork;
  const fork: ProjectSessionForkPort = {
    async fork(input) {
      observe("session.fork.operation", input, "publish", "started");
      try { const result = await originalFork.fork(input); observe("session.fork.operation", input, "publish", "confirmed"); return result; }
      catch (error) { observe("session.fork.operation", input, "publish", "result_unknown"); throw error; }
    },
    ...(originalFork.prepareOperation ? { async prepareOperation(input: Parameters<NonNullable<ProjectSessionForkPort["prepareOperation"]>>[0]) {
      observe("session.fork.operation", input, "prepare", "started");
      try { const result = await originalFork.prepareOperation!(input); observe("session.fork.operation", input, "prepare", result.status === "result_unknown" ? "result_unknown" : "confirmed"); return result; }
      catch (error) { observe("session.fork.operation", input, "prepare", "result_unknown"); throw error; }
    } } : {}),
    ...(originalFork.completeOperation ? { async completeOperation(input: Parameters<NonNullable<ProjectSessionForkPort["completeOperation"]>>[0]) {
      try { const result = await originalFork.completeOperation!(input); observe("session.fork.operation", input, "complete", result.status === "result_unknown" ? "result_unknown" : "confirmed"); return result; }
      catch (error) { observe("session.fork.operation", input, "complete", "result_unknown"); throw error; }
    } } : {}),
    ...(originalFork.queryOperation ? { queryOperation: (input: Parameters<NonNullable<ProjectSessionForkPort["queryOperation"]>>[0]) => originalFork.queryOperation!(input) } : {}),
  };
  const replacement: ProjectSessionReplacementPort = {
    recover: input => {
      const result = originalReplacement.recover(input);
      for (const outcome of result.outcomes ?? []) {
        const scoped = observation.child({ sessionId: outcome.sessionId, operationId: outcome.transactionId });
        scoped.record("mutation", `session.replacement.${outcome.action}`, {
          entityChange: { entity: { type: "session.replacement", id: outcome.transactionId,
            owner: "ProjectSessionDataPlane", scope: "session" }, action: outcome.action, phase: outcome.status },
        }, { ...scoped.correlation, projectId: outcome.projectRoot });
      }
      observation.record("diagnostic", "session.replacement.recovery-summary", { ...result,
        completeness: "incomplete", reason: result.outcomes
          ? "replacement_recovery_is_not_durable_history" : "aggregate_recovery_has_no_per_transaction_identity" });
      return result;
    },
    async prepare(input) {
      observe("session.replacement", input, "prepare", "started");
      try { await originalReplacement.prepare(input); observe("session.replacement", input, "prepare", "confirmed"); }
      catch (error) { observe("session.replacement", input, "prepare", "result_unknown"); throw error; }
    },
    async finalize(input) {
      observe("session.replacement", input, input.action, "started");
      try { await originalReplacement.finalize(input); observe("session.replacement", input, input.action, "confirmed"); }
      catch (error) { observe("session.replacement", input, input.action, "result_unknown"); throw error; }
    },
  };
  return publish({ ...selected, fork, replacement });
}

const unavailableProjectSessionCatalog: SessionCatalogPort = Object.freeze({
  async list() {
    throw new ProjectSessionCatalogUnavailableError();
  },
});

const unavailableProjectSessionFork: ProjectSessionForkPort = Object.freeze({
  async fork() {
    throw new ProjectSessionForkUnavailableError();
  },
});

const unavailableProjectSessionReplacement: ProjectSessionReplacementPort = Object.freeze({
  async prepare() {
    throw new ProjectSessionReplacementUnavailableError();
  },
  async finalize() {
    throw new ProjectSessionReplacementUnavailableError();
  },
  recover(): ProjectSessionReplacementRecoveryResult {
    return { committed: 0, rolledBack: 0, cleaned: 0, skipped: 0, failures: [] };
  },
});

const unavailableProjectSessionSearch: SessionSearchPort = Object.freeze({
  async search(): Promise<never> {
    throw new ProjectSessionSearchUnavailableError();
  },
});
